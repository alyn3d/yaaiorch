<p align="center"><img src="docs/assets/logo-256.png" alt="YAAIORCH logo" width="96" height="96"></p>

# YAAIORCH — Yet Another AI Orchestrator

<p align="center"><b>Hand Claude Code a goal, or a whole backlog. YAAIORCH plans it, builds it in parallel, runs your own
tests, and only stops when they pass.</b></p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9PLGJTF4M7D4?mode=direct">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://get.microsoft.com/images/en-us%20light.svg">
      <img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Download YAAIORCH from the Microsoft Store" width="200">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://github.com/alyn3d/yaaiorch/releases/latest"><b>Download</b></a> ·
  <a href="https://yaaiorch.dev/">Project site</a> ·
  <a href="docs/evals/">Eval results</a> ·
  <a href="#quick-start-from-source">Build from source</a>
</p>

<p align="center"><img src="docs/assets/demo.gif" alt="A real YAAIORCH run: a goal is typed, the architect plans it, two agents build the API and the page in parallel, the tests and QA pass, and the round's diff is shown" width="800"></p>
<p align="center"><sub>A real run, sped up: one goal on a small bookmarks app, passed in round 1 for $0.37 at the economy tier.</sub></p>

## Try it

1. Have [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) installed and logged in
   (`claude auth status`), and git.
