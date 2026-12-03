// Fake `claude` for tests: answers like `claude -p --output-format json` without calling any model.
// Use it through the launcher next to this file (`claude` on POSIX, `claude.cmd` on Windows) as CLAUDE_BIN.
//
// Behaviour by prompt:
//   architect ("Produce the plan")  -> a fixed plan: fe foundation src/types.ts, be build src/api.ts,
//                                      fe build .\src\ui.ts (backslash on purpose), qa verify
//   verifier ('{"passed": true | false')  -> verdict from FAKE_QA
//   anything else (implementer)     -> writes every "- <path>" listed in the prompt, ends "Status: COMPLETE"
//                                      (the fast path's `dev` agent writes src/direct.txt instead)
//
// Switches (environment):
//   FAKE_LOG=<file>          append one line per call: agent, permission mode, settings file, model, budget cap,
//                            and "adddirs=<a|b>" at the end when --add-dir was given
//   FAKE_ENV_LOG=<file>      append "<agent> configdir=<CLAUDE_CONFIG_DIR or ->" per agent call (Claude profiles);
//                            a local model's call (ANTHROPIC_BASE_URL set) also logs base, token, sonnet alias, apikey
//   FAKE_PROMPTS=<dir>       write each call's prompt to <dir>/<time>-<pid>-<random>-<agent>.txt
//   FAKE_QA=pass|fail|fail-once|needs-new   needs-new passes only if the prompt mentions src/ui.ts and src/api.ts;
//                            fail-once fails the first verdict in the repo, then passes
//   FAKE_TRANSIENT_ONCE=<agent>  that agent's first call fails with "API Error: 529 ... overloaded_error"
//   FAKE_STRAY_FILE=<path>   implementers also write this file, which no task owns
//   FAKE_BE_FILE=<path>     the file the plan gives the be task (default src/api.ts), to test path checks
//   FAKE_QA_NOTE=<text>      a passing QA verdict carries this in "notes"
//   FAKE_CRITIC=approve|reject|reject-once   the plan critic's answer (default approve)
//   FAKE_COST=<usd>          total_cost_usd per call (default 0.05)
//   FAKE_FAIL_AGENT=<name>   that implementer exits 1; FAKE_LOCK_REPO=<dir> then also leaves <dir>/.git/index.lock
//                            behind, so git cannot commit or reset there (a park that fails)
//   FAKE_HANG_AGENT=<name>   that implementer never returns; FAKE_HANG_REPO=<dir>: only in that repo, and it leaves
//                            <dir>/.git/index.lock first (a git add killed half way)
//   FAKE_SLOW=<seconds>      implementers sleep first
//   FAKE_ACTIVITY=<agents>    stream tool requests for these agents; FAKE_ACTIVITY_WAIT holds each call open (ms)
//                            FAKE_ACTIVITY_TOOLS=Read,Edit,...: stream just these tool names instead (demos)
//   FAKE_NOWRITE=1           implementers claim COMPLETE but write nothing
//   FAKE_REPORT=<text>      implementer report text before its status line
//   FAKE_CONTENT_DIR=<dir>   implementers write each file's content from <dir>/<path> when it is there (demos and
//                            screenshots: believable diffs); other files get the usual one-line marker
//   FAKE_TOKENS=<in>,<out>   the token usage every call reports (default 10,5), for demos
//   FAKE_NO_SESSION=1        a call with --resume fails like the real CLI when the session is gone
//   FAKE_ASK=fe,be           those agents ask one question each when offered the question protocol
//   FAKE_ASK_NO_SESSION=1    omit the session ID from the question reply
//   FAKE_COMMAND=<agent>=<cmd>[;<agent>=<cmd>]   with --permission-prompt-tool, that agent asks the MCP server
//                            from --mcp-config about running <cmd> (Bash) like the real CLI, and logs
//                            "<agent>: command=<cmd> behavior=<allow|deny> message=<why>"; FAKE_COMMAND_TOOL picks the tool
//                            FAKE_COMMAND_CRASH=1: the agent dies hard (with the MCP server) while its command waits;
//                            FAKE_COMMAND_DESC=<text>: the reason it gives (demos)
//   FAKE_COMMAND_RISK=low|medium|high|bad   Agent M's command check ("You are Agent M checking a shell command")
//                            (FAKE_COMMAND_SUMMARY: its sentence; FAKE_REVIEW_COST: its cost, else FAKE_COST; demos)
//                            rates every command so (default low; bad: a reply without JSON) and logs
//                            "command-review model=<m> cmd=<command>"
//   FAKE_PROBE=<agent>=<path>[;<agent>=<path>]   with a "probe" server in --mcp-config (orch run --probe), that agent
//                            calls its request tool with GET <path> and logs "<agent>: probe allowed=<--allowedTools> <reply>"
//   FAKE_CHAT_REPLY=<text>   orch chat (Agent M) answers with this text (demos)
//   FAKE_REVIEW_REJECT=a,b   these agents reject a diff review (--diff-critic, --review); others approve
//   FAKE_TIDY=bad            the notes tidy call returns no usable notes
//   FAKE_COVERAGE=missing|missing-once   the coverage check reports a missing goal (always, or the first time)
//   FAKE_SPLIT=deps          orch split returns A, B (needs A) and C (needs nothing)
//   FAKE_QA_FAIL_GOAL=<text> QA fails every round of a goal whose text contains this
//   FAKE_QA_FAIL_INTEGRATION=<n>  QA fails a goal containing "against the running backend" the first n times
//                            (counter in .orchestrator/fake-integration)
//   FAKE_GROUP_FAULT=backend|frontend|both   the group coordinator's fault call (default frontend); FAKE_GROUP_REVISE=1
//                            adds contract "REVISED". Without "Integration failed" in the prompt it answers a plan.
//                            FAKE_GROUP_BULLETS=1: every goal it gives starts with "- " (a markdown bullet list)
//                            FAKE_GROUP_PLAN_FILE=<file>: its plan is that JSON ({contract, goals}; demos)
//                            FAKE_GROUP_ONLY=backend|frontend: its plan has a goal for that repo only
//   FAKE_LEAK=<agent>        that implementer also writes leaked-by-<agent>.txt into its first --add-dir (another repo)
//   FAKE_SECRET_ONCE=<agent> that agent's first call writes an AWS-style access key into its files
// Also answers the notes tidy call and `orch share` (a CLAUDE.md section).
// Goals from the task list: `orch tasks` (with progress: TODO.md's ticked items done, the rest open) and an architect
// whose goal starts "what's next" or "make goals" propose one goal ("Do: <item>") per open "- [ ]" line of the repo's
// TODO.md not already in the queue. A "## heading" in TODO.md is the milestone of the items below it; an open item
// ending in "?" needs the owner (needs-you, with a question) and never becomes a goal.
// Every reply carries a new session_id; a call with --resume logs "<agent>: resume=<id> ...".
//   FAKE_BAD_PLAN_ONCE=1     the first plan is not JSON
//   FAKE_PLAN_FILE=<file>    the architect returns this plan (JSON) instead of the fixed one, for demos and
//                            for plans with browser checks ("visual" on the verify task)
//   FAKE_LIMIT_ON=3,4        those call numbers return the real usage-limit reply (counted per repo
//                            in .orchestrator/fake-calls.N, or at FAKE_LIMIT_FILE.N)
//   FAKE_LIMIT_AFTER=<n>     every call after the n-th returns the usage-limit reply
//   FAKE_USAGE=<5h>,<week>   with --output-format stream-json, print a rate_limit_event first with these
//                            utilizations (fractions, e.g. 0.83,0.24); windows reset FAKE_USAGE_RESET_S (3600) s from now
//   FAKE_PROFILE_USAGE=<5h>,<week>  fractions like FAKE_USAGE, used instead of FAKE_USAGE and FAKE_LOCAL_USAGE when
//                            CLAUDE_CONFIG_DIR is set (a Claude profile), so two accounts read differently (demos)
//   FAKE_LOCAL_USAGE=<5h>,<week>  answer the prompt "/usage" locally with these percentages, worded as the real CLI
//                            (plus a "Sonnet only" week line to ignore); unset, "/usage" goes to the model
//   FAKE_AUTH=profile       `auth status` / `auth login` per CLAUDE_CONFIG_DIR folder (see the auth branch below)
// Also answers `--version` and `auth status --json` for `orch doctor`, `plugin list --json` and
// `plugin details <id>` for `orch plugins`, and honours --max-budget-usd.
import { readFileSync, writeFileSync, existsSync, appendFileSync, mkdirSync, openSync, closeSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
if (args[0] === "--version") {
  console.log("9.9.9 (fake claude)");
  process.exit(0);
}
if (args[0] === "auth") {
  // FAKE_AUTH=profile: a CLAUDE_CONFIG_DIR folder is logged in once `auth login` ran there (marker file .fake-login,
  // holding FAKE_LOGIN_EMAIL); the default folder always is. Otherwise every folder is logged in.
  const marker = process.env.FAKE_AUTH === "profile" && process.env.CLAUDE_CONFIG_DIR ? join(process.env.CLAUDE_CONFIG_DIR, ".fake-login") : null;
  if (args[1] === "login") {
    if (marker) writeFileSync(marker, process.env.FAKE_LOGIN_EMAIL || "work@example.com");
    process.exit(0);
  }
  if (marker && !existsSync(marker)) console.log(JSON.stringify({ loggedIn: false, authMethod: "none" }));
  else if (marker)
    // Pretty-printed like the real CLI, with a field the UI must never get.
    console.log(
      JSON.stringify(
        {
          loggedIn: true,
          authMethod: "claude.ai",
          email: readFileSync(marker, "utf8"),
          orgName: "Work Org",
          subscriptionType: "max",
          accessToken: "sk-never-shown",
        },
        null,
        2,
      ),
    );
  else console.log(JSON.stringify({ loggedIn: true }));
  process.exit(0);
}
// `plugin list --json` and `plugin details <id>`: two enabled plugins and a disabled one. `plugin list --available
// --json` adds three marketplace plugins; `plugin install|uninstall|enable|disable ID` change the account's plugins,
// kept in <CLAUDE_CONFIG_DIR>/.fake-plugins.json. "needs-cmd@market" declares a command to run, so it is refused
// without -y, as the real CLI does. FAKE_PLUGIN_ROOT gives each plugin an installPath, <root>/<name>.
if (args[0] === "plugin") {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  const state = dir ? join(dir, ".fake-plugins.json") : null;
  const plugins =
    state && existsSync(state)
      ? JSON.parse(readFileSync(state, "utf8"))
      : [
          { id: "caveman@caveman", scope: "user", enabled: true },
          { id: "superpowers@claude-plugins-official", scope: "user", enabled: true },
          { id: "old@market", scope: "user", enabled: false },
        ];
  const market = [
    {
      pluginId: "figma@claude-plugins-official",
      name: "figma",
      description: "Figma designs in Claude Code",
      marketplaceName: "claude-plugins-official",
      installCount: 52000,
    },
    {
      pluginId: "sentry@claude-plugins-official",
      name: "sentry",
      description: "Sentry issues and traces",
      marketplaceName: "claude-plugins-official",
      installCount: 9000,
    },
    { pluginId: "needs-cmd@market", name: "needs-cmd", description: "Runs a setup command", marketplaceName: "market", installCount: 12 },
  ];
  const fakeLog = (line) => process.env.FAKE_LOG && appendFileSync(process.env.FAKE_LOG, `${line}\n`);
  const save = () => state && writeFileSync(state, JSON.stringify(plugins));
  const id = args[2];
  const at = plugins.findIndex((p) => p.id === id);
  if (args[1] === "list" && args.includes("--available"))
    console.log(JSON.stringify({ installed: plugins, available: market.filter((m) => !plugins.some((p) => p.id === m.pluginId)) }));
  else if (args[1] === "list") {
    const root = process.env.FAKE_PLUGIN_ROOT;
    console.log(JSON.stringify(root ? plugins.map((p) => ({ ...p, installPath: join(root, p.id.split("@")[0]) })) : plugins));
  } else if (args[1] === "details") console.log(`${args[2]}\n\nProjected token cost\n  Always-on:   ~1,234 tok   added to every session`);
  else if (args[1] === "install") {
    fakeLog(`plugin install ${id} configdir=${dir ?? ""}`);
    if (id === "needs-cmd@market" && !args.includes("-y")) {
      console.log(JSON.stringify({ error: "needs consent", shownCommand: "npm i -g needs-cmd" }));
      process.exit(1);
    }
    if (!market.some((m) => m.pluginId === id)) {
      console.error(`Plugin ${id} not found`);
      process.exit(1);
    }
    if (at < 0) plugins.push({ id, scope: "user", enabled: true });
    save();
    console.log(JSON.stringify({ ok: true }));
  } else if (["uninstall", "enable", "disable"].includes(args[1])) {
    fakeLog(`plugin ${args[1]} ${id} configdir=${dir ?? ""}`);
    if (at < 0) {
      console.error(`Plugin ${id} is not installed`);
      process.exit(1);
    }
    if (args[1] === "uninstall") plugins.splice(at, 1);
    else plugins[at].enabled = args[1] === "enable";
    save();
    console.log(JSON.stringify({ ok: true }));
  }
  process.exit(0);
}

// `mcp list|add-json|remove|login`, as the real CLI does. Servers live where Claude Code keeps them: the account's
// .claude.json (CLAUDE_CONFIG_DIR, user scope; `projects[<cwd>]` local scope) and ./.mcp.json (project scope). The
// account's claude.ai connectors: names in <CLAUDE_CONFIG_DIR>/.fake-connectors, one per line. Without CLAUDE_CONFIG_DIR
// it lists one figma server, as before. A server whose name starts with "auth" needs authentication.
if (args[0] === "mcp") {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  const file = dir ? join(dir, ".claude.json") : null;
  const read = (f) => (f && existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});
  const cwd = process.cwd().replace(/\\/g, "/");
  const fakeLog = (line) => process.env.FAKE_LOG && appendFileSync(process.env.FAKE_LOG, `${line}\n`);
  if (args[1] === "list") {
    fakeLog("mcp list");
    if (!dir) {
      console.log("Checking MCP server health...\n\nfigma: https://mcp.figma.com/mcp (HTTP) - ✓ Connected");
      process.exit(0);
    }
    const cj = read(file);
    const all = { ...(cj.mcpServers ?? {}), ...(read(".mcp.json").mcpServers ?? {}), ...(cj.projects?.[cwd]?.mcpServers ?? {}) };
    const lines = Object.entries(all).map(([name, c]) => {
      const target = c.url ? `${c.url} (${c.type === "sse" ? "SSE" : "HTTP"})` : [c.command, ...(c.args ?? [])].join(" ");
      return `${name}: ${target} - ${name.startsWith("auth") ? "! Needs authentication" : "✓ Connected"}`;
    });
    const connectors = existsSync(join(dir, ".fake-connectors")) ? readFileSync(join(dir, ".fake-connectors"), "utf8").split(/\r?\n/).filter(Boolean) : [];
    for (const c of connectors) lines.push(`claude.ai ${c}: https://${c.toLowerCase().replace(/\W/g, "")}.example/mcp - ✓ Connected`);
    console.log(`Checking MCP server health…\n\n${lines.join("\n")}`);
    process.exit(0);
  }
  const scopeAt = args.indexOf("--scope");
  const scope = scopeAt > 0 ? args[scopeAt + 1] : null;
  const rest = args.slice(2).filter((_, i, all) => !(all[i] === "--scope" || all[i - 1] === "--scope"));
  const save = (f, j) => writeFileSync(f, JSON.stringify(j, null, 2));
  if (args[1] === "add-json") {
    const [name, json] = rest;
    fakeLog(`mcp add-json scope=${scope} name=${name} json=${json}`);
    const server = JSON.parse(json);
    if (scope === "project") save(".mcp.json", { mcpServers: { ...(read(".mcp.json").mcpServers ?? {}), [name]: server } });
    else {
      const cj = read(file);
      if (scope === "local")
        cj.projects = {
          ...(cj.projects ?? {}),
          [cwd]: { ...(cj.projects?.[cwd] ?? {}), mcpServers: { ...(cj.projects?.[cwd]?.mcpServers ?? {}), [name]: server } },
        };
      else cj.mcpServers = { ...(cj.mcpServers ?? {}), [name]: server };
      save(file, cj);
    }
    console.log(`Added ${server.type} MCP server ${name} to ${scope} config`);
    process.exit(0);
  }
  if (args[1] === "remove") {
    const [name] = rest;
    fakeLog(`mcp remove scope=${scope} name=${name}`);
    const cj = read(file);
    const p = read(".mcp.json");
    let found = false;
    if ((!scope || scope === "local") && cj.projects?.[cwd]?.mcpServers?.[name]) {
      delete cj.projects[cwd].mcpServers[name];
      found = true;
    } else if ((!scope || scope === "project") && p.mcpServers?.[name]) {
      delete p.mcpServers[name];
      save(".mcp.json", p);
      found = true;
    } else if ((!scope || scope === "user") && cj.mcpServers?.[name]) {
      delete cj.mcpServers[name];
      found = true;
    }
    if (!found) {
      console.error(`No MCP server found with name: ${name}`);
      process.exit(1);
    }
    save(file, cj);
    console.log(`Removed MCP server ${name}`);
    process.exit(0);
  }
  if (args[1] === "login") {
    fakeLog(`mcp login name=${rest[0]}`);
    process.exit(0);
  }
  process.exit(1);
}

