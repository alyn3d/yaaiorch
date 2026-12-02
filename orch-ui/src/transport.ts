// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import type {
  AccountStatus,
  AgentRoster,
  ClientInfo,
  Finding,
  Global,
  HistoryEntry,
  HistoryRecording,
  OrchEvent,
  McpAdd,
  McpFound,
  McpList,
  PluginFound,
  Plugin,
  Profile,
  RemoteStatus,
  State,
} from "./types";

/** One repo's state, log and structured events since its last goal_start. */
/** Agent M's answer: the text, the session to continue, and what it cost. */
export type AgentMReply = { answer: string; session?: string; cost: number };

export type SessionInit = { state: State; log: string[]; events: OrchEvent[] };
export type Init = { sessions: SessionInit[]; maxParallel: number; global: Global; profiles?: Profile[] };
export type BrowserCandidate = { id: string; directory: string; script: string; scriptCommand: string; command: string; lifecycle: string[] };
export type BrowserSetup = {
  candidates: BrowserCandidate[];
  serve: { url: string; command?: string; auto?: BrowserCandidate } | null;
  enabled: boolean;
  browser: { path: string; via: string } | null;
};
/** `orch local --json`: Ollama as a repo sees it. */
export type LocalModelInfo = {
  name: string;
  size?: number;
  params?: string;
  quant?: string;
  /** The context it loads with; ctxSet false: Ollama's 4096 default. */
  ctx?: number;
  ctxSet?: boolean;
  /** From a tool check (undefined: not checked yet). */
  tools?: boolean;
  toolsDetail?: string;
  /** Loaded now: the share in GPU memory. */
  gpu?: number;
};
export type LocalStatus = { baseUrl: string; reachable: boolean; version?: string; error?: string; model?: string; models: LocalModelInfo[] };
export type LocalResult = { ok?: boolean; detail?: string; model?: string; warning?: string; name?: string; numGpu?: number };
export type Handlers = {
  onInit(d: Init): void;
  onSession(s: State): void;
  onLog(repo: string, line: string): void;
  onEvent(repo: string, e: OrchEvent): void;
  onGlobal(g: Global): void;
  /** `error`: why the server cannot be reached (it is still being retried). */
  onConnection(ok: boolean, error?: string): void;
  /** Who this window is (the PC, or a paired device and its role). */
  onClient(c: ClientInfo): void;
  /** Remote access status; sent to the PC's windows only. */
  onRemote(r: RemoteStatus): void;
  /** A Claude account's login changed (a login window opened, or the login landed); the PC's windows only. */
  onAccount(a: AccountStatus): void;
};
export interface Transport {
  /** Desktop: a native folder picker. Browser: the user types a path. */
  canPickRepo: boolean;
  subscribe(h: Handlers): () => void;
  /** A repo command (run, add, loop, learn, share, approve, answer, decide-command, split, split-accept, stop, clear-log, rollback); body carries `repo`. */
  call(path: string, body?: Record<string, unknown>): Promise<void>;
  /** Open a repo in a new tab: a picked folder (desktop) or the given path (browser). */
  addRepo(path?: string): Promise<void>;
  /** A new folder `name` in `parent`, opened as a repo, where `orch new` splits `spec` into goals (and starts with `start`). Returns the repo path. */
  newProject(p: NewProject): Promise<string>;
  /** Tauri: a folder picker for the parent folder; browser mode: null (type the path). */
  pickFolder(): Promise<string | null>;
  removeRepo(repo: string): Promise<void>;
  /** The repo tabs in a new order (the same repos); the server remembers it. */
  reorderRepos(repos: string[]): Promise<void>;
  /** Show the repo's folder in the system file manager. */
  revealRepo(repo: string): Promise<void>;
  setMaxParallel(n: number): Promise<void>;
  /** Daily budget across all repos in USD; null removes it. */
  setDailyBudget(usd: number | null): Promise<void>;
  /** Percent caps on the subscription's 5-hour and weekly usage; null removes one. */
  setUsageCap(cap: Global["usageCap"]): Promise<void>;
  /** Long runs keep the computer awake (applies to runs started from now on). */
  setKeepAwake(on: boolean): Promise<void>;
  /** Lift the usage-limit hold now ("Try now"): every account, or one (profile id, "" the default). */
  clearLimit(profile?: string): Promise<void>;
  /** A fresh 5-hour and weekly reading for an account (profile id, "" the default): one tiny Haiku call. */
  refreshUsage(profile: string): Promise<void>;
  /** Claude profiles (PC only): save the whole list; which profile a repo uses (null: the default account). */
  saveProfiles(list: Pick<Profile, "id" | "name" | "configDir" | "dailyBudget">[]): Promise<void>;
  setRepoProfile(repo: string, profile: string | null): Promise<void>;
  /** Who the default folder and each profile are logged in as. */
  profileStatus(): Promise<AccountStatus[]>;
  /** Open a terminal window on the PC running `claude auth login` for a profile (null: the default folder). */
  profileLogin(profile: string | null): Promise<void>;
  /** Make the repo folder a Git repository with a first commit (the doctor finding's Initialize Git). */
  initGit(repo: string): Promise<void>;
  /** Open a terminal on the PC that resumes an agent's Claude Code session in the repo (`orch continue`). */
  continueSession(repo: string, session: string): Promise<void>;
  /** First-run checks (`orch doctor`) for one repo; `pr`: the repo opens pull requests (`--pr`). */
  doctor(repo: string, pr?: boolean): Promise<Finding[]>;
  browserSetup(repo: string): Promise<BrowserSetup>;
  configureBrowser(repo: string, action: "enable" | "disable" | "login", id?: string): Promise<void>;
  /** Ollama and its models for this repo (orch local). */
  localStatus(repo: string): Promise<LocalStatus>;
  /** Set the repo's local model, check that a model calls tools, or make a 32k-context copy of it. */
  localAction(repo: string, action: "use" | "check" | "fit", model: string): Promise<LocalResult>;
  /** The repo's Claude Code plugins with their token cost (slow; the browser server caches it). */
  plugins(repo: string, fresh?: boolean): Promise<Plugin[]>;
  /** A Claude account's MCP servers (profile null: the default), as seen from a repo (or from no repo). Slow; cached. */
  mcp(repo: string | null, profile: string | null, fresh?: boolean): Promise<McpList>;
  /** Servers in the official MCP registry matching the words, each with how to add it (cached). */
  mcpSearch(q: string): Promise<McpFound[]>;
  /** Plugins in an account's marketplaces matching the words (empty: the most installed), installed ones first (cached). */
  pluginSearch(profile: string | null, q: string): Promise<PluginFound[]>;
  /** Install, uninstall, switch on or off a plugin of an account (user scope unless a repo's scope is given). */
  pluginAction(a: {
    profile: string | null;
    action: "install" | "uninstall" | "enable" | "disable";
    id: string;
    scope?: "user" | "project" | "local";
    repo?: string;
  }): Promise<void>;
  /** Add, remove or sign in to (a terminal on the PC) an account's MCP server. */
  mcpAction(
    a: { profile: string | null; repo: string | null } & (
      { action: "add"; server: McpAdd } | { action: "remove"; name: string; scope?: string } | { action: "login"; name: string }
    ),
  ): Promise<void>;
  /** Agents and skills discovered for a repo. */
  agents(repo: string): Promise<AgentRoster>;
  /** The repo's files (tracked and new, not ignored), for @-mentions in the goal box. */
  files(repo: string): Promise<string[]>;
  /** Save an image into the repo's .orchestrator/attachments (PC only); returns its path in the repo. */
  attach(repo: string, file: File): Promise<string>;
  history(repo: string): Promise<HistoryEntry[]>;
  historyRun(repo: string, id: string): Promise<HistoryRecording>;
  /** Fetch a screenshot path reported by orch, scoped to this repo's visual output directory. Returns an object URL. */
  visualImage(repo: string, file: string): Promise<string>;
  /** Save a project-level agent definition (also creates an override of a built-in or user agent). */
  saveAgent(repo: string, name: string, content: string): Promise<void>;
  /** Use a custom agent in a built-in role, or undo the mapping when `target` is omitted. */
  swapAgent(repo: string, role: string, target?: string): Promise<void>;
  /** The repo's always-allowed commands (config allow); `remove` drops one rule first. */
  allowed(repo: string, remove?: string): Promise<{ allow: string[] }>;
  /** Turn a skill or a custom agent on or off in this repo (config skills.disable / agents.disable). */
  toggleRoster(repo: string, kind: "skill" | "agent", name: string, enabled: boolean): Promise<void>;
  /** Agent M: ask about the setup and the open repos (Haiku, read-only); `session` continues a conversation; `profile`: the account it runs on (null: default). */
  agentMAsk(question: string, session?: string, profile?: string | null): Promise<AgentMReply>;
  /** Agent M: gather the machine status in the background so the first question is quick (fire and forget). */
  agentMWarm(profile?: string | null): Promise<void>;
  /** Remote access (PC only): turn the tunnel on or off, make a pairing link, answer a request, change or remove a device. */
  remoteEnable(on: boolean): Promise<RemoteStatus>;
  remotePairLink(): Promise<{ url: string; expiresIn: number }>;
  remoteDecide(id: string, allow: boolean, role?: "view" | "control"): Promise<void>;
  remoteDevice(id: string, change: { role: "view" | "control" } | { revoke: true }): Promise<void>;
  /** Create a repo group, or save over one of that name (`orch group add`). */
  saveGroup(g: GroupForm): Promise<void>;
  /** Delete a repo group's config (refused while it runs); its repos are not touched. */
  removeGroup(name: string): Promise<void>;
}

