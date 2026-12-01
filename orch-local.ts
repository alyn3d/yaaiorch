// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Local models through Ollama. Agents still run in the `claude` CLI (tools, permissions, sessions, MCP all stay);
// only the model behind it changes: ANTHROPIC_BASE_URL points at Ollama's Anthropic-compatible API and an auth
// token takes precedence over the claude.ai login, so no Claude tokens are used and the login is never sent.
// A model is named `ollama/<name>` (or `local`, the config's `local.model`). Bundled into orch.mjs.

import { request as httpRequestRaw } from "node:http";
import { request as httpsRequest } from "node:https";
import { isLocalUrl } from "./orch-browser";

/** `.orchestrator/config.json` `local`. */
export type LocalConfig = {
  /** Ollama's address (default http://localhost:11434). Only localhost unless `allowRemote`. */
  baseUrl?: string;
  /** The model `local` and the local / hybrid power tiers use, as Ollama names it (`qwen3-coder:30b-32k`). */
  model?: string;
  /** Local calls at once (default 1: one GPU rarely serves two agents well). */
  maxParallel?: number;
  /** --agent-timeout is multiplied by this for local calls (default 3). */
  timeoutScale?: number;
  /** A failed round on a local tier moves up to Claude (economy) at once (default true). */
  escalate?: boolean;
  /** Allow a baseUrl that is not localhost (Ollama on another machine): the code goes there. */
  allowRemote?: boolean;
};

export type LocalSettings = { baseUrl: string; model?: string; maxParallel: number; timeoutScale: number; escalate: boolean };

export const OLLAMA_PREFIX = "ollama/";
export const DEFAULT_OLLAMA = "http://localhost:11434";
/** Ollama's Anthropic-compatible /v1/messages arrived in 0.14. */
export const MIN_OLLAMA = "0.14.0";
/** Claude Code's own prompt is ~12k tokens; below this an agent cannot work at all. */
export const MIN_CTX = 16_384;
/** The context a fitted variant gets. */
export const FIT_CTX = 32_768;

/** The config's local settings, checked. Throws on a bad URL, or a remote one without allowRemote. */
export function localSettings(cfg: LocalConfig = {}, env: NodeJS.ProcessEnv = process.env): LocalSettings {
  const baseUrl = (env.ORCH_OLLAMA_URL || cfg.baseUrl || DEFAULT_OLLAMA).replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error(`local.baseUrl: not a URL: "${baseUrl}"`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`local.baseUrl: must be http(s): "${baseUrl}"`);
  if (!isLocalUrl(baseUrl) && cfg.allowRemote !== true)
    throw new Error(`local.baseUrl "${baseUrl}" is not on this computer; set local.allowRemote to true to send your code there`);
  const maxParallel = cfg.maxParallel ?? 1;
  if (!Number.isInteger(maxParallel) || maxParallel < 1 || maxParallel > 8) throw new Error(`local.maxParallel must be 1 to 8, got ${cfg.maxParallel}`);
  const timeoutScale = cfg.timeoutScale ?? 3;
  if (!(timeoutScale >= 1 && timeoutScale <= 20)) throw new Error(`local.timeoutScale must be 1 to 20, got ${cfg.timeoutScale}`);
  const model = cfg.model?.trim() || undefined;
  if (model && !/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(model)) throw new Error(`local.model: invalid model name "${model}"`);
  return { baseUrl, model, maxParallel, timeoutScale, escalate: cfg.escalate !== false };
}

/** The Ollama model behind `ollama/<name>`, else undefined (a Claude model). */
export function localModel(model: string): string | undefined {
  return model.startsWith(OLLAMA_PREFIX) && model.length > OLLAMA_PREFIX.length ? model.slice(OLLAMA_PREFIX.length) : undefined;
}

/**
 * The environment of a local call: Claude Code talks to Ollama, every model alias (subagents, background calls)
 * maps to the local model, and nothing else goes out (telemetry, updates, claude.ai connectors).
 */