2. Install the desktop app. Windows: [get it from the Microsoft Store](https://apps.microsoft.com/detail/9PLGJTF4M7D4).
   macOS and Linux: `curl -fsSL https://yaaiorch.dev/install.sh | sh`, with no security prompt. Or download it from the
   [releases page](https://github.com/alyn3d/yaaiorch/releases/latest) (Windows also from PowerShell:
   `irm https://yaaiorch.dev/install.ps1 | iex`). It brings its own Node.js. The downloaded installers are not
   code-signed, so a browser download needs one extra click on first launch ([how](#download)).
3. Open a repo that has tests, describe a goal, press **Run now**. A small goal costs about $0.30 on the `economy`
   tier; **Max $** caps it.

> **Built for developers.** It speeds up work you could do and review yourself: you decide what the checks test, read
> the diffs it commits, and own what ships. If you can't judge the code, it can't either.

> **Early (0.7).** It works end to end and is measured by an eval suite, but expect rough edges. Windows is the primary
> target; macOS and Linux are less tested. Contributions are very welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).

## The loop in short

- An **architect** agent plans the goal, read-only.
- **Implementer** agents build their tasks in parallel, each in its own files.
- Your repo's own **checks** run (tests, typecheck, build). A failing check fails the round, whatever any agent says.
- A **QA** agent reviews the result against the goal. Anything that failed goes back to the architect for the next round.

By default one agent tries the whole goal first, judged by your checks, and the full loop takes over only if that fails:
in the evals that was as good at about half the cost. YAAIORCH drives the Claude Code CLI (`claude -p`), so it uses your
existing login, agents and skills. It ships as a desktop app, a browser UI and a CLI.

```
goal ──► architect ──► foundation ──► build (parallel) ──► checks ──► QA
             ▲                                                        │
             └──────────── failures (next round) ◄────────────────────┘
```

## Why another one?

- **It trusts evidence, not reports.** A task that claims success without changing its files is
  re-run. Your repo's checks run in the orchestrator itself, and a non-zero exit fails the round no
  matter what QA says.
- **It is safe to leave running.** Every goal starts from a git checkpoint and is committed round by
  round. Rollback is one command (or button), and nothing is ever thrown away: discarded work is
  kept on a branch. There is a budget per goal, a timeout per agent, stuck detection that moves up a
  model tier or stops, and a queue that waits out Claude usage limits.
- **It is measured.** `evals/` grades real runs with hidden tests the agents never see, per power
  tier, including "false passes" (the orchestrator said done but the code is wrong). The results are
  published: [November 2026](docs/evals/), 164 single-repo runs, no false passes.
- **Least privilege.** The architect and QA run read-only; implementers can only edit, plus run the
  repo's check commands. With **Agent M** on, they can ask to run other commands, and each one waits
  for you to allow it (or, if you choose, Agent M lets low-risk test and build commands through itself;
  shells, installs and the network always wait for you).

## Requirements

- [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) installed and logged in (`claude --version`, `claude auth status`)
- Node.js 22.18+ (Node 20 works for the orchestrator itself; the eval runner needs 22.18+)
- git (strongly recommended: checkpoints, commits, rollback)
- Optional, for GitHub only: the [GitHub CLI](https://cli.github.com/) (`gh`), logged in with `gh auth login`, so orch can open pull requests itself, import GitHub issues and fix a PR's CI. Your git login is not enough for these: they call GitHub's API, and `gh` keeps its own login. Pushing a goal's branch needs only git, on any host (GitLab, Bitbucket, Codeberg and others get a link to open the pull request). `orch doctor --pr` checks what pull requests need.
- Optional, for local models: [Ollama](https://ollama.com) 0.14 or newer, and a GPU that can hold a coding model (see [Local models](#local-models-ollama))
- For the desktop app: Rust (MSVC toolchain on Windows) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

**Cost:** runs call Claude models. A small goal costs roughly $0.30 on the `economy` tier and
$0.60–0.90 on `balanced`/`heavy` (measured on the eval suite). Use `--max-cost` to cap a goal. The `hybrid` and
`local` tiers run some or all agents on your own computer instead, at no cost but more slowly.

## Download

<a href="https://apps.microsoft.com/detail/9PLGJTF4M7D4?mode=direct"><picture><source media="(prefers-color-scheme: dark)" srcset="https://get.microsoft.com/images/en-us%20light.svg"><img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Download YAAIORCH from the Microsoft Store" width="180"></picture></a>

**Windows: [YAAIORCH in the Microsoft Store](https://apps.microsoft.com/detail/9PLGJTF4M7D4).** The Store signs the
app, so there is no SmartScreen prompt (Smart App Control lets it run too), and the Store keeps it up to date. If
you had the setup version, the Store app picks up its settings: uninstall the setup version after installing from the
Store so there is one YAAIORCH in the Start menu.

Installers for Windows (`.exe` setup or `.msi`), macOS and Linux, and a standalone CLI bundle
(`yaaiorch-cli-<version>.mjs`, run with `node`), are on the
[releases page](https://github.com/alyn3d/yaaiorch/releases), with SHA-256 checksums.

**Install without the security warnings** (the app is not code-signed, see below). A download made from a terminal is
not marked as coming from the internet, so SmartScreen and Gatekeeper do not stop it. Each script takes the latest
release, checks it against `SHA256SUMS.txt` and installs it; read them first if you like
([install.ps1](docs/install.ps1), [install.sh](docs/install.sh)).

```powershell
# Windows (PowerShell): per-user install, no administrator rights
irm https://yaaiorch.dev/install.ps1 | iex
```

```bash
# macOS (to /Applications) and Linux x86_64 (AppImage to ~/.local/bin/yaaiorch)
curl -fsSL https://yaaiorch.dev/install.sh | sh
```

`YAAIORCH_VERSION=0.7.8` picks a version. On Windows 11 with Smart App Control on, unsigned apps are blocked whatever
the way in: use the Microsoft Store there.

- The apps are **not code-signed**, on purpose: signing costs money every year and this is a free project. Updates
  are still verified against the project's own updater key, and install without a prompt. If you install from a
  browser download instead, Windows SmartScreen shows "Windows protected your PC"
  (choose _More info_ → _Run anyway_). macOS blocks the first launch: open **System Settings → Privacy & Security**
  and choose _Open Anyway_ (before macOS 15, right-click → _Open_ also works), or run
  `xattr -dr com.apple.quarantine /Applications/YAAIORCH.app`.
- The desktop app **brings its own Node.js** to run the orchestrator, so you only need your logged-in **Claude
  Code** and git. (It uses `node` on PATH only when built without it; `YAAIORCH_NODE` points it at another one.)
  Your project's own checks (`npm test` and so on) still use whatever your project needs.

## Quick start (from source)

```bash
git clone https://github.com/alyn3d/yaaiorch.git
cd yaaiorch/orch-ui
npm install
npm run build:orch      # bundles ../orch.ts into one file: src-tauri/resources/orch.mjs
```

### CLI

Make `orch` point at the bundle:

```bash
alias orch="node /path/to/yaaiorch/orch-ui/src-tauri/resources/orch.mjs"
```

In PowerShell: `function orch { node C:\path\to\yaaiorch\orch-ui\src-tauri\resources\orch.mjs @args }`.
(While hacking on YAAIORCH itself, run the source instead: `node orch-ui/node_modules/tsx/dist/cli.mjs orch.ts`.)

Then, from the root of the repo you want to change (it must have a clean git working tree):

```bash
orch doctor
orch run "Add a /health endpoint that returns {ok: true}, with a test" --power economy --max-cost 2
```

Other commands:

| command                                          | what it does                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `orch run "<goal>"`                              | one goal, loops until QA passes or max rounds                                              |
| `orch add "<goal>"` / `orch loop`                | queue goals and process them (`--until-empty` to stop when drained)                        |
| `orch move ID up\|down`                          | reorder a pending goal among goals with the same priority                                  |
| `orch remove ID` / `orch restore ID`             | take a goal out of the queue (not a running one) / put a removed one back                  |
| `orch stop-after`                                | a running `loop` stops before its next goal (the current one finishes)                     |
| `orch status`                                    | show the queue                                                                             |
| `orch history --json` / `orch history ID --json` | list recorded goal attempts / read one attempt's events                                    |
| `orch doctor`                                    | check node, claude login, git, a clean tree, leftover checkpoints                          |
| `orch account [--login]`                         | who claude is logged in as (`CLAUDE_CONFIG_DIR` or `~/.claude`); open a login window       |
| `orch usage`                                     | a fresh 5-hour and weekly usage reading (free; older Claude Code: a Haiku call)            |
| `orch rollback`                                  | undo the last unfinished goal (work kept on `orchestrator/discarded-*`)                    |
| `orch prune`                                     | delete old `orchestrator/*` branches                                                       |
| `orch init-git`                                  | make the folder a Git repository with a first commit (the app's **Initialize Git**)        |
| `orch continue SESSION`                          | a terminal in the repo resuming an agent's session (the app's **Continue in Claude Code**) |
| `orch agents`                                    | list the agents and skills the architect can use                                           |
| `orch learn`                                     | study the repo once (read-only) and write the project brief that later goals reuse         |
| `orch local status\|check\|fit\|use`             | local models on Ollama: list, test tool calls, make a 32k copy, pick the repo's            |
| `orch tasks`                                     | check the task list against the code (done, partial, open) and propose next goals          |
| `orch plugins [--details]`                       | list your Claude Code plugins (with `--details`: context tokens each adds per call)        |

Options: `--power economy|balanced|heavy|max|hybrid|local` (heavy; `hybrid` and `local` run agents on a model on your computer, see [Local models](#local-models-ollama)), `--model architect=opus,impl=haiku,be=sonnet` (override models per role or per agent), `--on-limit wait|stop` (what to do at the Claude usage limit; default wait for the reset and continue), `--keep-awake` (keep the computer from sleeping while it works), `--usage-cap 5h=80,week=90` (pause before reaching the limit: at that percentage of the 5-hour or weekly window), `--plugins off` / `--disable-plugins ID,ID` / `--no-hooks` (run agents without your Claude Code plugins or hooks), `--no-brief` (do not keep a project brief), `--no-resume` (fix rounds start every implementer cold), `--approve-plan` (wait for you to build, edit or send back each plan), `--intake github:LABEL,backlog:FILE` (a loop pulls goals from GitHub issues or a backlog file), `--refill N` (a loop queues the task list's next N goals whenever it runs dry; needs `--max-cost-total`), `--branch` (each goal on its own `orch/<id>-<slug>` branch; yours never changes), `--worktrees` (isolate parallel build tasks in Git worktrees), `--pr` (push a passed goal's branch and open a pull request with `gh`), `--strict-files` (a file changed outside the plan fails the round), `--max-cost-total USD` (budget for a whole `loop` run), `--no-notes` (do not keep lessons between goals), `--critic` (review each plan before building), `--diff-critic` (also review each round's change against the goal), `--review` / `--reviewers A,B` (review each change for bugs and security, optionally with your own agents), `--no-fast` (start with the full loop; by default one agent tries the goal first and the full loop runs only if that fails, see the [evals](docs/evals/2026-11-18.md)), `--max-rounds N` (5), `--max-cost USD`,
`--agent-timeout MIN` (30), `--dry-run` (plan only). Run `orch` without arguments for the full usage.

### Browser UI

```bash
cd orch-ui
npm run build
ORCH_REPO=/path/to/your/repo npm start      # http://localhost:4317
```

On Windows `cmd`: `set "ORCH_REPO=C:\path\to\repo" && npm start`. Open more repos with **Open repo** in the
sidebar (or `ORCH_REPOS`, separated by `;` on Windows and `:` elsewhere); they are remembered.

On a repo's page, type a goal and **Run now** (or **Ctrl+Enter**; while the repo is busy it adds the goal to the
queue). The goal you are typing is kept per repo across reloads, and clicking the path copies it. While a repo runs or
waits, a status bar under its header shows the round and its step (or what waits for you), for how long and at what
cost, with **Stop** (and **Stop after this goal** for a queue). **Live output** starts folded and opens itself when a
run ends with an error. **Learn repo** and **Share to CLAUDE.md** are in the ⋯ menu.
Expand **Agent report** on a task card to see its truncated response, or **Round diff** to inspect that round's
Git changes. Round diffs are also available in the last-run summary; sensitive or unisolatable diffs are hidden.
Each round's timeline shows observed planning, task, check, browser and QA states; failures and known escalation
are highlighted above it. Task cards show recent tool-request categories as agents work, when provided by Claude
Code. These are requests, not proof a tool completed: no tool inputs, commands or file contents are shown.
At most 50 activity events per task are recorded (the last signals the limit); cards retain the latest eight.
The task timeline shows each started task's elapsed time and overlap, including in recorded runs. Unstarted tasks
are omitted, and tasks without a recorded end are marked instead of assuming when they finished. For interrupted
tasks, the observed duration ends when the UI detected the stop or at the last event in an unfinished recording.

### Several repos at once

Both the browser UI and the desktop app work on several repos in parallel: each repo has an entry in the
sidebar (a coloured avatar with a status dot: running, waiting, failed, done) and a page of its own, with its own
goal, queue, settings and log. **Parallel runs** (in **Settings**, the button in the sidebar's footer) limits how many repos
run at the same time (default 2); further starts wait for a free slot. With two or more repos open, **Overview** in
the sidebar lists them all: what each is doing
(planning, building, verifying), its goal, round, tasks, cost and queue, with Open and Stop. One run per repo at a time. Repos on the same Claude account draw on the same usage limit, so
more parallel runs reach it sooner; a limit on one account does not hold repos on another.

Drag a repo in the sidebar to reorder the list (or Alt+↑/↓); the order is remembered. **Mission control** (under
Overview in the sidebar) shows every repo and group at once, full screen and readable from across the room: a tile per
repo, running ones first, with progress, what it does now, time and cost, and a tile that waits for you glows amber.
Click a tile to open that repo, Esc to leave.

The Overview also has a **Work board**: active build tasks, requests needing your input, verification/PRs in review,
and completed goals from each repo's queue. PR cards stay in review and show their CI status; a passing CI run does
not mean the PR is approved or merged. Select a card to open its repo.

- **Usage limit, per account.** When a repo hits the Claude usage limit, a banner shows the reset time and
  new runs on the same Claude account wait until then (running ones wait on their own). **Try now** starts them early.
- **Daily $** (**Settings → Limits**, or **Limits** in the sidebar's footer) sets a spending cap per day for all repos on the default account together (each profile has its own, on the same page). Each run's max cost is capped to what
  is left; when it is used up, new runs wait for the next day and a queue stops before its next goal.
  Today's spend is shown next to it and kept across restarts. Runs that start at the same time can
  overshoot the cap by up to one run's cost.
- **Usage %.** The sidebar's footer shows how much of your Claude subscription's **5-hour** and **weekly** limits
  is used, as bars (read from each agent call and remembered across restarts; the refresh button beside them, or
  `orch usage`, gets a fresh reading from Claude Code's own `/usage`, free; on an older Claude Code, one tiny Haiku call). Under **Settings → Limits** you can set **Pause at 5h usage**
  and **Pause at week usage**:
  at that point new runs wait and running goals pause before their next agent call until the window
  resets (or stop, with the usage-limit setting on **Stop**). This keeps headroom for your own Claude use.
  It needs a Claude subscription login (API keys report no usage), and a call already running can go a
  little past the cap. Daily $ and the % caps can be used together.

### Claude accounts (work and personal)

Each repo can use its own Claude login, for example your work account in work repos and your own everywhere
else. **Accounts** in the sidebar lists the default account (your usual `~/.claude`) and the profiles you add.
A profile is a Claude Code folder of its own (`~/.yaaiorch/profiles/<id>/claude`, or a folder you pick): its own
login, settings, plugins, MCP servers and agents. **Log in** opens a terminal window on this PC running
`claude auth login` for that folder; the page shows who each account is logged in as once you finish there.
Pick a repo's account in its header (**Claude**); its runs, checks and Agent M's command approvals then use that
login. Usage limits, usage caps and daily budgets apply per account, so a limit on the work account does not hold
your own repos; give a profile its own **Daily $** on the Accounts page or in **Settings → Limits**. Agent M's chat has an account picker too.
A group's two repos must use the same account. On the command line the same is `CLAUDE_CONFIG_DIR=<folder> orch …`,
and `orch account [--login]` shows (or logs in) the account in use.

**Settings → New repos** sets the run settings a repo starts with (power, rounds, max cost, reviews, Agent M,
branches and pull requests, models) until it changes its own on its page.

**Settings → MCP servers** lists an account's MCP servers (its own, a repo's, plugins' and its claude.ai
connectors) with their status, adds and removes them, and signs in to one that needs it. **Search** finds servers in
the official MCP registry and fills in the form for you to check (anyone can publish there). **Settings → Plugins**
searches the account's plugin marketplaces and installs, switches and removes plugins. Both act on the account you
pick, since each account has its own. On the command line: `orch mcp list|add|remove|login|search` and
`orch plugins search|install|uninstall|enable|disable`.

### Local models (Ollama)

Agents can run on a model on your own computer through [Ollama](https://ollama.com) (0.14 or newer). They are
still Claude Code sessions with the same tools, permissions and checks; only the model behind them changes, so
they use no Claude tokens and cost nothing. Your Claude login is never sent to Ollama.

```bash
ollama pull qwen3-coder:30b
orch local fit qwen3-coder:30b     # a copy with 32k of context that loads on your GPU: qwen3-coder:30b-32k
orch local check qwen3-coder:30b-32k   # one test call: does it really call tools?
orch local use qwen3-coder:30b-32k     # this repo's local model (config "local": {"model": ...})
orch run "<goal>" --power hybrid
```

In the app, the **Local:** button at the top of a repo page, next to **Claude:**, shows whether Ollama is running and
which model the repo uses (a green dot: ready); it opens the model list with the same steps (check tools, make a 32k
copy, use it for this repo).

- **`--power hybrid`**: the implementers (and the direct attempt) run locally; the architect and QA stay on Claude
  (Sonnet). A round that fails on the local model moves up to `economy` at once, so a weak local attempt costs
  time, not a wrong result. **`--power local`**: every role local, nothing sent to Anthropic.
- Per role: `--model impl=local` or `--model be=ollama/<model>`.
- The model must call tools for real: some (qwen2.5-coder, for one) write the call as text and change nothing.
  Ollama loads models with 4096 tokens of context, and Claude Code needs about 12,000 for its own instructions, so
  use the copy `orch local fit` makes.
- Local calls run one at a time (`local.maxParallel`), get three times `--agent-timeout` (`local.timeoutScale`) and
  never resume a Claude session (or the other way round). `local.escalate: false` keeps a failing run local.
  Ollama on another computer: `local.baseUrl` plus `local.allowRemote: true` (your code goes there).
- On a laptop with an 8 GB GPU, `qwen3-coder:30b` fixed a one-line bug correctly in about 3.5 minutes; smaller
  dense models were slower and wrong. `orch doctor` shows how much of the model fits in GPU memory.

### Repo groups (backend and frontend)

A group runs one goal across a backend repo and a frontend repo. Version 1 is exactly one backend and one frontend.
In the app, **+ New group** creates one (the two folders, the backend's URL and start command, the frontend's env);
its page starts a goal, shows the contract, each repo's goal and the step, answers **Approve plan**, stops (both repos
are parked) and rolls back. While a group runs, its repos show "in group" on their own pages, with their part of the
work, and refuse their own runs. On the command line:

```
orch group add shop --repo /work/shop-api:backend --repo /work/shop-web:frontend \
  --serve-command "npm run dev" --serve-url http://localhost:3000 --env VITE_API_URL={backend}
orch group run shop "users can upload an avatar" [--max-cost 8] [--power heavy] [--approve-plan] [--branch | --pr]
```

`orch group list [--json]`, `orch group remove NAME`, `orch group stop NAME` and `orch group rollback NAME` do what
they say. `--repo` paths may be relative to the current directory; they are saved absolute. A repo path may not be a
network (UNC) path or contain `[ ] * ? { } !`: the other repo's read-only rules could not cover it. A group is a small
file, `~/.yaaiorch/groups/<name>.json`:

```json
{
  "name": "shop",
  "repos": [
    { "path": "/work/shop-api", "role": "backend", "serve": { "command": "npm run dev", "url": "http://localhost:3000" } },
    { "path": "/work/shop-web", "role": "frontend", "env": { "VITE_API_URL": "{backend}" } }
  ],
  "integrationRounds": 2
}
```

- `serve` (backend) says how to start the backend for the integration step: `command`, a local `url`, optional
  `baseUrl` (what the frontend should call, default the origin of `url`) and `timeout`. Without it the backend repo's
  own `.orchestrator/config.json` `serve` is used; with neither, integration is skipped with a warning. A backend config with `serve: "auto"` is rejected: give the group an explicit serve. URLs must be local.
- `env` (frontend): environment variables for everything the frontend's runs start. `{backend}` becomes the
  backend's base URL. Names are plain `NAME` identifiers; values are not secrets.
- `contract` (optional): text of a standing API contract the coordinator keeps and extends.

What a run does:

1. A coordinator agent reads both repos and writes an API contract and one goal per repo
   (`.orchestrator/contract.md` in both repos; with `--approve-plan`, answer with `orch approve --group NAME`).
2. Both repos build in parallel, each as its own `orch run` with the contract, the other repo readable (never writable)
   and `--strict-files`. The repo's own `branch`, `pr`, `approvePlan`, `worktrees` and `ask` settings are ignored in a group.
   After every step both repos must be clean: an uncommitted change (say, a script that wrote into the other repo)
   fails the group and names the files.
3. The backend is started in its repo with `serve.command`, and the frontend is checked against it: its agents call the
   running backend through a probe tool (that backend only), every case the frontend relies on must be checked live,
   and the browser check runs too when the frontend has a `serve`. If
   something already answers at the URL, the group stops there (stop it, so the group can start the backend it just
   built). Without a `command` you run the backend yourself: the group uses the one answering, with a warning, and a
   backend fix fails the group (restart your backend and rerun). On a failure the coordinator says which side is at
   fault, only that side gets a fix goal (the group's backend is stopped while it is fixed and started again after),
   and integration runs again. `integrationRounds: N` (default 2) means up to N integration runs and N-1 fix rounds.
4. Pass: each repo keeps its commits on its current branch. Failure: each repo's work is parked on
   `orchestrator/failed-group-*` and the repo is reset to where it started; stop parks as `interrupted-group-*`.

With `--branch` (**Lands as: branches** in the app) the work goes on `orch/group-<name>-<goal>` in each repo instead,
and both repos end back on the branch they started on, which never moves (a repo the goal did not change keeps no
branch). `--pr` (**pull requests**) also pushes both branches to `origin` and opens a pull request per repo, the
backend's first: each one's description has that repo's goal, the group goal, the contract and the other repo's pull
request, so the two are reviewed and merged together. `--pr` needs an `origin` in both repos and checks that before
anything is built. As for `orch run --pr`, `gh` opens the pull requests on GitHub; on other hosts (or without `gh`)
the branches are pushed and the run prints the page to open each pull request. CI on those pull requests is not
watched yet.

`--max-cost` is split over the steps (60% for the build, the rest for integration and fixes). On a usage limit the group
waits for the reset and carries on: each repo's run sets its work aside, waits and resumes it, and the coordinator is
asked again (`--on-limit stop`, or **On limit: stop** in the app, parks both repos as interrupted and exits with code 3). To stop a group run, use
`orch group stop NAME` (it parks both repos); on Windows Ctrl+C may not reach every child process.
`orch group rollback NAME` undoes the last passed group goal in both repos (everything after the start commit goes to
`orchestrator/discarded-group-*`, including commits you made since; it says so), and checks both repos before it resets
either. After a failed run it resets only a repo whose work could not be parked (the run says so and keeps that repo's
group checkpoint), and after a run that never finished (killed hard) each repo whose group checkpoint is still there.
It refuses a failed run that parked both repos, an already rolled back one, and a passed `--branch` / `--pr` run (the
branches it started from never moved: close the pull requests and delete the group branches to undo it).

### Desktop app

```bash
cd orch-ui
npm run tauri dev       # development window
npm run tauri build     # installers in src-tauri/target/release/bundle
```

Pick the target repo with **Open repo**. `npm run tauri dev` and `npm run tauri build` first download the Node.js the
app bundles (`npm run fetch:node`: the official build for your platform, checked against its SHA-256, into
`src-tauri/binaries/`, which is not committed).

## How it works

- **Agents.** Built-in `architect`, `fe`, `be` and `qa` live in [`orch-agents.ts`](orch-agents.ts).
  Agents in `~/.claude/agents` and your repo's `.claude/agents` are discovered too and override
  built-ins with the same name, so you can bring your own specialists. To use a differently named
  agent in a built-in role, set `"swap": { "be": "backend-builder", "qa": "my-qa" }` in
  `.orchestrator/config.json`, run `orch agents --swap be=backend-builder`, or choose **Use instead**
  on the **Agents** page. Undo it with `orch agents --unswap be` or **Use built-in**. Plans and events
  still use the role name (`be`), while the Claude call uses `backend-builder`; role permissions and
  model selection stay unchanged.
- **Skills and agents per repo.** Every discovered skill and custom agent is on by default. Turn one off in a
  repo with the switches on the **Agents** page, or `orch agents --disable-skill NAME` / `--disable-agent NAME`
  (`--enable-…` undoes it; saved as `skills.disable` / `agents.disable` in `.orchestrator/config.json`). A skill
  turned off is never offered to the architect and is hidden from every agent (Claude Code's `skillOverrides`,
  plus a `Skill(NAME)` deny rule); an agent turned off never gets a task. Built-in agents and an agent swapped into
  a role stay on. Plugin skills follow their plugin.
- **Plans** are JSON: tasks with a phase (`foundation`, `build`, `verify`) and the files each task owns.
  No file is owned twice, which is what makes parallel builds in one working tree safe.
- **Models.** Each power tier maps the roles (architect, implementers, heavy tasks, QA, fast-path agent)
  to models. Override any role, or a single agent, with `--model` or in `.orchestrator/config.json`;
  aliases (`haiku`, `sonnet`, `opus`), full model IDs, or a local model (`local` for the repo's, `ollama/<model>`).
  In the UI: the **Models** section.

  ```json
  { "models": { "architect": "opus", "impl": "haiku", "agents": { "be": "sonnet" } }, "onLimit": "wait", "usageCap": { "5h": 80, "week": 90 } }
  ```

- **Learning the repo once.** A short project brief (`.orchestrator/brief.md`: stack, layout, conventions,
  commands) is written on the first run, or up front with **Learn repo** (in a repo's ⋯ menu) / `orch learn`, and every later
  round and goal, and every agent in it, reuses it instead of exploring the repo again. When many files
  have changed since it was written, the next goal's architect checks and corrects it. Fix rounds also see
  what the previous round planned, how each task ended and what changed, and a stuck round with one
  failing task moves only that task's agent up a tier. Lessons from earlier goals (QA's notes, what failed)
  go into `.orchestrator/notes.md`, which the architect reads before planning.
- **Plan critic** (optional, **Plan critic** in the run settings or `--critic`): a read-only agent reviews
  each plan before anything is built; a rejected plan goes back to the architect once. One extra call per
  round.
- **Diff reviews** (optional): **Diff critic** (`--diff-critic`) has the critic check each round's change
  against the goal, and **Review lens** (`--review`) has a reviewer check it for bugs and security
  problems, the built-in one or your own agents (`--reviewers security-reviewer,backend-reviewer`). They run
  next to QA, as independent opinions, and a rejection fails the round; when a check already failed they are
  skipped. One extra call each per round.
- **Big briefs** (the **Big brief** tab of a repo's goal box, or `orch split "<brief>"` / `--brief-file BRIEF.md`): one read-only
  architect call reads the repo and splits the brief into goals in build order. In the UI you edit the list
  (reorder, change, remove, add), then **Queue** it or **Queue and start** the loop; on the command line it is
  queued at once (`--propose` only shows it, `--start` runs the loop). The whole brief is kept in
  `.orchestrator/spec.md`, and every goal's architect reads it, so each goal fits the rest. When the queue runs
  dry, a coverage check compares the brief with the code and queues what is still missing (at most twice per
  brief; `--no-coverage` or `"coverage": false` to skip it).
- **Protected paths and a secret scan.** Paths in the config's `protect` list (default `.github/workflows/`, so
  agents cannot change your CI; `--protect` to set them, `[]` for none) are off limits: a plan that lists one goes
  back to the architect, and a change there anyway is reverted and fails the round. Before every commit the
  changes are checked for known key and token formats (AWS, GitHub, Anthropic, OpenAI, Slack, Google, Stripe),
  private keys and `.env` files; a finding blocks the commit (so it is never pushed) and fails the round, without
  printing the value. `--no-secret-scan` or `"secretScan": false` turns it off. A new or changed file over 5 MB
  (a binary, a dump, build output) is not committed either and fails the round; `"maxFileSize"` (MB, `0` for no
  limit) or `--max-file-size` sets the limit.
- **Goals from your backlog** (`orch intake --github LABEL`, `--backlog BACKLOG.md`; **Issues label** and
  **Import issues** in the queue section): open GitHub issues with a label (read with `gh`) and the unchecked
  `- [ ]` items of a backlog file become goals, each once; a goal that passes ticks its one-line item off. `orch loop --intake
github:LABEL` (and **Loop (watch)** with a label) keeps pulling new issues in, and with `--pr` each pull request
  says `Closes #N`. orch comments on the issue when its goal starts, is done (with the pull request), fails (with
  what was still wrong) or is blocked (`--no-issue-comments` to stay quiet), and labels `p1`-`p9` or
  `priority: high|low` decide which runnable goal goes first. **Anyone who can set that label can direct the agents**: on GitHub that takes triage access,
  so pick a label only people you trust can set.
- **Goals from your task list** (**Check tasks** under Big brief or in the repo's ⋯ menu; `orch tasks`): one
  read-only call finds the repo's TODO, roadmap or backlog, shows each item as done, partial or open against the code,
  and proposes the next goals for you to edit and queue. Typing "what's next?" as a goal does the same. A goal that
  passes ticks its `- [ ]` item off in the same commit history. **Refill** in the queue section (`loop --refill N`)
  goes further: whenever the queue runs dry, Process queue and Loop check the task list and queue its next N goals
  without asking, until nothing is open, the budget is spent, or every goal of the last two refills failed. It needs
  **Budget $** or a daily budget. With milestone headings in the list, a loop stays in the current milestone and stops
  when it is done, so you decide when the next starts. Items that need your decision ("pick a payment provider") come
  back as questions and are never built on a guess.
- **Budget and progress for a whole queue.** **Budget $** in the queue section caps everything the queue runs
  together (Process queue, Loop, Queue and start; `--max-cost-total`), next to each goal's own **Max $**; the New
  project dialog has a **Total $** for the same. Above the queue, the latest brief's progress: a bar, "7 of 23
  goals done", failed and blocked counts, what it cost, a rough time left and the goal running now; the
  overview shows "7/23" per repo. Power, rounds, **Max $**, **Budget $** and advanced run settings are remembered
  separately for each repo in the desktop app or browser's local storage.
- **Run history.** Expand **Run history** on a repo page to list and replay goal attempts, including retries, plan-only
  runs and CI fixes. An unfinished recording may be running or interrupted. History is kept in
  `.orchestrator/runs/` in that repo (the newest 200 attempts are kept), including when using the CLI without event streaming. Recognized secrets are
  redacted, but goals, plans, reports and diffs can still contain sensitive information: protect this folder and
  delete recordings manually when no longer needed. History is never committed by the orchestrator.
- **Goals that build on each other.** The split says which earlier goals each one needs (shown as "after 1, 3";
  unsaid means all earlier ones). A failed goal is tried again one power tier higher (`--retries N`, default 1;
  not after the budget ran out); if it still fails, the goals that need it are marked **blocked** and skipped
  while independent ones go on, with a notification. **Retry** on a failed or blocked goal (`orch retry ID`)
  puts it back with what it blocked. With **Branch per goal**, a brief's goals share one branch,
  `orch/brief-<id>`, so each builds on the ones before; a failed goal's work is parked on
  `orchestrator/failed-*` instead of staying under the next goals, and with **Open pull request** the brief gets
  one pull request that grows with each goal.
- **Isolate parallel build tasks** (optional, **Isolate build tasks** in run settings or `--worktrees`; config
  `"worktrees": true`). Each build task runs in its own Git worktree, based on the same round snapshot, and its
  changes are applied back after it finishes. If changes cannot be applied cleanly, the worktree is kept and its
  path is reported so the work is recoverable. This requires a Git repo; session resume between rounds is disabled
  for these tasks. Existing top-level ignored dependency folders (`node_modules`, `.venv`, `venv`, `.tox`) are
  shared with the task worktrees so agents can run checks without installing dependencies. Use `--no-worktrees` to
  override a config setting.
- **Visual check screenshots.** Browser captures appear as previews in each round and in replayed run history.
  In run history, **Run again** starts a fresh attempt with the repo's current settings.
- **New projects** (**New project** in the sidebar, or `orch new DIR "<spec>"` / `--spec-file SPEC.md`;
  `--start` runs the loop right away). In the UI you pick the parent folder and a name (it shows the folder it will
  create), paste the spec, optionally a budget, a setup command and a remote (under **More options**), and switch on
  **Start building** if you want; the project opens as a new repo. **Remote** (`--remote URL`) is an empty repo you created on GitHub, GitLab, Bitbucket, Codeberg or
  any git server: it becomes `origin` and gets the first commit, so pull requests have somewhere to go.
  Otherwise: creates the folder with git, `SPEC.md` and a
  `.gitignore`, uses the spec as the first project brief, and has the architect split it into queued goals (the
  scaffold first, then one goal per feature) with suggested checks in `.orchestrator/config.json`. Nothing is
  built until you run `orch loop --until-empty` there, so you can review the queue and the checks first. Checks
  are read again every round, so a `package.json` written in round 1 is already checked in round 1.
- **Installing dependencies** (`"setup": "npm install"` in `.orchestrator/config.json`, or `orch new --setup`):
  agents never install packages; they add them to the manifest, and orch runs your setup command before the
  checks whenever a manifest or lock file changed. Folders it creates that git does not ignore (`node_modules/`,
  `.venv/`) are kept out of git. The command runs packages' install scripts with your rights, so use it only for
  projects you would install yourself (`npm install --ignore-scripts` is safer).
- **Notifications** (**Notify** under the settings button in the sidebar's footer, off until you turn it on): a desktop notification when a goal
  passes or fails, an agent or plan needs your input, or a run waits for the usage limit or your usage cap, only
  while the window is not in front. The desktop app uses the system's notifications; the browser asks for
  permission when you turn it on.
- **Plan approval** (optional, **Approve plans** in the run settings, `--approve-plan`): after planning, the
  run waits for you. The run panel shows the plan with **Build it**, **Edit plan** (as JSON, checked before it
  is used) and **Send back** with a reason, which the architect plans again with. In a terminal: `orch approve`,
  `orch approve --reject "why"`, or edit `.orchestrator/plan-pending.json` and `orch approve --plan-stdin <` it.
- **Agent questions** (optional, **Agent questions** in run settings, `--ask`, or `"ask": true` in config):
  when an agent needs a consequential decision it can pause and show suggested answers or accept your own text.
  Parallel agents can ask independently; the run waits until each is answered or stopped. In a terminal, send the
  answer on stdin to `orch answer <question-id>`; `--no-ask` overrides the config. This uses a completed Claude turn and a forked session to continue,
  rather than an interactive Claude tool; an agent must choose to ask. Answers are not included in question events,
  but are briefly stored in `.orchestrator/questions/` and are sent to the agent, which may repeat them in its output.
  Historical questions are read-only.
- **Agent M: commands you approve** (optional, **Commands via Agent M** in run settings, `--commands`, or
  `"commands": "ask"` in config): implementers may run shell commands (install a dependency, run a generator or a
  migration), but each one waits for you. The **Agent M** page in the sidebar shows every waiting command across your
  repos, with the agent, its reason and the exact command: **Allow**, **Always allow** (this exact command is added
  to `allow` in `.orchestrator/config.json`, so later runs do not ask), **Always allow npm install …** (every command
  starting with the same two words, whatever follows: offered only for a single plain command, never for a shell, an
  interpreter, `rm`, `curl`, `git` and the like; it asks you to confirm, since any package an agent picks then
  installs, with its scripts) or **Deny**. A command nobody answers is denied
  after `--command-timeout` minutes (default 10). The architect, QA and reviewers stay read-only and never ask. In a
  terminal: `orch decide <id> allow|deny|always`. Commands run on your machine without a sandbox: read each one.
  **Always-allowed commands** in a repo's run settings lists what was always allowed there, each with **Remove**
  (`orch allow`, `orch allow --remove RULE`).
  Under each waiting command Agent M says in one sentence what it does and rates its risk (low, medium, high): a
  Haiku call with no tools, about a cent or less per command, counted in the goal's cost (`--no-command-review` or
  `"commandReview": false` turns it off; never on the `local` tier).
- **Agent M allows safe commands** (optional, under **Commands via Agent M**, `--auto-commands`, or
  `"commands": "auto"`): a command Agent M rates low risk runs without asking you, shown on its card as **allowed by
  Agent M**. Only a single command of the project's own tools that stays in the repo can be allowed this way (`npm
test`, `npm run build`, `tsc`, `cargo test`); a shell or interpreter, an install or package runner (`npm install`,
  `npx`), the network, `rm`, `git`, a container or cloud tool, chained commands, redirects, and paths outside the
  repo always wait for you, whatever the rating. With it on, you are notified only for commands left to you.
- **Ask Agent M**: the same page has a chat for questions about your setup and open repos (which MCP servers are
  connected, why a run failed, what is left in the queues). Haiku answers from a status of your machine and repos and may
  read the repos' files, but never changes anything or runs commands. Opening the page gathers that status in the
  background (it is cached for 10 minutes), so answers take seconds. Its cost counts toward the daily budget.
- **A branch and a pull request per goal** (optional, **Branch per goal** / **Open pull request** in the run
  settings, `--branch` / `--pr`): each goal runs on its own `orch/<id>-<slug>` branch and orch switches back
  afterwards, so your branch is never changed. With `--pr`, a passed goal's branch is pushed to `origin` with git,
  on any host. On GitHub the pull request is opened with the GitHub CLI (`gh`, logged in); you review PRs, not
  runs. On GitLab, Bitbucket, Codeberg (Gitea, Forgejo) and other hosts, or without `gh`, the run gives you the
  host's link to open it in one click. A missing remote is reported, and the branch stays for you. On GitHub, orch
  then waits for the pull request's CI checks; when one
  fails, it reads the failing job's log and runs a fix goal on the PR branch (up to `--ci-fixes N`, default 2;
  your workflows stay protected, so it fixes the code, not the checks), pushes, and waits again.
  `--no-ci-watch` skips the wait.
- **Tidy notes and share them.** When `notes.md` grows past 5,000 characters, one cheap call merges and prunes
  it. `orch share` (**Share to CLAUDE.md** in a repo's ⋯ menu) turns the brief and lasting lessons into a section of the repo's
  `CLAUDE.md`, committed on an `orchestrator/claude-md-*` branch for you to review and merge, so teammates and
  their own Claude sessions get it too; your working tree is not touched.
- **Plugins.** Agents are ordinary `claude -p` calls, so by default they load your Claude Code plugins
  and hooks, and every plugin adds context (cost) to every agent call; some, like prompt-style or
  "always use skills" plugins, also change how agents behave. In the UI, **Plugins** (in each repo's run
  settings) lists them with the tokens each adds, with a switch per plugin, one for all, and one for
  hooks. CLI: `--plugins off`, `--disable-plugins caveman@caveman`, `--no-hooks`, or
  `"plugins": {"off": true, "disable": [...], "hooks": false}` in config. Your Claude Code setup itself is
  not changed: orch passes the choice in the agents' own `--settings` file.
- **Usage limit.** By default a goal that hits the Claude usage limit is set aside, YAAIORCH waits until
  the reset and continues (for `run` and the queue). Choose **Stop** (`--on-limit stop`) to end instead;
  the goal stays pending for later.
- **Keep computer awake.** So that a run waiting for the reset is still going when it comes, the app keeps the
  computer from sleeping on its own while a goal, queue, new project or group goal runs (**Keep computer awake**
  under the settings button in the sidebar's footer, on by default, shown as a coffee cup while it holds; it applies
  to runs started after you change it). The screen may still turn off,
  and closing a laptop's lid or choosing Sleep still sleeps it. CLI: `--keep-awake` on `run`, `loop`,
  `new --start` and `group run`, or `"keepAwake": true` in config (`--no-keep-awake` turns it off). Windows,
  macOS (`caffeinate`) and Linux with systemd (`systemd-inhibit`); no admin rights needed.
- **Remote access from your phone** (**Settings → Remote access**, or **Remote** in the sidebar; off by default). Turning it on starts a
  Cloudflare quick tunnel (no account; the app downloads Cloudflare's `cloudflared` the first time, about 50 MB,
  and checks its checksum) and shows its `https://….trycloudflare.com` address. **Show pairing QR code**, scan it
  with the phone, name the device and tap Pair, then **Allow** it on the PC. A new device can only watch (runs,
  logs, queue, history, costs); switch on **Control** for it to start and stop runs, approve plans, answer agents
  and allow commands. Opening folders, limits, always-allow rules and remote access itself stay on the PC.
  **Remove** cuts a device off at once. Good to know: traffic passes through Cloudflare; remote access starts off
  every time the app starts, and each start gets a new address, so phones pair again then (a phone that had
  control is offered it back on the Allow card, and a phone that loses the PC says so); while it is on, anyone
  with the address reaches the pairing page, which needs a fresh one-time code from your PC.
- **Checks** come from `.orchestrator/config.json` in your repo, or from the `typecheck`, `lint`,
  `test` and `build` scripts in `package.json`:

  ```json
  { "checks": { "test": "python -m unittest discover -s tests -t ." }, "allow": ["Bash(make lint:*)"] }
  ```

- **Gate checks** (optional): slow suites you want judged but not run by the agents, like end-to-end or
  performance tests that would otherwise only run in CI. YAAIORCH runs them after the ordinary checks pass, and a
  failure fails the round like any check; agents are told their names, never their commands, and get no permission
  to run them (their commands are denied). Give each a command that no ordinary check or `allow` rule covers
  (`orch doctor` warns if one does). This is not a sandbox: a check that forwards arguments (`npm test -- <path>`,
  `pytest <path>`) can still run a suite whose path an agent knows, and a suite inside the repo can be read and
  edited by the agents. Keep it out of their reach with `"protect"` (list the default `.github/workflows/` too):

  ```json
  {
    "checks": { "test": "npm test" },
    "gateChecks": { "e2e": "node e2e/run.mjs" },
    "protect": [".github/workflows/", "e2e/"]
  }
  ```

- **Browser checks** (optional; a web app with a dev server). In **Run settings → Browser checks**, YAAIORCH
  detects common web apps in the repo root or an immediate child folder. Choose an app and approve its displayed
  command and lifecycle scripts; the actual localhost URL is discovered when the server starts. If the scripts
  change, review and enable them again. **Log in to app** starts the server and opens the repo's browser profile.
  Detection is read-only and does not run scripts until you enable checks. For other setups, configure it manually:

  ```json
  { "serve": { "url": "http://localhost:5173", "command": "npm run dev", "timeout": 120 } }
  ```

  The architect can then name pages for QA (`"visual"` on the verify task: path, the changed element's selector,
  clicks to reach a tab or dialog, widths, light and dark theme). After the checks, YAAIORCH starts the dev server,
  opens those pages headless in the Chrome, Edge, Chromium or Brave you have installed, and gives QA screenshots
  plus what the browser measured (page errors, console errors, failed requests, horizontal overflow, layout shift).
  A page that does not render fails the round. Screenshots stay in `.orchestrator/visual/`. Only localhost is
  opened. For an app behind a login, run `orch browser login` once and log in in the window that opens; the checks
  reuse that session (a browser profile of its own per repo, under `~/.yaaiorch/browser-profiles/`). No browser
  installed? `orch browser install` downloads Chrome for Testing into `~/.yaaiorch/browser/`. `--no-visual` or
  `"visual": false` turns the checks off.

- **Git.** A run refuses a dirty tree, creates `orchestrator/checkpoint-<ts>`, and commits each round
  on your current branch. The checkpoint is deleted when the goal passes and all its work is committed; if a commit fails (a
  rejecting hook, say), the checkpoint is kept and the run tells you. `orch rollback` resets to
  it. State lives in `.orchestrator/` in your repo and is never committed.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Safety notes

YAAIORCH runs AI agents that **edit files and run commands in your repo**. Implementers run with
Claude Code's `acceptEdits` permission mode plus an allow-list for your check commands; the architect
and QA run in `default` mode with edit tools denied. With **Commands via Agent M** (`--commands`), implementers can
also run any shell command you allow, on your machine and without a sandbox: read each one before you allow it. With
**Agent M allows safe commands** (`--auto-commands`), a model's low-risk rating lets a narrow set of commands run
without you (see above); a test or build script the agent itself changed still runs then, as it does in orch's own checks. Run it on a repo you have committed or pushed,
review the commits before you push them, and set `--max-cost`. Do not point it at a repo that holds
secrets you would not show to the model.

## Evals

```bash
node evals/run.ts --reference                          # checks the suite itself, no agents, free
node evals/run.ts --cases node-chunk-bug --power economy   # real run, costs money
```

28 cases over small fixture repos (Node, Python, Go, static web; features, bugfixes, refactors, long and multi-goal
tasks), graded by hidden tests the agents never see. See [evals/README.md](evals/README.md).

Latest results ([27 November 2026](docs/evals/2026-11-27.md)): 51 runs on browser checks, the review options, greenfield
and repo groups, every one passed the hidden tests and none was a false pass; 164 single-repo runs in November, all
passed ([all results](docs/evals/)). One direct attempt did as well as the full loop at about half the cost and time
([18 November](docs/evals/2026-11-18.md)), so it is the default.

## Roadmap

See [ROADMAP.md](ROADMAP.md) for where this is going and [TODO.md](TODO.md) for the task list.
Good first issues are marked there.

## Contributing

Contributions are welcome: bug reports, eval cases, agents, docs and code. Read
[CONTRIBUTING.md](CONTRIBUTING.md) to get set up, and please follow the
[Code of Conduct](CODE_OF_CONDUCT.md). Security issues: see [SECURITY.md](SECURITY.md).

## License

Copyright (C) 2026 alyn3d and contributors.

YAAIORCH is free software: you can redistribute it and/or modify it under the terms of the
[GNU General Public License version 3](LICENSE) (GPL-3.0-only), as published by the Free Software
Foundation. It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; see the
license for details.

Releases up to and including 0.2.0 were published under the MIT License, and those copies stay
available under it; later versions are GPL-3.0.

YAAIORCH is an independent project and is not affiliated with Anthropic.

### Project name and branding

If you distribute a fork, please give it a distinct name and branding and make clear that it is not
the official YAAIORCH project. You may identify it as a fork of YAAIORCH. This request does not
change the rights granted by the software license.
