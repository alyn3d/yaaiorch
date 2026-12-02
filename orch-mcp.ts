// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// MCP servers of a Claude account (`orch mcp`): what `claude mcp list` reports, where each server comes from, and the
// checks on a server a person adds. Each Claude account (CLAUDE_CONFIG_DIR) has its own: its claude.ai connectors,
// its plugins' servers and its user-scope servers; a repo adds project (.mcp.json) and local ones. Pure, unit-tested.

import { homedir } from "node:os";
import { join, resolve } from "node:path";

export type McpSource = "claude.ai" | "plugin" | "user" | "local" | "project";
export type McpStatus = "connected" | "failed" | "auth" | "pending" | "unconfigured" | "unknown";
export type McpTransport = "stdio" | "http" | "sse" | "ws" | "unknown";

/** One server as `orch mcp list --json` prints it. Never a secret: env and header values are left out, the target redacted. */
export type McpServer = {
  name: string;
  source: McpSource;
  transport: McpTransport;
  /** The URL or the command line, as `claude mcp list` shows it (redacted). */
  target: string;
  status: McpStatus;
  /** The status as the CLI words it ("Needs authentication"). */
  statusText: string;
  /** Names only. */
  envKeys: string[];
  headerKeys: string[];
  /** For a plugin's server: the plugin ("figma"). */
  plugin?: string;
};

/** One line of `claude mcp list`: "name: target - ✓ Connected". */
export type McpListLine = { name: string; target: string; status: McpStatus; statusText: string };

const STATUS: [RegExp, McpStatus][] = [
  [/connected/i, "connected"],
  [/needs auth/i, "auth"],
  [/pending/i, "pending"],
  [/not configured/i, "unconfigured"],
  [/fail|error|disconnected/i, "failed"],
];

/**
 * The servers in `claude mcp list`'s text. Names may hold spaces ("claude.ai Gmail") and colons ("plugin:figma:figma"),
 * never ": ", so the name ends at the first ": "; the status follows the last " - ".
 */
export function parseMcpList(text: string): McpListLine[] {
  const out: McpListLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const colon = line.indexOf(": ");
    const dash = line.lastIndexOf(" - ");
    if (colon <= 0 || dash <= colon) continue;
    const statusText = line
      .slice(dash + 3)
      .replace(/^[^\p{L}]+/u, "")
      .trim();
    if (!statusText) continue;
    const status = STATUS.find(([re]) => re.test(statusText))?.[1] ?? "unknown";
    // A server the CLI has no address for yet prints "name:  (HTTP) - - Not configured".
    const target = line
      .slice(colon + 2, dash)
      .replace(/\s+-$/, "")
      .trim();
    out.push({ name: line.slice(0, colon).trim(), target, status, statusText });
  }
  return out;
}

/** Claude Code's settings file for an account: `<CLAUDE_CONFIG_DIR>/.claude.json`, or `~/.claude.json` for the default one. */
export function claudeJsonPath(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  const dir = env.CLAUDE_CONFIG_DIR?.trim();
  return dir ? join(resolve(dir), ".claude.json") : join(home, ".claude.json");
}

type ServerConfig = { type?: unknown; command?: unknown; url?: unknown; env?: unknown; headers?: unknown };
type ConfigEntry = { scope: "user" | "local" | "project"; config: ServerConfig };

const keysOf = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).filter((k) => typeof k === "string") : []);
const serversOf = (v: unknown): Record<string, ServerConfig> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, ServerConfig>) : {});
/** Claude Code keys projects by path with forward slashes; on Windows the case may differ. */
const samePath = (a: string, b: string, win: boolean) => {
  const n = (p: string) => resolve(p).replace(/\\/g, "/").replace(/\/+$/, "");
  return win ? n(a).toLowerCase() === n(b).toLowerCase() : n(a) === n(b);
};

/**
 * Where each configured server lives: the account's user scope and this repo's local scope (both in `claudeJson`, the
 * parsed .claude.json) and the repo's `.mcp.json` (`projectJson`, parsed). A name in more than one scope: local wins,
 * then project, then user, as in Claude Code.
 */