const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const env = process.env;
const agent = opt("--agent");
let prompt = readFileSync(0, "utf8");
const log = (s) => env.FAKE_LOG && appendFileSync(env.FAKE_LOG, s + "\n");
/**
 * TODO.md as the fake architect reads it: every "- [ ]" / "- [x]" item with the "## heading" it is under (its
 * milestone) and its status; an open item ending in "?" needs the owner ("needs-you", never a goal).
 */
const todoItems = () => {
  let milestone = "";
  const out = [];
  for (const l of existsSync("TODO.md") ? readFileSync("TODO.md", "utf8").split(/\r?\n/) : []) {
    const h = /^##\s+(.*)$/.exec(l);
    if (h) milestone = h[1].trim();
    const m = /^[-*]\s+\[([ xX])\]\s+(.*)$/.exec(l);
    if (!m) continue;
    const item = m[2].trim();
    const status = m[1] !== " " ? "done" : item.endsWith("?") ? "needs-you" : "open";
    out.push({ item, status, ...(milestone ? { milestone } : {}) });
  }
  return out;
};
/**
 * Goals from the repo's TODO.md, as orch tasks and a "what's next?" architect answer: one per open item (not
 * needs-you) that the prompt's queue list does not name, each needing the one before, with its milestone, quoting its
 * item as `source`. Every milestone's items: orch keeps a refill to its own milestone.
 */