/** A repo group as the form edits it: absolute folders, the backend's serve, the frontend's env ({backend}: its URL). */
export type GroupForm = {
  name: string;
  backend: string;
  frontend: string;
  serveUrl?: string;
  serveCommand?: string;
  baseUrl?: string;
  env?: Record<string, string>;
};

// ---------- the server (server.ts) over HTTP + SSE ----------
// Browser mode: the page and the API share the server's origin, and the page asks the server for its session token.
// Desktop: the app starts the same server (bundled as server.mjs) on a free port and hands its address and token to
// the webview (`server_info`). Every /api call carries the token (see refuse() in server.ts). A restarted server has a
// new token (and in the app a new port), so a 403 or a dropped connection asks again and retries once.
// A paired phone (the page came through the tunnel) has no token: its device cookie goes with every request.
type Endpoint = { url: string; token: string };
const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const isRemotePage = !isTauri && typeof location !== "undefined" && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export const NOT_PAIRED = "This device is not paired with YAAIORCH, or it was removed. Pair it again from the PC.";
export const LOST_PC =
  "Lost the PC. If YAAIORCH restarted or remote access was turned off and on, its address changed: show a new QR code on the PC and pair this device again.";
const findEndpoint = (): Promise<Endpoint> =>
  isTauri
    ? invoke<Endpoint>("server_info").catch((e) => Promise.reject(new Error(String(e))))
    : isRemotePage
      ? fetch("/api/state", { cache: "no-store" }).then((r) => (r.status === 401 ? Promise.reject(new Error(NOT_PAIRED)) : { url: "", token: "" }))
      : fetch("/api/token", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`could not get the session token (${r.status})`))))
          .then((d: { token: string }) => ({ url: "", token: d.token }));