export function configuredServers(claudeJson: unknown, projectJson: unknown, repo: string | undefined, win = process.platform === "win32") {
  const found = new Map<string, ConfigEntry>();
  const cj = claudeJson && typeof claudeJson === "object" ? (claudeJson as { mcpServers?: unknown; projects?: unknown }) : {};
  for (const [name, config] of Object.entries(serversOf(cj.mcpServers))) found.set(name, { scope: "user", config });
  if (repo) {
    for (const [name, config] of Object.entries(serversOf((projectJson as { mcpServers?: unknown } | undefined)?.mcpServers)))
      found.set(name, { scope: "project", config });
    const projects = cj.projects && typeof cj.projects === "object" ? (cj.projects as Record<string, { mcpServers?: unknown }>) : {};
    for (const [path, p] of Object.entries(projects))
      if (samePath(path, repo, win)) for (const [name, config] of Object.entries(serversOf(p?.mcpServers))) found.set(name, { scope: "local", config });
  }
  return found;
}

const transportOf = (c: ServerConfig | undefined, target: string): McpTransport => {
  const t = typeof c?.type === "string" ? c.type.toLowerCase() : "";
  if (t === "stdio" || t === "http" || t === "sse" || t === "ws") return t;
  if (t === "streamable-http") return "http";
  if (typeof c?.command === "string") return "stdio";
  if (/\(SSE\)\s*$/i.test(target)) return "sse";
  if (/\(HTTP\)\s*$/i.test(target)) return "http";
  if (/^https?:\/\//i.test(target)) return "http";
  if (/^wss?:\/\//i.test(target)) return "ws";
  return target ? "stdio" : "unknown";
};

/** The list the UI shows: every server `claude mcp list` reported, with its source and the names (never values) of its env and headers. */
export function mcpServers(lines: McpListLine[], configured: Map<string, ConfigEntry>, redact: (s: string) => string): McpServer[] {
  const seen = new Set<string>();
  const out: McpServer[] = [];
  const add = (name: string, line: McpListLine | undefined, entry: ConfigEntry | undefined) => {
    if (seen.has(name)) return;
    seen.add(name);
    const plugin = /^plugin:([^:]+):/.exec(name)?.[1];
    const source: McpSource = name.startsWith("claude.ai ") ? "claude.ai" : plugin ? "plugin" : (entry?.scope ?? "user");
    const fromConfig = typeof entry?.config.url === "string" ? entry.config.url : typeof entry?.config.command === "string" ? entry.config.command : "";
    const target = redact(line?.target ?? fromConfig);
    out.push({
      name,
      source,
      transport: transportOf(entry?.config, line?.target ?? ""),
      target: target.replace(/\s*\((HTTP|SSE)\)\s*$/i, ""),
      status: line?.status ?? "unknown",
      statusText: line?.statusText ?? "Not checked",
      envKeys: keysOf(entry?.config.env),
      headerKeys: keysOf(entry?.config.headers),
      ...(plugin ? { plugin } : {}),
    });
  };
  for (const l of lines) add(l.name, l, configured.get(l.name));
  // Configured but not listed (the CLI skips some, e.g. a project server it has not been asked about): still shown.
  for (const [name, entry] of configured) add(name, undefined, entry);
  const order: McpSource[] = ["user", "local", "project", "plugin", "claude.ai"];
  return out.sort((a, b) => order.indexOf(a.source) - order.indexOf(b.source) || a.name.localeCompare(b.name));
}

/** What the UI sends to add a server. */
export type McpAddRequest = {
  name?: unknown;
  scope?: unknown;
  transport?: unknown;
  command?: unknown;
  args?: unknown;
  url?: unknown;
  env?: unknown;
  headers?: unknown;
};

export const MCP_NAME = /^[A-Za-z0-9][\w.-]{0,63}$/;
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
const HEADER_KEY = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$/;

function pairs(v: unknown, key: RegExp, what: string): Record<string, string> {
  if (v === undefined || v === null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new Error(`${what} must be name/value pairs`);
  const out: Record<string, string> = {};
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > 50) throw new Error(`at most 50 ${what}`);
  for (const [k, val] of entries) {
    if (!key.test(k)) throw new Error(`${what}: "${k.slice(0, 40)}" is not a valid name`);
    if (typeof val !== "string" || val.length > 4000 || /[\r\n\0]/.test(val)) throw new Error(`${what}: the value of ${k} must be one line of text`);
    out[k] = val;
  }
  return out;
}

/** Names whose value is a credential: in a shared .mcp.json (committed) it must come from the environment, `${VAR}`. */
const SECRET_NAME = /key|token|secret|pass|auth|cookie|credential|session/i;
function sharedSafe(values: Record<string, string>, what: string) {
  for (const [k, v] of Object.entries(values))
    if (SECRET_NAME.test(k) && !/\$\{[A-Za-z_][A-Za-z0-9_]*(:-[^}]*)?\}/.test(v))
      throw new Error(`${what} ${k}: the repo's .mcp.json is committed, so write \${YOUR_VARIABLE} and keep the value in your environment`);
}

/**
 * The checked server: `{name, scope, json}`, where `json` is what `claude mcp add-json` takes. stdio: a command and its
 * arguments (no shell); http/sse: an http(s) URL. Throws with a reason a person can act on.
 */
export function mcpAddSpec(r: McpAddRequest): { name: string; scope: "user" | "local" | "project"; json: string } {
  const name = typeof r.name === "string" ? r.name.trim() : "";
  if (!MCP_NAME.test(name)) throw new Error("name: letters, digits, dot, dash or underscore, starting with a letter or digit (at most 64)");
  const scope = r.scope === undefined ? "user" : r.scope;
  if (scope !== "user" && scope !== "local" && scope !== "project") throw new Error("scope must be user, local or project");
  const env = pairs(r.env, ENV_KEY, "environment variables");
  const transport = r.transport ?? "stdio";
  if (transport === "stdio") {
    const command = typeof r.command === "string" ? r.command.trim() : "";
    if (!command || command.length > 500 || /[\r\n\0]/.test(command)) throw new Error("command: the program to start (one line)");
    const args = r.args === undefined ? [] : r.args;
    if (!Array.isArray(args) || args.length > 50 || args.some((a) => typeof a !== "string" || a.length > 2000 || /[\r\n\0]/.test(a)))
      throw new Error("arguments: at most 50, each one line of text");
    if (r.headers !== undefined && keysOf(r.headers).length) throw new Error("headers are for http and sse servers");
    if (scope === "project") sharedSafe(env, "environment variable");
    const json = { type: "stdio", command, args: args as string[], ...(Object.keys(env).length ? { env } : {}) };
    return { name, scope, json: JSON.stringify(json) };
  }
  if (transport !== "http" && transport !== "sse") throw new Error("transport must be stdio, http or sse");
  const url = typeof r.url === "string" ? r.url.trim() : "";
  let parsed: URL | undefined;
  try {
    parsed = new URL(url);
  } catch {
    /* refused below */
  }
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:") || url.length > 2000) throw new Error("url: an http:// or https:// address");
  if (parsed.username || parsed.password) throw new Error("url: put credentials in a header, not in the address");
  if (Object.keys(env).length) throw new Error("environment variables are for stdio servers");
  const headers = pairs(r.headers, HEADER_KEY, "headers");
  if (scope === "project") sharedSafe(headers, "header");
  const json = { type: transport, url, ...(Object.keys(headers).length ? { headers } : {}) };
  return { name, scope, json: JSON.stringify(json) };
}

/**
 * A server name `orch mcp login` accepts: one of the account's own servers or a plugin's ("plugin:figma:figma"). A
 * claude.ai connector ("claude.ai Gmail") is connected on claude.ai, not here.
 */
export function mcpLoginName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (name.startsWith("claude.ai ")) throw new Error("claude.ai connectors are connected in claude.ai's settings (Connectors)");
  if (!/^[A-Za-z0-9][\w.:@-]{0,149}$/.test(name)) throw new Error("invalid server name");
  return name;
}