export function localEnv(base: NodeJS.ProcessEnv, s: LocalSettings, model: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base };
  // An API key would take precedence over the token and go to Ollama; never send one.
  delete env.ANTHROPIC_API_KEY;
  return {
    ...env,
    ANTHROPIC_BASE_URL: s.baseUrl,
    ANTHROPIC_AUTH_TOKEN: "ollama",
    ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
    ANTHROPIC_DEFAULT_SONNET_MODEL: model,
    ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    ANTHROPIC_SMALL_FAST_MODEL: model,
    CLAUDE_CODE_SUBAGENT_MODEL: model,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  };
}

/** "0.40.19" >= "0.14.0". Pre-release suffixes are ignored. */
export function versionAtLeast(v: string, min: string): boolean {
  const a = v.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const b = min.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
}

/** /api/show's answer, the parts used here. */
export type OllamaShow = { parameters?: string; model_info?: Record<string, unknown>; capabilities?: string[]; details?: { parameter_size?: string } };

/**
 * The context a model loads with: its `num_ctx` parameter, else Ollama's default (4096, which is too small).
 * `trained`: what the model supports.
 */
export function contextOf(show: OllamaShow): { numCtx: number; set: boolean; trained?: number } {
  const m = /(?:^|\n)\s*num_ctx\s+(\d+)/.exec(show.parameters ?? "");
  const trainedKey = Object.keys(show.model_info ?? {}).find((k) => k.endsWith(".context_length"));
  const trained = trainedKey ? Number(show.model_info![trainedKey]) || undefined : undefined;
  return m ? { numCtx: Number(m[1]), set: true, trained } : { numCtx: 4096, set: false, trained };
}

/** Layers in the model (`<arch>.block_count`), for picking num_gpu when it does not fit. */
export function layersOf(show: OllamaShow): number | undefined {
  const k = Object.keys(show.model_info ?? {}).find((x) => x.endsWith(".block_count"));
  return k ? Number(show.model_info![k]) || undefined : undefined;
}

/** `qwen3-coder:30b` + 32768 -> `qwen3-coder:30b-32k`; `mistral` -> `mistral:latest-32k`. */
export function variantName(model: string, ctx: number): string {
  const i = model.lastIndexOf(":");
  const [name, tag] = i > model.lastIndexOf("/") && i >= 0 ? [model.slice(0, i), model.slice(i + 1)] : [model, "latest"];
  return `${name}:${tag.replace(/-\d+k$/, "")}-${Math.round(ctx / 1024)}k`;
}

/** /api/ps: the share of a loaded model in GPU memory (1 = all of it). */
export function gpuShare(p: { size?: number; size_vram?: number }): number | undefined {
  return p.size && p.size > 0 && typeof p.size_vram === "number" ? Math.min(1, p.size_vram / p.size) : undefined;
}

/** True when an Anthropic-format reply calls a tool for real (a tool_use block), not as JSON in its text. */
export function callsTool(reply: unknown): boolean {
  const content = (reply as { content?: unknown })?.content;
  return Array.isArray(content) && content.some((c) => (c as { type?: string })?.type === "tool_use");
}

/** At most `n` holders at once; `acquire` resolves with the release function. */
export class Slots {
  private free: number;
  private waiting: (() => void)[] = [];
  constructor(n: number) {
    this.free = n;
  }
  async acquire(): Promise<() => void> {
    if (this.free > 0) this.free--;
    else await new Promise<void>((r) => this.waiting.push(r));
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const next = this.waiting.shift();
      if (next) next();
      else this.free++;
    };
  }
}

// ---------- Ollama's HTTP API ----------

/**
 * One request, connection closed after it. Not fetch: its pooled keep-alive sockets crash Node on Windows when
 * orch calls process.exit right after (libuv "UV_HANDLE_CLOSING" assertion).
 */
function httpRequest(url: string, body: string | undefined, timeoutMs: number): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = (u.protocol === "https:" ? httpsRequest : httpRequestRaw)(
      u,
      {
        method: body === undefined ? "GET" : "POST",
        agent: false,
        headers: { connection: "close", ...(body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(body) }) },
      },
      (res) => {
        res.setEncoding("utf8");
        let text = "";
        res.on("data", (d: string) => (text += d));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
        res.on("error", reject);
      },
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`timed out after ${Math.round(timeoutMs / 1000)} s`)));
    req.on("error", reject);
    req.end(body);
  });
}