const todoGoals = () =>
  todoItems()
    .filter((t) => t.status === "open" && !prompt.includes(`] Do: ${t.item}`))
    .map((t, i) => ({ goal: `Do: ${t.item}`, after: i ? [i] : [], source: t.item, ...(t.milestone ? { milestone: t.milestone } : {}) }));
if (env.FAKE_ENV_LOG) {
  // A local model's call (Ollama): where it goes, with which token and model aliases; never an API key.
  const local = env.ANTHROPIC_BASE_URL
    ? ` base=${env.ANTHROPIC_BASE_URL} token=${env.ANTHROPIC_AUTH_TOKEN || "-"} sonnet=${env.ANTHROPIC_DEFAULT_SONNET_MODEL || "-"} apikey=${env.ANTHROPIC_API_KEY ? "set" : "-"}`
    : "";
  appendFileSync(env.FAKE_ENV_LOG, `${agent ?? "-"}${local} configdir=${env.CLAUDE_CONFIG_DIR || "-"}\n`);
}
// `/usage` as a local command, worded as the real CLI prints it (no model call, cost 0). Unset: an older CLI,
// which sends it to the model like any prompt.
const profileUsage = env.CLAUDE_CONFIG_DIR && env.FAKE_PROFILE_USAGE ? env.FAKE_PROFILE_USAGE.split(",").map(Number) : undefined;
if (env.FAKE_LOCAL_USAGE && prompt.trim() === "/usage") {
  log("local /usage");
  const [h5, week] = profileUsage ? profileUsage.map((f) => Math.round(f * 100)) : env.FAKE_LOCAL_USAGE.split(",");
  const zone = "Europe/Bucharest";
  const at = (s) =>
    new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
      .format(new Date(Date.now() + s * 1000))
      .replace(/\s?([AP]M)$/, (_, x) => x.toLowerCase())
      .replace(":00", "");
  const result = [
    "You are currently using your subscription to power your Claude Code usage",
    "",
    `Current session: ${h5}% used · resets ${at(3 * 3600)} (${zone})`,
    `Current week (all models): ${week}% used · resets ${at(4 * 86400)} (${zone})`,
    `Current week (Sonnet only): 99% used · resets ${at(4 * 86400)} (${zone})`,
    "",
    "What's contributing to your usage?",
    "Last 24h · 539 requests · 22 sessions",
    "  88%  Start fresh when you switch tasks · run /clear",
  ].join("\n");
  console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, num_turns: 0, total_cost_usd: 0, local_command: "usage", result }));
  process.exit(0);
}
const cost = Number(env.FAKE_COST ?? 0.05);
const cap = opt("--max-budget-usd");
// FAKE_TOKENS=<input>,<output>: believable token counts per call (demos and screenshots).
const [tokensIn, tokensOut] = (env.FAKE_TOKENS ?? "10,5").split(",").map(Number);
const usage = { input_tokens: tokensIn, output_tokens: tokensOut, cache_creation_input_tokens: 2, cache_read_input_tokens: 3 };
// Every call gets a new session id (a resumed call is forked, as with --fork-session).
const session = `fake-${agent ?? "x"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const reply = (result, extra = {}) =>
  process.stdout.write(
    JSON.stringify({ type: "result", subtype: "success", is_error: false, result, total_cost_usd: cost, usage, session_id: session, ...extra }),
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const agentsFile = opt("--agents");
if (agentsFile) {
  const defs = JSON.parse(readFileSync(agentsFile, "utf8"));
  if (!defs[agent]) {
    reply(`agent ${agent} not in ${agentsFile}`, { is_error: true });
    process.exit(1);
  }
}
const addDirs = args.flatMap((a, i) => (a === "--add-dir" && i + 1 < args.length ? [args[i + 1]] : []));
log(
  `call agent=${agent} mode=${opt("--permission-mode")} settings=${opt("--settings")} model=${opt("--model")} cap=${cap} builtin=${Boolean(agentsFile)}` +
    (addDirs.length ? ` adddirs=${addDirs.join("|")}` : ""),
);
if (env.FAKE_PROMPTS) {
  // pid + time + a random tail: unique across parallel implementers without a shared counter.
  mkdirSync(env.FAKE_PROMPTS, { recursive: true });
  const n = `${Date.now()}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  writeFileSync(`${env.FAKE_PROMPTS}/${n}-${agent ?? "x"}.txt`, prompt);
}
if (env.FAKE_ACTIVITY?.split(",").includes(agent)) {
  const content = env.FAKE_ACTIVITY_TOOLS
    ? env.FAKE_ACTIVITY_TOOLS.split(",").map((name) => ({ type: "tool_use", name, input: {} }))
    : [
        { type: "tool_use", name: "Read", input: { file_path: env.FAKE_ACTIVITY_SECRET } },
        { type: "tool_use", name: "Edit", input: { new_string: env.FAKE_ACTIVITY_SECRET } },
        { type: "tool_use", name: env.FAKE_ACTIVITY_SECRET, input: {} },
        ...Array.from({ length: 52 }, () => ({ type: "tool_use", name: "Grep", input: {} })),
      ];
  // The turn's usage, as the real CLI streams it: 90.5k tokens in context (45% of a 200k window).
  const usage = { input_tokens: 1000, cache_read_input_tokens: 89000, cache_creation_input_tokens: 0, output_tokens: 500 };
  const line = JSON.stringify({ type: "assistant", message: { content, usage } }) + "\n";
  process.stdout.write(line.slice(0, 25));
  await sleep(10);
  process.stdout.write(line.slice(25));
  await sleep(Number(env.FAKE_ACTIVITY_WAIT ?? 0));
}
const resume = opt("--resume");
if (resume) {
  log(`${agent}: resume=${resume} fork=${args.includes("--fork-session")} new=${session} files=${prompt.includes("Your files (touch only these):")}`);
  if (prompt.includes("none of your files changed")) log(`${agent}: phantom nudge`);
  // The real CLI prints this on stderr and exits 1 without a result line.
  if (env.FAKE_NO_SESSION) {
    process.stderr.write(`No conversation found with session ID: ${resume}\n`);
    process.exit(1);
  }
}

