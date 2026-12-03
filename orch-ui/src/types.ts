// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { OrchEvent as WireEvent } from "../../orch-events";
import type { McpFound, McpServer, PluginFound } from "../../orch-mcp";

/** `note`: why a pending goal is waiting, e.g. "usage limit: retrying after …". */
export type Item = {
  id: number;
  goal: string;
  status: "pending" | "running" | "done" | "failed" | "blocked";
  note?: string;
  /** Ids of the goals it needs first. */
  after?: number[];
  attempts?: number;
  fromSpec?: boolean;
  /** The brief it came from. */
  brief?: string;
  /** Cost and time of its runs so far. */
  cost?: number;
  seconds?: number;
  /** The GitHub issue it came from (orch intake). */
  issue?: number;
  /** 1 (first) to 9; 3 when not set. */
  priority?: number;
};
export type TokenUsage = { input: number; output: number; cacheRead: number; cacheCreation: number };
export type RoundDiff = { text?: string; truncated?: boolean; unavailable?: string };
export type Round = {
  round: number;
  plan: string;
  touched: string[];
  passed: boolean;
  failures: string[];
  power?: Power;
  cost?: number;
  tokens?: TokenUsage;
  diff?: RoundDiff;
};
/** .orchestrator/last-run.json, written by orch.ts. `checkpoint` is set only while that branch still exists. */
export type LastRun = {
  goal: string;
  status?: "running" | "passed" | "failed";
  checkpoint?: string;
  cost?: number;
  tokens?: TokenUsage;
  state: Round[];
} | null;
/** A goal removed from the queue: its queue id then, its text, and when (ms). */
export type RemovedGoal = { id: number; goal: string; issue?: number; at: number };
export type Running = { pid: number; label: string; startedAt: number } | null;
/** One repo's state. `queued`: a start is waiting (for a free slot, the usage limit or the daily budget); `waitReason` says which. */
export type State = {
  repo: string;
  running: Running;
  queued?: boolean;
  waitReason?: string;
  queue: Item[];
  /** Goals removed from the queue (orch remove), newest first; Restore puts one back. */
  removed?: RemovedGoal[];
  lastRun: LastRun;
  /** A repo group's session (keyed by the group's run dir): its config. Absent for a repo. */
  group?: GroupConfig;
  /** A repo whose group runs (or waits to start): the group's name. Its own starts are refused meanwhile. */
  inGroup?: string;
  /** A repo's Claude profile id; absent: the default account. */
  profile?: string;
  /** A group's members' profile ids in its repos' order (null: the default); a group runs only when they agree. */
  memberProfiles?: (string | null)[];
};
/** A Claude Code account in its own folder (CLAUDE_CONFIG_DIR); `dailyBudget`: its own, in USD. */
export type Profile = { id: string; name: string; configDir: string; dailyBudget?: number };
/** Who an account is logged in as (`orch account --json`); id null is the default folder. `pending`: a login window is open. */
export type AccountStatus = {
  id: string | null;
  loggedIn: boolean | null;
  email?: string;
  org?: string;
  plan?: string;
  method?: string;
  configDir?: string;
  pending?: boolean;
};
/** One repo of a group (`orch group list --json`). `serve`: how the group starts the backend; `env`: the frontend's. */
export type GroupRepoConfig = {
  path: string;
  role: GroupRole;
  serve?: { command?: string; url: string; baseUrl?: string; timeout?: number };
  env?: Record<string, string>;
};
export type GroupConfig = { name: string; repos: GroupRepoConfig[]; contract?: string; integrationRounds?: number; dir: string };
/** One Claude account's limits: its usage-limit hold, daily budget and latest usage readings. */
export type UsageWindow = "fiveHour" | "week";
export type AccountLimits = {
  usageLimit: { repo: string; until: number } | null;
  budget: { limit: number | null; spent: number; day: string };
  usage: Partial<Record<UsageWindow, { pct: number; resetsAt: number }>>;
};
/**
 * Limits: the default Claude account's at the top level, every account (profile id, "" the default) under `accounts`.
 * The caps and keep-awake are one setting for all.
 */