export async function ollamaApi<T>(baseUrl: string, path: string, body?: unknown, timeoutMs = 10_000): Promise<T> {
  const res = await httpRequest(`${baseUrl}${path}`, body === undefined ? undefined : JSON.stringify(body), timeoutMs);
  const text = res.text;
  const ok = res.status >= 200 && res.status < 300;
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    // /api/create streams JSON lines; the last one is the outcome.
    const last = text.trim().split(/\r?\n/).at(-1) ?? "";
    try {
      j = JSON.parse(last);
    } catch {
      j = undefined;
    }
  }
  const err = (j as { error?: unknown })?.error;
  if (!ok || err) {
    const detail =
      typeof err === "string" ? err : typeof (err as { message?: unknown })?.message === "string" ? (err as { message: string }).message : text.slice(0, 300);
    throw new Error(`Ollama ${path}: ${res.status} ${detail}`);
  }
  return j as T;
}

export type OllamaModel = { name: string; size?: number; digest?: string; details?: { parameter_size?: string; quantization_level?: string } };
export type LoadedModel = { name: string; size?: number; size_vram?: number; context_length?: number };

/** One short call with a test tool: does the model answer with a real tool_use block? */
export async function probeTools(baseUrl: string, model: string, timeoutMs = 600_000): Promise<{ ok: boolean; detail: string }> {
  const reply = await ollamaApi<unknown>(
    baseUrl,
    "/v1/messages",
    {
      model,
      max_tokens: 400,
      tools: [
        {
          name: "get_weather",
          description: "Get the current weather for a city",
          input_schema: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
        },
      ],
      messages: [{ role: "user", content: "What is the weather in Paris? Use the tool." }],
    },
    timeoutMs,
  );
  if (callsTool(reply)) return { ok: true, detail: "calls tools" };
  const text = JSON.stringify((reply as { content?: unknown })?.content ?? reply).slice(0, 160);
  return { ok: false, detail: `answered without a tool call (${text}); Claude Code cannot work with it` };
}

/**
 * Make a variant of `model` that loads with `ctx` context (`variantName`), and check it loads. When the GPU runs
 * out of memory (Ollama's estimate is often wrong for big models), retry with fewer layers on the GPU.
 */
export async function fitModel(baseUrl: string, model: string, ctx = FIT_CTX, log: (s: string) => void = () => {}): Promise<{ name: string; numGpu?: number }> {
  const show = await ollamaApi<OllamaShow>(baseUrl, "/api/show", { model });
  const trained = contextOf(show).trained;
  if (trained && trained < ctx) throw new Error(`${model} supports only ${trained} tokens of context; Claude Code needs at least ${MIN_CTX}`);
  const name = variantName(model, ctx);
  const layers = layersOf(show);
  // undefined: let Ollama decide; then fewer and fewer layers on the GPU.
  const tries: (number | undefined)[] = [undefined, ...(layers ? [0.75, 0.5, 0.35, 0.2].map((f) => Math.max(1, Math.floor(layers * f))) : [])];
  let last = "";
  for (const numGpu of tries) {
    log(`creating ${name} (num_ctx ${ctx}${numGpu !== undefined ? `, num_gpu ${numGpu}` : ""})`);
    await ollamaApi(
      baseUrl,
      "/api/create",
      { model: name, from: model, parameters: { num_ctx: ctx, ...(numGpu !== undefined ? { num_gpu: numGpu } : {}) }, stream: false },
      120_000,
    );
    try {
      await ollamaApi(baseUrl, "/api/generate", { model: name, prompt: "", keep_alive: "1m" }, 600_000);
      return { name, numGpu };
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
      if (!/out of memory|cudaMalloc|failed to allocate/i.test(last)) throw e;
      log(`out of GPU memory; trying fewer layers on the GPU`);
    }
  }
  throw new Error(`${name} does not load even with few layers on the GPU: ${last.slice(0, 200)}`);
}