let endpointP: Promise<Endpoint> | null = null;
function endpoint(): Promise<Endpoint> {
  endpointP ??= findEndpoint().catch((e) => {
    endpointP = null;
    throw e;
  });
  return endpointP;
}
async function api(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const { url, token } = await endpoint();
  let r: Response;
  try {
    r = await fetch(`${url}${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), ...(token ? { "x-orch-token": token } : {}) } });
  } catch (e) {
    if (!retry) throw e;
    endpointP = null; // the app's server restarted on another port
    return api(path, init, false);
  }
  if (r.status === 403 && retry && !isRemotePage) {
    endpointP = null;
    return api(path, init, false);
  }
  return r;
}
async function post(path: string, body: Record<string, unknown>) {
  const r = await api(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
  return r.json().catch(() => ({}));
}

export type NewProject = {
  parent: string;
  name: string;
  spec: string;
  setup?: string;
  /** A git remote URL (any host) for origin; orch pushes main there. */
  remote?: string;
  start: boolean;
  power: string;
  maxCost?: number;
  /** With start: a budget for all the goals together. */
  maxCostTotal?: number;
  plugins?: unknown;
};

/**
 * A paired phone: long polling instead of the event stream, which Cloudflare's quick tunnels hold back. Each answer is
 * every event after `since` (a fresh init when too far behind), dispatched to the same handlers as the stream's.
 */
function pollSubscribe(h: Handlers): () => void {
  let stopped = false;
  let since = 0;
  /** When the PC last answered: after 30 s of silence the phone says why it may be gone. */
  let lastOk = Date.now();
  const ctl = new AbortController();
  const dispatch = (event: string, data: any) => {
    if (event === "init") h.onInit(data);
    else if (event === "session") h.onSession(data);
    else if (event === "log") h.onLog(data.repo, data.line);
    else if (event === "ev") h.onEvent(data.repo, data.ev);
    else if (event === "global") h.onGlobal(data);
    else if (event === "client") h.onClient(data);
  };
  void (async () => {
    while (!stopped) {
      try {
        const r = await fetch(`/api/poll?since=${since}`, { cache: "no-store", signal: ctl.signal });
        if (r.status === 401) {
          h.onConnection(false, NOT_PAIRED);
          await new Promise((ok) => setTimeout(ok, 10_000));
          continue;
        }
        if (!r.ok) throw new Error(r.statusText);
        const d: { seq: number; events: { event: string; data: unknown }[] } = await r.json();
        for (const e of d.events) dispatch(e.event, e.data);
        since = d.seq;
        lastOk = Date.now();
        h.onConnection(true);
      } catch {
        if (stopped) return;
        h.onConnection(false, Date.now() - lastOk > 30_000 ? LOST_PC : undefined);
        await new Promise((ok) => setTimeout(ok, 3000));
      }
    }
  })();
  return () => {
    stopped = true;
    ctl.abort();
  };
}

const web: Transport = {
  canPickRepo: false,
  subscribe(h) {
    if (isRemotePage) return pollSubscribe(h);
    // EventSource cannot send headers, so the token goes in the URL. A refused or dropped stream closes;
    // reconnect with a fresh token (the server may have restarted with a new one).
    let es: EventSource | null = null;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const data = (e: Event) => JSON.parse((e as MessageEvent).data);
    const connect = async () => {
      let ep: Endpoint;
      try {
        ep = await endpoint();
      } catch (e) {
        h.onConnection(false, String((e as Error).message ?? e));
        retry = setTimeout(connect, 2000);
        return;
      }
      if (stopped) return;
      es = new EventSource(`${ep.url}/api/events?token=${encodeURIComponent(ep.token)}`);
      es.onopen = () => h.onConnection(true);
      es.onerror = () => {
        h.onConnection(false);
        if (es?.readyState === EventSource.CLOSED && !stopped) {
          endpointP = null;
          retry = setTimeout(connect, 2000);
        }
      };
      es.addEventListener("init", (e) => h.onInit(data(e)));
      es.addEventListener("session", (e) => h.onSession(data(e)));
      es.addEventListener("log", (e) => {
        const d = data(e);
        h.onLog(d.repo, d.line);
      });
      es.addEventListener("ev", (e) => {
        const d = data(e);
        h.onEvent(d.repo, d.ev);
      });
      es.addEventListener("global", (e) => h.onGlobal(data(e)));
      es.addEventListener("client", (e) => h.onClient(data(e)));
      es.addEventListener("remote", (e) => h.onRemote(data(e)));
      es.addEventListener("account", (e) => h.onAccount(data(e)));
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      es?.close();
    };
  },
  call: (path, body = {}) => post(path, body),
  async addRepo(path) {
    if (!path?.trim()) throw new Error("type the repo's folder path");
    await post("add-repo", { path: path.trim() });
  },
  async newProject(p) {
    return (await post("new-project", p)).repo;
  },
  pickFolder: async () => null,
  removeRepo: (repo) => post("remove-repo", { repo }),
  reorderRepos: (repos) => post("reorder-repos", { repos }),
  revealRepo: (repo) => post("reveal", { repo }),
  setMaxParallel: (n) => post("settings", { maxParallel: n }),
  setDailyBudget: (usd) => post("settings", { dailyBudget: usd }),
  setUsageCap: (cap) => post("settings", { usageCap: cap }),
  setKeepAwake: (on) => post("settings", { keepAwake: on }),
  clearLimit: (profile) => post("clear-limit", profile === undefined ? {} : { profile }),
  refreshUsage: (profile) => post("usage-refresh", { profile }),
  saveProfiles: (list) => post("profiles", { profiles: list }),
  setRepoProfile: (repo, profile) => post("repo-profile", { repo, profile }),
  profileStatus: () => post("profile-status", {}),
  profileLogin: (profile) => post("profile-login", { profile }),
  initGit: (repo) => post("init-git", { repo }),
  continueSession: (repo, session) => post("continue-session", { repo, session }),
  remoteEnable: (on) => post("remote/enable", { on }),
  remotePairLink: () => post("remote/pair-code", {}),
  remoteDecide: (id, allow, role) => post("remote/decide", { id, allow, role }),
  remoteDevice: (id, change) => post("remote/device", { id, ...change }),
  async doctor(repo, pr) {
    const r = await api(`/api/doctor?repo=${encodeURIComponent(repo)}${pr ? "&pr=1" : ""}`);
    return r.ok ? r.json() : [{ name: "server", level: "fail", detail: r.statusText }];
  },
  async browserSetup(repo) {
    const r = await api(`/api/browser?repo=${encodeURIComponent(repo)}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  configureBrowser: (repo, action, id) => post("browser", { repo, action, id }),
  async localStatus(repo) {
    const r = await api(`/api/local?repo=${encodeURIComponent(repo)}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  localAction: (repo, action, model) => post("local", { repo, action, model }),
  async plugins(repo, fresh) {
    const r = await api(`/api/plugins?repo=${encodeURIComponent(repo)}${fresh ? "&fresh=1" : ""}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  async mcp(repo, profile, fresh) {
    const q = new URLSearchParams();
    if (repo) q.set("repo", repo);
    if (profile) q.set("profile", profile);
    if (fresh) q.set("fresh", "1");
    const r = await api(`/api/mcp?${q}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  mcpAction: (a) => post("mcp", a),
  async mcpSearch(q) {
    const r = await api(`/api/mcp-search?${new URLSearchParams({ q })}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  async pluginSearch(profile, q) {
    const r = await api(`/api/plugin-search?${new URLSearchParams({ q, ...(profile ? { profile } : {}) })}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  pluginAction: (a) => post("plugin-action", a),
  async files(repo) {
    const r = await api(`/api/files?repo=${encodeURIComponent(repo)}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return ((await r.json()) as { files: string[] }).files;
  },
  async attach(repo, file) {
    const data = await new Promise<string>((ok, fail) => {
      const reader = new FileReader();
      reader.onload = () => ok(String(reader.result).replace(/^data:[^,]*,/, ""));
      reader.onerror = () => fail(new Error("could not read the image"));
      reader.readAsDataURL(file);
    });
    return ((await post("attach", { repo, name: file.name, type: file.type, data })) as { path: string }).path;
  },
  async agents(repo) {
    const r = await api(`/api/agents?repo=${encodeURIComponent(repo)}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  async history(repo) {
    const r = await api(`/api/history?repo=${encodeURIComponent(repo)}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  async historyRun(repo, id) {
    const r = await api(`/api/history?repo=${encodeURIComponent(repo)}&id=${encodeURIComponent(id)}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json();
  },
  async visualImage(repo, file) {
    const query = new URLSearchParams({ repo, file });
    return api(`/api/visual?${query}`).then(async (r) => {
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
      return URL.createObjectURL(await r.blob());
    });
  },
  saveAgent: (repo, name, content) => post("agents", { repo, name, content }),
  swapAgent: (repo, role, target) => post("agents/swap", { repo, role, target }),
  toggleRoster: (repo, kind, name, enabled) => post("agents/toggle", { repo, kind, name, enabled }),
  allowed: (repo, remove) => post("allow", { repo, ...(remove ? { remove } : {}) }),
  agentMAsk: (question, session, profile) => post("agent-m/ask", { question, session, profile: profile ?? null }),
  agentMWarm: (profile) => post("agent-m/warm", { profile: profile ?? null }),
  saveGroup: (g) => post("group-save", g),
  removeGroup: (name) => post("group-remove", { name }),
};

// ---------- desktop: the same server, plus the native folder picker and file manager ----------
const desktop: Transport = {
  ...web,
  canPickRepo: true,
  async addRepo() {
    const p = await open({ directory: true, multiple: false, title: "Open a repo" });
    if (typeof p === "string") await web.addRepo(p);
  },
  async pickFolder() {
    const p = await open({ directory: true, multiple: false, title: "Where to create the project" });
    return typeof p === "string" ? p : null;
  },
  revealRepo: (repo) => revealItemInDir(repo).catch((e) => Promise.reject(new Error(`could not show the folder: ${e}`))),
};

export { isTauri };
export const transport: Transport = isTauri ? desktop : web;