export type Global = {
  usageLimit: { repo: string; until: number } | null;
  budget: { limit: number | null; spent: number; day: string };
  /** Latest subscription usage per window (percent, reset time in ms), from any repo's agent calls. */
  usage: Partial<Record<UsageWindow, { pct: number; resetsAt: number }>>;
  /** Percent caps per window; null = none. */
  usageCap: Record<UsageWindow, number | null>;
  /** Long runs keep the computer from sleeping (--keep-awake). */
  keepAwake: boolean;
  /** Each Claude account's limits (absent from an older server). */
  accounts?: Record<string, AccountLimits>;
};
/** Who this window is: the PC itself, or a paired device through the tunnel (view or control). */
export type ClientInfo = { remote: false } | { remote: true; role: "view" | "control"; name: string };
export type RemoteDevice = { id: string; name: string; role: "view" | "control"; agent: string; createdAt: number; lastSeen: number };
/** Remote access as the PC sees it (`/api/remote`, event `remote`). */
export type RemoteStatus = {
  enabled: boolean;
  tunnel: { status: "off" | "downloading" | "starting" | "on" | "error"; url?: string; error?: string };
  /** `before`: the role a device of that name and browser had before its key stopped working (offered back on Allow). */
  requests: { id: string; name: string; agent: string; createdAt: number; before?: "view" | "control" }[];
  devices: RemoteDevice[];
  /** Devices dropped at this start or when the tunnel's address changed, until one pairs again. */
  cleared: number;
};
export type Power = "max" | "heavy" | "balanced" | "economy" | "hybrid" | "local";
/** One of the user's Claude Code plugins (`orch plugins --json --details`). `enabled`: on in Claude Code itself. */
export type Plugin = { id: string; name: string; scope: string; enabled: boolean; tokens?: number };
export type { McpFound, McpServer, PluginFound };
/** `orch mcp list --json`: an account's servers as seen from a folder (a repo, or none). */
export type McpList = { configDir: string; repo: string; servers: McpServer[] };
/** What the Settings dialog sends to add a server (checked again by orch: `mcpAddSpec`). */
export type McpAdd = {
  name: string;
  scope: "user" | "local" | "project";
  transport: "stdio" | "http" | "sse";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
};
export type RosterEntry = { name: string; description: string; source: "builtin" | "user" | "project"; content: string };
export type RosterSkill = { name: string; description: string; source: "user" | "project" | "plugin" };
/** `disabled`: what this repo turned off (config skills.disable / agents.disable). */
export type AgentRoster = { agents: RosterEntry[]; skills: RosterSkill[]; swap?: Record<string, string>; disabled?: { skills: string[]; agents: string[] } };
/** One line of `orch doctor --json`. */
export type Finding = { name: string; level: "ok" | "warn" | "fail"; detail: string };

/** What orch sends (`orch-events.ts`, shared with the emitters) plus `stopped`, which useOrch.ts folds in when the process exits without `goal_end`. */
export type OrchEvent = WireEvent | { type: "stopped"; t: number };
export type HistoryEntry = {
  id: string;
  goal?: string;
  startedAt?: number;
  endedAt?: number;
  status: "passed" | "failed" | "unfinished" | "unreadable";
  cost?: number;
  truncated?: boolean;
  error?: string;
};
export type HistoryRecording = { events: OrchEvent[]; truncated: boolean };
export type ActivityKind = "read" | "search" | "edit" | "command" | "skill" | "web" | "agent" | "other" | "limit";
export type TaskView = {
  id: number;
  agent: string;
  phase: "foundation" | "build" | "verify";
  task: string;
  files: string[];
  status: "queued" | "running" | string; // then COMPLETE | PARTIAL | FAILED | PHANTOM | UNKNOWN | ERROR | SKIPPED | STOPPED | PASS | FAIL
  touched: string[];
  failures: string[];
  error?: string;
  report?: string;
  reportTruncated?: boolean;
  activity?: { kind: ActivityKind; t: number }[];
  cost?: number;
  tokens?: TokenUsage;
  startedAt?: number;
  endedAt?: number;
  /** Continued the agent's session from this earlier round. */
  resumed?: number;
  /** How full its context window is (latest reading, from `task_context`). */
  context?: { used: number; window: number };
  /** Its Claude Code session, when it ran in the repo: Continue in Claude Code resumes it. */
  session?: string;
};
export type RoundView = {
  round: number;
  power?: Power;
  /** Effective model per role this round (after overrides and escalation). */
  models?: Record<string, string>;
  /** "direct" for the fast path's single-agent attempt. */
  mode?: string;
  architect: "running" | "done";
  planned?: boolean;
  architectCost?: number;
  architectTokens?: TokenUsage;
  summary: string;
  tasks: TaskView[];
  /** `gate`: a gate check (config gateChecks), which agents cannot run. */
  checks?: { name: string; command: string; ok: boolean; code: number | null; ms: number; gate?: boolean }[];
  /** Gate checks not run this round because an ordinary check failed. */
  gateSkipped?: string[];
  checksStarted?: boolean;
  visualStarted?: boolean;
  passed?: boolean;
  failures: string[];
  cost?: number;
  tokens?: TokenUsage;
  diff?: RoundDiff;
  /** From a `stuck` event: why the next round escalates, or why the goal stopped. */
  note?: string;
  /** From a `critic` event: the plan critic's review (`revised`: the architect re-planned after a rejection). */
  critic?: { approved: boolean; issues: string[]; revised: boolean; cost?: number; tokens?: TokenUsage };
  /** From `review` events: diff reviews next to QA (lens "goal": the critic; "bugs": a reviewer). */
  reviews?: { agent: string; lens: "goal" | "bugs"; approved: boolean; issues: string[]; cost?: number; tokens?: TokenUsage }[];
  /** From an `unowned` event: files changed outside every task's list (`strict`: that failed the round). */
  unowned?: { files: string[]; strict: boolean };
  /** From a `visual` event: the browser check before QA (`problems` failed the round; screenshots under .orchestrator/visual/). */
  visual?: {
    url: string;
    shots: { path: string; viewport: number; theme: string; file: string }[];
    problems: string[];
    observations: string[];
    ms: number;
  };
};
export type RunView = {
  goal: string;
  /** --branch: the goal's branch and where it started (`goal_branch`); --pr: the pull request (`pr`). */
  branch?: { name: string; base: string };
  /** `link`: pushed, but no pull request was opened (another git host, or no gh): the host's page to open one. */
  pr?: { url?: string; link?: string; pushed?: boolean; error?: string };
  /** --pr: the pull request's CI checks (`ci` events): pass, fail, none, timeout. */
  ci?: { state: string; failed: string[] };
  /** --approve-plan: the plan waiting for an answer (`approval_wait`), cleared by `approval`. */
  approval?: { round: number; summary: string; tasks: { agent: string; phase: string; task: string; files?: string[] }[]; error?: string };
  questions?: { id: string; agent: string; round?: number; taskId?: number; question: string; options: string[]; answered: boolean }[];
  /** --commands: shell commands agents asked Agent M to run (`command_wait`), with the answer once `command_decided`. */
  commands?: AgentCommand[];
  maxRounds: number;
  dryRun: boolean;
  status: "running" | "passed" | "failed";
  endedAt?: number;
  historyError?: string;
  error?: string;
  checkpoint?: string;
  maxCost?: number;
  /** From a `waiting` event: the usage limit (or the usage window over a cap) resets around this time (ms). */
  waitingUntil?: number;
  /** `usage_limit` (the subscription's limit was hit) or `usage_cap` (paused at the user's own cap). */
  waitingReason?: string;
  /** Sum of the costs reported so far; `goal_end` replaces it with the exact total. */
  cost: number;
  /** Sum of agent-call token usage; `goal_end` replaces it with the exact total. */
  tokens?: TokenUsage;
  startedAt: number;
  rounds: RoundView[];
  /** The goal asked for goals: the architect proposed this many from the task list (under Big brief) and built nothing. */
  proposed?: number;
  /** `orch group run`: the group's own events (`group_start` … `group_end`, `group_rollback`). */
  group?: GroupView;
};