// Subscription usage, as the real CLI streams it before the result line.
if (env.FAKE_USAGE && opt("--output-format") === "stream-json") {
  const [h5, week] = profileUsage ?? env.FAKE_USAGE.split(",").map(Number);
  const resetsAt = Math.floor(Date.now() / 1000) + Number(env.FAKE_USAGE_RESET_S ?? 3600);
  const win = (utilization) => ({ utilization, resetsAt, status: "allowed" });
  const unifiedWindows = { ...(Number.isFinite(h5) ? { five_hour: win(h5) } : {}), ...(Number.isFinite(week) ? { seven_day: win(week) } : {}) };
  process.stdout.write(
    JSON.stringify({ type: "rate_limit_event", rate_limit_info: { status: "allowed", resetsAt, rateLimitType: "five_hour", unifiedWindows } }) + "\n",
  );
}

// Usage limit, exactly as the real CLI reports it.
if (env.FAKE_LIMIT_ON || env.FAKE_LIMIT_AFTER) {
  const f = env.FAKE_LIMIT_FILE ?? ".orchestrator/fake-calls";
  let n = 1;
  for (;;) {
    try {
      closeSync(openSync(`${f}.${n}`, "wx"));
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      n++;
    }
  }
  const listed = (env.FAKE_LIMIT_ON ?? "").split(",").map(Number).includes(n);
  if (listed || (env.FAKE_LIMIT_AFTER && n > Number(env.FAKE_LIMIT_AFTER))) {
    log(`${agent}: usage limit (call ${n})`);
    process.stdout.write(
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: true,
        total_cost_usd: 0,
        result: "You've hit your 5-hour limit · resets 1:30am (Europe/London)",
      }),
    );
    process.exit(1);
  }
}