// ---------- finding servers and plugins: the MCP registry and the account's plugin marketplaces ----------

/** The official MCP registry; ORCH_MCP_REGISTRY points elsewhere (tests). Anyone can publish there: the UI says so. */
export const MCP_REGISTRY = "https://registry.modelcontextprotocol.io";

/** A registry server, ready to prefill the Add server form (the person still reviews and adds it). */
export type McpFound = {
  /** The registry name, "<reverse domain>/<server>": the domain part is checked by the registry for its publisher. */
  id: string;
  title: string;
  description: string;
  publisher: string;
  version: string;
  /** How to add it: an address (http, sse) or a package started as a command; undefined when neither is usable. */
  add?: { name: string; transport: "http" | "sse" | "stdio"; url?: string; command?: string; args?: string[]; keys: string[]; secrets: string[] };
  /** Where it runs: "remote" (an address) or the package registry (npm, pypi, oci). */
  kind: string;
};

const str = (v: unknown, max = 300) =>
  typeof v === "string"
    ? v
        .replace(/[\r\n\t]+/g, " ")
        .trim()
        .slice(0, max)
    : "";
/** A name the Add form accepts, from the registry name's last part. */
const addName = (id: string) =>
  (id.split("/").pop() ?? id)
    .replace(/[^\w.-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .slice(0, 64) || "server";

type RegistryVar = { name?: unknown; isSecret?: unknown; isRequired?: unknown };
const varNames = (list: unknown) => (Array.isArray(list) ? (list as RegistryVar[]).filter((v) => typeof v?.name === "string" && v.name) : []);

/**
 * The registry's answer (`GET /v0/servers?search=…&version=latest`) as search results. A server with an address is added
 * as http or sse; otherwise its first npm or PyPI package as a command (npx -y / uvx), its first OCI image through
 * docker. Names of the headers or environment variables it asks for come along, never values.
 */
export function registryResults(json: unknown): McpFound[] {
  const list = json && typeof json === "object" && Array.isArray((json as { servers?: unknown }).servers) ? (json as { servers: unknown[] }).servers : [];
  const out: McpFound[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    const s = (entry as { server?: Record<string, unknown> })?.server;
    const id = str(s?.name, 200);
    if (!s || !id || seen.has(id)) continue;
    seen.add(id);
    const name = addName(id);
    const remote = (Array.isArray(s.remotes) ? s.remotes : []).find(
      (r: { type?: unknown; url?: unknown }) => /^https?:\/\//.test(str(r?.url, 2000)) && ["streamable-http", "http", "sse"].includes(str(r?.type)),
    ) as { type: string; url: string; headers?: unknown } | undefined;
    let add: McpFound["add"];
    let kind = "";
    if (remote) {
      const headers = varNames(remote.headers);
      add = {
        name,
        transport: remote.type === "sse" ? "sse" : "http",
        url: str(remote.url, 2000),
        keys: headers.map((h) => String(h.name)),
        secrets: headers.filter((h) => h.isSecret === true).map((h) => String(h.name)),
      };
      kind = "remote";
    } else {
      const pkg = (Array.isArray(s.packages) ? s.packages : []).find(
        (p: { registryType?: unknown; identifier?: unknown }) =>
          ["npm", "pypi", "oci"].includes(str(p?.registryType)) && /^[\w@./:-]+$/.test(str(p?.identifier, 200)),
      ) as { registryType: string; identifier: string; version?: unknown; environmentVariables?: unknown; transport?: { type?: unknown } } | undefined;
      if (pkg && (str(pkg.transport?.type) || "stdio") === "stdio") {
        const version = str(pkg.version, 50);
        const ref = pkg.registryType === "npm" && /^[\w.-]+$/.test(version) ? `${pkg.identifier}@${version}` : pkg.identifier;
        const env = varNames(pkg.environmentVariables);
        const run =
          pkg.registryType === "npm"
            ? { command: "npx", args: ["-y", ref] }
            : pkg.registryType === "pypi"
              ? { command: "uvx", args: [pkg.identifier] }
              : { command: "docker", args: ["run", "-i", "--rm", ...env.flatMap((e) => ["-e", String(e.name)]), pkg.identifier] };
        add = {
          name,
          transport: "stdio",
          ...run,
          keys: env.map((e) => String(e.name)),
          secrets: env.filter((e) => e.isSecret === true).map((e) => String(e.name)),
        };
        kind = pkg.registryType;
      }
    }
    out.push({
      id,
      title: str(s.title, 120) || id.split("/").pop() || id,
      description: str(s.description, 400),
      publisher: id.includes("/") ? id.split("/")[0] : "",
      version: str(s.version, 50),
      kind,
      ...(add ? { add } : {}),
    });
  }
  return out;
}

/**
 * The registry lists matches by name, not by relevance: the server named the query first, then names starting with it,
 * then names or titles containing it as a word, then the rest; servers that cannot be added last.
 */
export function rankFound(found: McpFound[], query: string): McpFound[] {
  const q = query.trim().toLowerCase();
  const word = new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
  const score = (f: McpFound) => {
    const last = (f.id.split("/").pop() ?? "").toLowerCase();
    const title = f.title.toLowerCase();
    let n =
      last === q || title === q
        ? 0
        : last.startsWith(q) || title.startsWith(q)
          ? 1
          : word.test(last) || word.test(title)
            ? 2
            : word.test(f.publisher.toLowerCase())
              ? 3
              : 4;
    if (!f.add) n += 10;
    return n;
  };
  return found
    .map((f, i) => ({ f, i, s: score(f) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.f);
}

/** A marketplace plugin in a search result: installed (and on) or not. */
export type PluginFound = { id: string; name: string; description: string; marketplace: string; installs?: number; installed: boolean; enabled?: boolean };

/**
 * `claude plugin list --available --json` searched: every word of `query` in the name, id or description; the most
 * installed first, installed ones marked. An empty query: the most installed.
 */
export function searchPlugins(json: unknown, query: string, limit = 40): PluginFound[] {
  const j = json && typeof json === "object" ? (json as { installed?: unknown; available?: unknown }) : {};
  const installed = new Map<string, boolean>();
  for (const p of Array.isArray(j.installed) ? j.installed : []) if (typeof p?.id === "string") installed.set(p.id, p.enabled !== false);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const out: PluginFound[] = [];
  // The marketplaces list only what is not installed: installed ones join with what the caller read from their manifest.
  const available = Array.isArray(j.available) ? j.available : [];
  const listed = new Set(available.map((p: { pluginId?: unknown }) => p?.pluginId));
  const own = (Array.isArray(j.installed) ? j.installed : [])
    .filter((p: { id?: unknown }) => typeof p?.id === "string" && !listed.has(p.id))
    .map((p: { id: string; description?: unknown }) => ({
      pluginId: p.id,
      name: p.id.split("@")[0],
      description: p.description,
      marketplaceName: p.id.split("@")[1],
    }));
  for (const p of [...own, ...available]) {
    const id = str(p?.pluginId, 200);
    if (!id) continue;
    const name = str(p?.name, 120) || id.split("@")[0];
    const description = str(p?.description, 500);
    const hay = `${id} ${name} ${description}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    out.push({
      id,
      name,
      description,
      marketplace: str(p?.marketplaceName, 120) || id.split("@")[1] || "",
      ...(typeof p?.installCount === "number" ? { installs: p.installCount } : {}),
      installed: installed.has(id),
      ...(installed.has(id) ? { enabled: installed.get(id) } : {}),
    });
  }
  // Installed ones first (what the account has), then the most installed.
  return out.sort((a, b) => Number(b.installed) - Number(a.installed) || (b.installs ?? 0) - (a.installs ?? 0) || a.name.localeCompare(b.name)).slice(0, limit);
}

/** A plugin id `orch plugins install|uninstall|enable|disable` accepts: name or name@marketplace. */
export function pluginId(raw: unknown): string {
  const id = typeof raw === "string" ? raw.trim() : "";
  if (!/^[A-Za-z0-9][\w.-]{0,99}(@[A-Za-z0-9][\w.-]{0,99})?$/.test(id)) throw new Error("invalid plugin id (name or name@marketplace)");
  return id;
}