export type GroupRole = "backend" | "frontend";
/** A repo group's run, folded from its `group_*` events; the members' own events go to their repos' sessions. */
export type GroupView = {
  name: string;
  goal: string;
  repos: { path: string; role: GroupRole }[];
  /** The coordinator's API contract (`group_plan`; a revised one replaces it) and one goal per repo. */
  contract?: string;
  goals?: Partial<Record<GroupRole, string>>;
  /** The latest `group_step`: build, integration or fix, the member it started (a role) and the round. */
  step?: "build" | "integration" | "fix";
  stepRepo?: GroupRole;
  round?: number;
  skipped?: string;
  failed?: string;
  /** Integration ran against a backend the group did not start (no serve command). */
  external?: boolean;
  /** The latest `group_fault`: who the coordinator blamed for a failed integration and their fix goals. */
  fault?: { side: GroupRole | "both"; goals: Partial<Record<GroupRole, string>> };
  /** `group_end`: ok, why it failed, and where each member's work was parked (null: nothing to park). */
  ok?: boolean;
  reason?: string;
  parked?: Partial<Record<GroupRole, string | null>>;
  /** `group_end`: members whose park failed; their group checkpoint is kept and `orch group rollback` resets them to it. */
  kept?: Partial<Record<GroupRole, string>>;
  /** --approve-plan: the coordinator's plan waiting for an answer (`group_approval_wait`), cleared by `group_approval`. */
  approval?: { round: number; contract: string; goals: Partial<Record<GroupRole, string>> };
  /** `group_rollback`: the members were reset to the run's start; their later work is on these branches. */
  rolledBack?: boolean;
  rolledBackParked?: Partial<Record<GroupRole, string | null>>;
  /** `group_branch` (--branch / --pr, after a pass): each member's group branch and its pull request or link. */
  branches?: Partial<Record<GroupRole, { branch: string; base: string; url?: string; link?: string; error?: string }>>;
};

/** Agent M: a shell command an agent asked to run (--commands). `decision` once answered: allow, always, deny, timeout or cancelled. */
export type AgentCommand = {
  id: string;
  agent: string;
  round?: number;
  taskId?: number;
  tool: string;
  command: string;
  description?: string;
  /** "Always allow" is refused for it (a wildcard, parentheses or a secret would end up in the rule). */
  noAlways?: boolean;
  /** The words "Always allow <prefix> ..." would cover (e.g. "npm install"); absent when no prefix rule is offered. */
  prefix?: string;
  /** Agent M's check is on its way (`command_review`). */
  checking?: boolean;
  /** Agent M's check: what the command does and its risk; `manual`: why --auto-commands leaves it to you; `auto`: it allowed it. */
  review?: { summary?: string; risk?: "low" | "medium" | "high"; reason?: string; manual?: string; auto?: boolean; error?: string };
  decision?: string;
};