// A transient API error on this agent's first call (FAKE_TRANSIENT_ONCE=<agent>), as the CLI reports one.
if (env.FAKE_TRANSIENT_ONCE === agent) {
  const flag = `.orchestrator/fake-transient-${agent}`;
  if (!existsSync(flag)) {
    writeFileSync(flag, "1");
    log(`${agent}: transient error`);
    process.stdout.write(
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: true,
        total_cost_usd: 0,
        result: 'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',
      }),
    );
    process.exit(1);
  }
}

// Agent M's command check is a tiny Haiku call: FAKE_REVIEW_COST prices it on its own (demos), else FAKE_COST.
const reviewing = prompt.startsWith("You are Agent M checking a shell command");
const reviewCost = reviewing && env.FAKE_REVIEW_COST ? Number(env.FAKE_REVIEW_COST) : cost;
if (cap !== null && reviewCost > Number(cap)) {
  log(`${agent}: over budget`);
  process.stdout.write(JSON.stringify({ type: "result", subtype: "error_max_budget_usd", is_error: true, total_cost_usd: cost }));
  process.exit(1);
}

// Agent M's check of a waiting command (orch run --commands): one sentence and a risk rating.
if (reviewing) {
  const command = /<command>([\s\S]*?)<\/command>/.exec(prompt)?.[1] ?? "";
  log(`command-review model=${opt("--model")} strict=${args.includes("--strict-mcp-config")} cmd=${command}`);
  const risk = env.FAKE_COMMAND_RISK ?? "low";
  reply(risk === "bad" ? "I would rather not say." : JSON.stringify({ summary: env.FAKE_COMMAND_SUMMARY ?? `Runs ${command}.`, risk, reason: "fake check" }), {
    total_cost_usd: reviewCost,
  });
  process.exit(0);
}

// Agent M chat (orch chat): log how it was called and answer with what the status told it.
if (prompt.startsWith("You are Agent M")) {
  const adds = args.filter((_, i) => args[i - 1] === "--add-dir").length;
  log(
    `chat model=${opt("--model")} mode=${opt("--permission-mode")} allowed=${opt("--allowedTools")} strict=${args.includes("--strict-mcp-config")} adds=${adds} resume=${opt("--resume")} cwd=${process.cwd()}`,
  );
  if (env.FAKE_CHAT_FAIL) {
    reply("API Error: 500 boom", { is_error: true });
    process.exit(1);
  }
  const question = prompt.slice(prompt.lastIndexOf("Question: ") + "Question: ".length).trim();
  const queued = [...prompt.matchAll(/^- #(\d+) \[(\w+)\] (.+)$/gm)].map((m) => `#${m[1]} ${m[3]}`);
  if (env.FAKE_CHAT_REPLY) {
    reply(env.FAKE_CHAT_REPLY);
    process.exit(0);
  }
  reply(`Agent M heard: ${question}. Queued: ${queued.join("; ") || "nothing"}. MCP: ${/figma: .*Connected/.test(prompt) ? "figma connected" : "none"}.`);
  process.exit(0);
}

// --commands: ask the permission tool (orch permit, an MCP server over stdio) as the real CLI does before a shell command.
const permitTool = opt("--permission-prompt-tool");
if (permitTool) log(`${agent}: permit=${permitTool} mcp=${opt("--mcp-config")}`);
const wanted = (env.FAKE_COMMAND ?? "")
  .split(";")
  .map((x) => x.split("="))
  .find(([a]) => a === agent);
if (permitTool && wanted) {
  const command = wanted.slice(1).join("=");
  const server = JSON.parse(readFileSync(opt("--mcp-config"), "utf8")).mcpServers[permitTool.split("__")[1]];
  const child = spawn(server.command, server.args, { env: { ...process.env, ...server.env }, stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
  const replies = new Map();
  let buf = "";
  child.stdout.setEncoding("utf8").on("data", (d) => {
    buf += d;
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const m = JSON.parse(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      replies.get(m.id)?.(m);
    }
  });
  let next = 0;
  const rpc = (method, params) =>
    new Promise((resolve) => {
      const id = ++next;
      replies.set(id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake-claude", version: "0" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const tools = await rpc("tools/list", {});
  if (!tools.result.tools.some((t) => `mcp__${permitTool.split("__")[1]}__${t.name}` === permitTool)) throw new Error("permission tool not listed");
  if (env.FAKE_COMMAND_CRASH) {
    // Ask, then die hard (with the MCP server) while the command waits for an answer: no outcome is written.
    void rpc("tools/call", { name: permitTool.split("__")[2], arguments: { tool_name: "Bash", input: { command }, tool_use_id: "toolu_fake" } });
    const dir = ".orchestrator/commands";
    while (!(existsSync(dir) && readdirSync(dir).some((f) => /^[0-9a-f-]{36}\.json$/.test(f)))) await sleep(50);
    await sleep(400); // let the run announce it
    child.kill("SIGKILL");
    log(`${agent}: crashed while ${command} waits`);
    process.exit(1);
  }
  const res = await rpc("tools/call", {
    name: permitTool.split("__")[2],
    arguments: {
      tool_name: env.FAKE_COMMAND_TOOL ?? "Bash",
      input: { command, description: env.FAKE_COMMAND_DESC ?? "needed for the task" },
      tool_use_id: "toolu_fake",
    },
  });
  const answer = JSON.parse(res.result.content[0].text);
  log(`${agent}: command=${command} behavior=${answer.behavior} message=${answer.message ?? ""}`);
  child.stdin.end();
}

// --probe: call the probe tool (orch probe, an MCP server from one of the --mcp-config files) like the real CLI would.
const probeWanted = (env.FAKE_PROBE ?? "")
  .split(";")
  .map((x) => x.split("="))
  .find(([a]) => a === agent);
if (probeWanted) {
  const at = args.indexOf("--mcp-config");
  const files = at < 0 ? [] : args.slice(at + 1).filter((a, i, all) => !all.slice(0, i + 1).some((x) => x.startsWith("--")));
  const server = files.map((f) => JSON.parse(readFileSync(f, "utf8")).mcpServers?.probe).find(Boolean);
  if (!server) log(`${agent}: probe none`);
  else {
    const child = spawn(server.command, server.args, { env: { ...process.env, ...server.env }, stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
    const replies = new Map();
    let buf = "";
    child.stdout.setEncoding("utf8").on("data", (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const m = JSON.parse(buf.slice(0, nl));
        buf = buf.slice(nl + 1);
        replies.get(m.id)?.(m);
      }
    });
    let next = 0;
    const rpc = (method, params) =>
      new Promise((resolve) => {
        const id = ++next;
        replies.set(id, resolve);
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });
    await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake-claude", version: "0" } });
    const res = await rpc("tools/call", { name: "request", arguments: { path: probeWanted.slice(1).join("=") } });
    const text = res.result.content[0].text.split("\n").filter(Boolean).join(" | ");
    log(`${agent}: probe allowed=${opt("--allowedTools")} ${res.result.isError ? "error " : ""}${text}`);
    child.stdin.end();
  }
}

const questionFlag = `.orchestrator/fake-question-${agent}`;
if (env.FAKE_ASK?.split(",").includes(agent) && prompt.includes("@@ORCH_QUESTION@@") && !existsSync(questionFlag)) {
  writeFileSync(questionFlag, prompt);
  reply(
    `@@ORCH_QUESTION@@${JSON.stringify({ question: `How should ${agent} proceed?`, options: ["Option A", "Option B"] })}`,
    env.FAKE_ASK_NO_SESSION ? { session_id: null } : {},
  );
  process.exit(0);
}
if (prompt.startsWith("The user answered your question:") && existsSync(questionFlag)) {
  log(`${agent}: answer=${JSON.parse(prompt.split("\n")[0].slice("The user answered your question: ".length))}`);
  prompt = readFileSync(questionFlag, "utf8");
}

if (prompt.startsWith("You are the group coordinator.")) {
  // Repo groups: a plan (contract and both goals), or after "Integration failed" a fault call.
  const bullet = env.FAKE_GROUP_BULLETS ? "- " : "";
  if (prompt.includes("Integration failed")) {
    const fault = env.FAKE_GROUP_FAULT ?? "frontend";
    const sides = fault === "both" ? ["backend", "frontend"] : [fault];
    log(`coordinator: fault=${fault}`);
    reply(
      "```json\n" +
        JSON.stringify({
          fault,
          goals: Object.fromEntries(sides.map((s) => [s, `${bullet}fix the ${s} so it matches the contract`])),
          ...(env.FAKE_GROUP_REVISE ? { contract: "REVISED" } : {}),
        }) +
        "\n```",
    );
  } else if (env.FAKE_GROUP_PLAN_FILE) {
    // A hand-written plan (screenshots and demos): {contract, goals: {backend, frontend}}.
    log("coordinator: plan from file");
    reply("```json\n" + readFileSync(env.FAKE_GROUP_PLAN_FILE, "utf8") + "\n```");
  } else {
    log("coordinator: plan");
    reply(
      "```json\n" +
        JSON.stringify({
          contract: "GET /api/items → Item[]",
          goals: Object.fromEntries(
            Object.entries({ backend: `${bullet}serve GET /api/items`, frontend: `${bullet}show the items from GET /api/items` }).filter(
              ([role]) => !env.FAKE_GROUP_ONLY || role === env.FAKE_GROUP_ONLY,
            ),
          ),
        }) +
        "\n```",
    );
  }
} else if (prompt.includes("Review this change")) {
  // Diff review (critic against the goal, or a reviewer for bugs): FAKE_REVIEW_REJECT=<agent,agent> reject.
  const lens = prompt.includes("against the goal") ? "goal" : "bugs";
  const reject = (env.FAKE_REVIEW_REJECT ?? "").split(",").includes(agent);
  log(`review: agent=${agent} lens=${lens} patch=${prompt.includes("The change") && prompt.includes("diff --git")} ${reject ? "rejected" : "approved"}`);
  reply(reject ? `{"approved": false, "issues": ["${agent} found a bug in src/api.ts"]}` : '{"approved": true, "issues": []}');
} else if (prompt.includes("Split the brief into goals")) {
  // orch new / orch split: two goals (and, for a new project, a check that always passes).
  const fresh = prompt.includes("A new project");
  log(`split: fresh=${fresh} brief=${/Brief:\n([^\n]*)/.exec(prompt)?.[1] ?? ""} setup=${prompt.includes("the orchestrator installs them with")}`);
  reply(
    JSON.stringify(
      fresh
        ? { goals: ["Set up the project", "Add the first feature"], checks: { test: 'node -e "process.exit(0)"', "bad name!": "x" } }
        : env.FAKE_SPLIT === "deps"
          ? {
              goals: [
                { goal: "[A] Build part A", after: [] },
                { goal: "[B] Build part B on A", after: [1] },
                { goal: "[C] Build part C alone", after: [] },
              ],
            }
          : { goals: [{ goal: "[A] Build part A", after: [] }, "[B] Build part B", 42, ""] },
    ),
  );
} else if (prompt.includes("that is not done yet")) {
  // Coverage check: FAKE_COVERAGE=missing-once reports one missing goal the first time, then none.
  const flag = ".orchestrator/fake-coverage-done";
  const missing = env.FAKE_COVERAGE === "missing" || (env.FAKE_COVERAGE === "missing-once" && !existsSync(flag));
  if (env.FAKE_COVERAGE === "missing-once") writeFileSync(flag, "1");
  log(`coverage: sawGoals=${prompt.includes("[done] [A] Build part A")} ${missing ? "missing" : "covered"}`);
  reply(JSON.stringify({ goals: missing ? ["[C] Build the part that was missed"] : [] }));
} else if (prompt.includes("Tidy these lessons")) {
  // notes.md past its size limit: FAKE_TIDY=bad returns something unusable.
  log(`tidy: called sawLessons=${prompt.includes("FAKE LESSON")}`);
  reply(env.FAKE_TIDY === "bad" ? "no idea" : JSON.stringify({ notes: "- FAKE TIDIED: one merged lesson" }));
} else if (prompt.includes("section of this repository's CLAUDE.md")) {
  log(`share: called brief=${prompt.includes("FAKE BRIEF")} earlier=${prompt.includes("earlier version of this section")}`);
  reply(JSON.stringify({ section: "FAKE SECTION: build with npm test; src/ holds the code." }));
} else if (prompt.includes("Study this repository")) {
  // orch learn: a read-only pass that returns the project brief.
  log(`learn: called old=${prompt.includes("The current project brief")}`);
  reply(JSON.stringify({ brief: "FAKE BRIEF learned: node project, src/ holds the code, tests in test/." }));
} else if (prompt.includes("Check this repository's task list")) {
  // orch tasks: TODO.md's items (todoItems) with a note, or a question for one that needs the owner; the open ones not
  // in the queue become goals.
  const progress = todoItems().map((t) => ({
    ...t,
    ...(t.status === "needs-you" ? { question: "Which one should it be?" } : { note: t.status === "open" ? "not in the code yet" : "in the code" }),
  }));
  log(`tasks: called queueShown=${prompt.includes("Already in the queue") || prompt.includes("The queue is empty")} brief=${prompt.includes("FAKE BRIEF")}`);
  reply(JSON.stringify({ file: progress.length ? "TODO.md" : "", progress: [...progress, { item: "junk", status: "maybe" }], goals: todoGoals() }));
} else if (prompt.includes("Produce the plan") && prompt.includes("do not plan a build") && /^Goal: (what'?s next|make goals)/im.test(prompt)) {
  // A goal that asks for goals: the architect answers with the open TODO.md items instead of a plan.
  log(`architect: proposed goals queueShown=${prompt.includes("Already in the queue") || prompt.includes("The queue is empty")}`);
  reply(JSON.stringify({ summary: "next goals from TODO.md", goals: todoGoals() }));
} else if (prompt.includes("Produce the plan")) {
  const flag = ".orchestrator/fake-bad-plan-done";
  if (env.FAKE_BAD_PLAN_ONCE && !existsSync(flag)) {
    writeFileSync(flag, "1");
    log("architect: bad plan");
    reply("Here you go: { not json");
  } else {
    if (prompt.includes("previous reply was rejected")) log("architect: got rejection reason");
    if (prompt.includes("Do not repeat the previous plan")) log("architect: got stuck note");
    if (prompt.includes("A reviewer rejected your plan")) log("architect: got critic issues");
    if (prompt.includes("The user's brief this goal is part of")) log("architect: saw the brief");
    if (prompt.includes("## Browser checks")) log("architect: browser checks offered");
    if (prompt.includes("fails its CI checks")) log(`architect: ci fix${prompt.includes("Expected 2, got 3") ? " with log" : ""}`);
    if (prompt.includes("cut short by the Claude usage limit")) log(`architect: resumed with ${(prompt.match(/^- orch: /gm) ?? []).length} commit(s)`);
    const human = /The person reviewing your plan rejected it:\n(.*)/.exec(prompt);
    if (human) log(`architect: got human rejection: ${human[1]}`);
    log(`architect: notes=${prompt.includes("Notes from earlier goals") && prompt.includes("FAKE LESSON") ? "seen" : "none"}`);
    // Context between rounds and the project brief, as the architect sees them.
    if (prompt.includes("may be out of date")) log("architect: brief stale");
    log(
      `architect: previousRound=${/What round \d+ did/.test(prompt) && prompt.includes("Plan: fake plan")} brief=${prompt.includes("FAKE BRIEF") ? "seen" : prompt.includes("No project brief exists yet") ? "asked" : "none"}`,
    );
    // FAKE_PLAN_FILE: a plan of your own (JSON), for demos and screenshots.
    const plan = env.FAKE_PLAN_FILE
      ? JSON.parse(readFileSync(env.FAKE_PLAN_FILE, "utf8"))
      : {
          summary: "fake plan",
          tasks: [
            { agent: "fe", phase: "foundation", task: "types", files: ["src/types.ts"] },
            { agent: "be", phase: "build", task: "api", files: [env.FAKE_BE_FILE ?? "src/api.ts"] },
            { agent: "fe", phase: "build", task: "ui", files: [".\\src\\ui.ts"] },
            { agent: "qa", phase: "verify", task: "check it" },
          ],
          ...(prompt.includes("No project brief exists yet") ? { brief: "FAKE BRIEF: a fake repo with src/ and no checks." } : {}),
        };
    reply("```json\n" + JSON.stringify(plan) + "\n```");
  }
} else if (prompt.includes('{"approved": true | false')) {
  // Plan critic: FAKE_CRITIC=approve (default) | reject | reject-once.
  const mode = env.FAKE_CRITIC ?? "approve";
  const flag = ".orchestrator/fake-critic-done";
  const reject = mode === "reject" || (mode === "reject-once" && !existsSync(flag));
  if (mode === "reject-once") writeFileSync(flag, "1");
  log(`critic: ${reject ? "rejected" : "approved"} sawPlan=${prompt.includes('"fake plan"')}`);
  reply(reject ? '{"approved": false, "issues": ["the plan forgets the tests"]}' : '{"approved": true, "issues": []}');
} else if (prompt.includes('{"passed": true | false')) {
  const mode = env.FAKE_QA ?? "pass";
  const sawNew = /ui\.ts/.test(prompt) && /api\.ts/.test(prompt);
  if (prompt.includes("## Project brief")) log("qa: got brief");
  if (prompt.includes("outside every task's file list")) log("qa: told about files outside the plan");
  if (prompt.includes("## Browser check"))
    log(`qa: browser check shots=${(prompt.match(/\.png: /g) ?? []).length} measured=${prompt.includes("uncaught page errors")}`);
  log(`qa: sawNewFiles=${sawNew}`);
  // FAKE_QA_FAIL_GOAL=<text>: fail every verdict for a goal whose text contains it.
  const goalLine = /^Goal: (.*)$/m.exec(prompt)?.[1] ?? "";
  if (env.FAKE_QA_FAIL_GOAL && goalLine.includes(env.FAKE_QA_FAIL_GOAL)) {
    log(`qa: failing goal ${goalLine}`);
    reply('{"passed": false, "failures": ["fake failure for this goal"]}');
    process.exit(0);
  }
  // FAKE_QA_FAIL_INTEGRATION=<n>: a goal containing "against the running backend" fails its first n verdicts.
  if (env.FAKE_QA_FAIL_INTEGRATION && goalLine.includes("against the running backend")) {
    const f = ".orchestrator/fake-integration";
    const seen = existsSync(f) ? Number(readFileSync(f, "utf8")) : 0;
    if (seen < Number(env.FAKE_QA_FAIL_INTEGRATION)) {
      writeFileSync(f, String(seen + 1));
      log(`qa: failing integration goal (${seen + 1}/${env.FAKE_QA_FAIL_INTEGRATION})`);
      reply('{"passed": false, "failures": ["fake integration failure"]}');
      process.exit(0);
    }
  }
  const failOnce = mode === "fail-once" && !existsSync(".orchestrator/fake-qa-failed");
  if (failOnce) writeFileSync(".orchestrator/fake-qa-failed", "1");
  if (mode === "fail" || failOnce) reply('{"passed": false, "failures": ["fake failure"]}');
  else if (mode === "needs-new" && !sawNew) reply('{"passed": false, "failures": ["QA did not see new files"]}');
  else reply(JSON.stringify({ passed: true, failures: [], ...(env.FAKE_QA_NOTE ? { notes: [env.FAKE_QA_NOTE] } : {}) }));
} else {
  if (env.FAKE_FAIL_AGENT === agent) {
    log(`${agent}: crashing`);
    if (env.FAKE_LOCK_REPO) writeFileSync(`${env.FAKE_LOCK_REPO}/.git/index.lock`, "");
    process.exit(1);
  }
  const hangHere = !env.FAKE_HANG_REPO || realpathSync(process.cwd()) === realpathSync(env.FAKE_HANG_REPO);
  if (env.FAKE_HANG_AGENT === agent && hangHere) {
    log(`${agent}: hanging`);
    // As if the process tree were killed during a git add: the lock stays behind.
    if (env.FAKE_HANG_REPO) writeFileSync(`${env.FAKE_HANG_REPO}/.git/index.lock`, "");
    setInterval(() => {}, 1000);
    await new Promise(() => {});
  }
  if (env.FAKE_SLOW) await sleep(Number(env.FAKE_SLOW) * 1000);
  if (prompt.includes("## Project brief")) log(`${agent}: got brief`);
  if (env.FAKE_LOG_CWD) log(`${agent}: cwd=${process.cwd()} baselineTypes=${existsSync("src/types.ts")}`);
  if (env.FAKE_LOG_DEPENDENCIES) log(`dependencies ${agent}: cwd=${process.cwd()} node_modules=${existsSync("node_modules")}`);
  // The fast path's generalist gets no file list; it writes one file of its own.
  // Only the task's own file list counts, not bullet points in the brief or the notes above it.
  const own = prompt.split("Your files (touch only these):")[1]?.split("\n## ")[0] ?? "";
  const files = agent === "dev" ? ["src/direct.txt"] : [...own.matchAll(/^- (.+)$/gm)].map((m) => m[1].trim());
  if (prompt.includes("## Dependencies")) log(`${agent}: told about setup`);
  if (!env.FAKE_NOWRITE)
    for (const f of files) {
      mkdirSync(dirname(f), { recursive: true });
      // A package.json gets a real test script (the same every time), so its checks can be found and run.
      const demo = env.FAKE_CONTENT_DIR ? `${env.FAKE_CONTENT_DIR}/${f.replace(/\\/g, "/").replace(/^\.\//, "")}` : "";
      writeFileSync(
        f,
        demo && existsSync(demo)
          ? readFileSync(demo, "utf8")
          : f.endsWith("package.json")
            ? JSON.stringify({ name: "x", scripts: { test: 'node -e "process.exit(0)"' } })
            : `// ${agent} ${Date.now()} ${Math.random()}\n`,
      );
    }
  // FAKE_SECRET_ONCE=<agent>: that agent's first write puts an AWS-style key into its files (built here, so this
  // source never holds one).
  const secretFlag = ".orchestrator/fake-secret-done";
  if (env.FAKE_SECRET_ONCE === agent && !existsSync(secretFlag)) {
    writeFileSync(secretFlag, "1");
    for (const f of files) writeFileSync(f, `export const key = "${"AKIA" + "ABCDEFGHIJKLMNOP"}";\n`);
    log(`${agent}: wrote a secret`);
  }
  if (env.FAKE_LEAK === agent && addDirs.length) {
    writeFileSync(`${addDirs[0]}/leaked-by-${agent}.txt`, "written into another repo\n");
    log(`${agent}: leaked into ${addDirs[0]}`);
  }
  if (env.FAKE_STRAY_FILE && agent === "be") {
    mkdirSync(dirname(env.FAKE_STRAY_FILE), { recursive: true });
    writeFileSync(env.FAKE_STRAY_FILE, "not in any task's list\n");
  }
  if (env.FAKE_SHARED_FILE && (agent === "be" || files.some((f) => f.endsWith("ui.ts")))) {
    mkdirSync(dirname(env.FAKE_SHARED_FILE), { recursive: true });
    writeFileSync(env.FAKE_SHARED_FILE, `shared from ${agent}\n`);
  }
  log(`${agent}: wrote ${env.FAKE_NOWRITE ? "nothing" : files.join(",")}`);
  reply(`${env.FAKE_REPORT ?? "done"}\nStatus: COMPLETE`);
}
