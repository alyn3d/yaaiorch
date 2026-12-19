# Changelog

All notable changes to YAAIORCH. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [semantic versioning](https://semver.org/) (0.x: anything may change).

## [Unreleased]

## [0.7.10] - 2026-12-19

### Added

- Skills from Claude Code plugins: the architect now sees the skills of the account's enabled plugins (as `plugin:skill`, the way Claude Code names them) and can hand them to tasks. A plugin the run turns off (`--plugins off`, `--disable-plugins`) brings none. The Agents page lists them as "Skill from Plugin", with a tooltip naming the plugin to turn off in Run settings; they go on and off with their plugin, not per repo.

### Fixed

- Agent M: an allowed command could be shown again as waiting and then reported as cancelled, when the run looked at it between `orch permit` writing its outcome and removing the request.
- Microsoft Store package: it no longer asks for the restricted `unvirtualizedResources` capability, which certification refused. Write virtualization stays on; a setup install's settings are still picked up.
- Releases: the draft keeps its tag when the workflow sets its notes (GitHub renamed it `untagged-…`, so the CLI bundle job found no release for v0.7.9).

## [0.7.9] - 2026-12-03

### Added

- **Microsoft Store:** [YAAIORCH in the Store](https://apps.microsoft.com/detail/9PLGJTF4M7D4) for Windows, signed by the Store, so no SmartScreen prompt and no Smart App Control block. A Store install is updated by the Store (the app's own update check and About's button are off there) and picks up a setup install's settings. Every release's Windows build also packs `YAAIORCH_<version>_x64.msix` (`orch-ui/scripts/pack-msix.ps1`, manifest in `orch-ui/src-tauri/msix/`) as a workflow artifact for upload in Partner Center.
- Install without the security warnings: `irm https://yaaiorch.dev/install.ps1 | iex` (Windows PowerShell, per-user, then starts the app) and `curl -fsSL https://yaaiorch.dev/install.sh | sh` (macOS to `/Applications`, Linux x86_64 AppImage to `~/.local/bin/yaaiorch` with a menu entry). A terminal download is not marked as coming from the internet, so SmartScreen and Gatekeeper do not stop the unsigned app. Both take the latest release (`YAAIORCH_VERSION` picks one) and check it against `SHA256SUMS.txt`. The landing page shows the command for the visitor's OS under the download button, with a copy button.

### Changed

- The landing page's button for Windows visitors opens the Microsoft Store; the setup, the `.msi` and the PowerShell line stay under it.

### Fixed

- Releases: every build job uploads to one draft release (the new first job finds or creates it). Parallel jobs used to create separate drafts, so v0.7.8 went out without its Linux build and `SHA256SUMS.txt`.

## [0.7.8] - 2026-12-02

### Added

- Agent M explains every waiting command: under the command, one sentence on what it does and a risk rating (low, medium, high), from a Haiku call with no tools (new event `command_review`; its cost counts in the goal and the daily spend). `--no-command-review` or config `"commandReview": false` turns it off; the `local` tier never makes it.
- **Agent M allows safe commands** (run settings, under Commands via Agent M; `--auto-commands`, config `"commands": "auto"`): a command Agent M rates low risk runs without asking you, if it is a single command of the project's own tools that stays in the repo (tests, linters, type checker, build). Shells, interpreters, installs and package runners, the network, deletion, git, container and cloud tools, chained commands, redirects and paths outside the repo always wait for you, whatever the rating. Its card says **allowed by Agent M** (decision `auto`), and with it on you are notified only for the commands left to you.
- **Settings** dialog (the sidebar's settings button; it replaces the small popup): **General** (parallel runs, notifications, keep awake), **Limits**, **New repos**, **MCP servers**, **Plugins** and **Remote access**.
- **Settings → Limits**: every Claude account's daily budget with today's spend in one place, the usage caps, and each account's latest 5-hour and weekly readings. The sidebar's **Limits** button opens it.
- **Settings → New repos**: the run settings a repo starts with (power, rounds, max cost, the usage-limit choice, fast path, reviews, plan approval, Agent M, branches and pull requests, models), until it changes its own; **Use built-in defaults** forgets them. Repos with their own settings keep them.
- **MCP servers per Claude account** (Settings → MCP servers; `orch mcp list|add|remove|login`): each account's servers grouped by where they come from (the account, this repo only, the repo's shared `.mcp.json`, plugins, claude.ai connectors) with their status, seen from any open repo. Add one (an address or a command, with headers or environment variables whose values never come back to the UI; a shared one must use `${VAR}` for secrets), remove one, or **Sign in** to one that needs it (a terminal window on that account). claude.ai connectors link to claude.ai's settings, where they are managed.
- **Search for MCP servers** (Settings → MCP servers; `orch mcp search WORDS`): the official MCP registry, the server named the words first; **Use** fills in the Add form (address or `npx` / `uvx` / `docker` command, and the names of the keys it needs) for you to check and add. Anyone can publish there, which the page says.
- **Plugins per Claude account** (Settings → Plugins; `orch plugins search [WORDS]`, `orch plugins install|uninstall|enable|disable ID`): search the account's marketplaces (its installed plugins first, then the most installed), install after a confirmation, switch on or off, uninstall. A plugin that runs a command to install is left to a terminal.

### Changed

- The landing page's section titles beside the scroll ruler travel now: the next section's title bends up off the waiting row onto the ruler and climbs it letter by letter as its section nears, then each letter swings into the top row as that section takes over, while the previous title shrinks into the passed ones. With reduced motion the titles just switch rows.
- Landing page and README: Agent M's explanations and safe-command mode, MCP servers and plugins per account, defaults for new repos; every screenshot taken again, plus one of Settings → MCP servers.
- **Remote access** moved from its own page into Settings; **Remote** in the sidebar opens it there and still shows its status and pairing requests.

### Fixed

- Escape closes a dialog (New project, repo group, Settings) even after its focused button turned disabled, such as Search while it searches.
- The server answers an `/api` path it does not know with a JSON 404 that says to restart it, instead of the UI's page (a newer UI on an older server showed "Unexpected token '<'").

## [0.7.7] - 2026-12-01

### Added

- Local models through Ollama: agents stay Claude Code sessions, but a role can run on a model on your own computer, with no Claude tokens and no cost. Power tiers `hybrid` (implementers local, planning and QA on Claude; a failed local round moves up to `economy` at once) and `local` (every role local), or per role with `--model impl=local` / `ollama/<model>`. Config `local` sets the model, Ollama's address (localhost unless `allowRemote`), calls at once, timeouts and escalation.
- `orch local`: lists Ollama's models with their context and whether they call tools (`status`), makes one test call (`check`), makes a 32k-context copy that loads on your GPU, with fewer layers on it when it runs out of memory (`fit`), and sets the repo's local model (`use`). `orch doctor` checks Ollama and the local model for a repo that uses one (or with `--local`).
- A **Local:** button at the top of each repo page, next to **Claude:**, shows the repo's Ollama model and whether it is ready (a dot: green ready, amber needs a step, grey none or no Ollama). It opens the list of Ollama's models with their context and tool status, where you check a model's tool calls, make a 32k copy and pick the one this repo uses; without Ollama it says how to get it running. The Power menu and its tooltip explain `hybrid` and `local`.

### Changed

- The landing page has a Local models section (hybrid and local, what a model needs, and the 8 GB GPU spike results, with a mock of the Local button and model list), a card and a highlight for working through your task list (Check tasks, Refill), and a highlight for building on your own GPU. Ollama is listed as optional in the requirements.

## [0.7.6] - 2026-12-01

### Added

- **Check tasks** (under Big brief and in a repo's ⋯ menu; `orch tasks`): one read-only architect call finds the repo's task list, roadmap or backlog, says for each item whether the code has it (done, partial, open) and proposes the next goals from what is open. They open under Big brief to edit, then queue or queue and start; they are queued as plain goals (no brief, no coverage check), and an item already in the queue is never proposed or queued again.
- A goal that asks for goals ("what's next?", "make goals from the task list") gets them proposed the same way instead of built: it skips the direct attempt, the architect answers with goals, and the run ends as "proposed".
- A goal from the task list (or a one-line backlog item) ticks its `- [ ]` item off when it passes, committed with the goal's work (on its branch and in its pull request with `--branch` / `--pr`).
- **Refill** in the queue section (`loop --refill N`, config `refill`): whenever the queue runs dry, the loop checks the task list and queues its next N goals by itself, again once another goal is done, until nothing is open, the loop budget is spent, or every goal of the last two refills failed. It needs a loop budget (`--max-cost-total`, the queue's **Budget $** or a daily budget). New `refill` event, with a notification.
- Task-list items that are too vague to build or need your decision (a provider, a price, a design choice) come back as **needs you** with one question, in Check tasks and in refill notifications; they are never queued or guessed at.
- Refill stays in one milestone: when the task list has milestone or version headings, a loop only queues goals from the first milestone with open items, and stops with a notification once that milestone is done ("0.2 done, next up: 0.3"). Run the queue again to start the next one.
- **Remove** on a queue goal (`orch remove ID`): takes it out of the queue unless it is running; goals that waited on it no longer do. Removed goals are listed under **Removed** in the queue card, where **Restore** (`orch restore ID`, `orch removed`) puts one back. While removed, its task-list item or issue is not queued again by intake, Check tasks or Refill.

### Changed

- The landing page catches up with 0.7.3–0.7.5: Continue in Claude Code, plain-words failure explanations, `@` files and pasted screenshots in the goal box, the context meter, the desktop tray, taskbar progress and clickable notifications, one-click fixes for the first-run checks, usage per Claude account in Mission control, and the free usage refresh. Its screenshots are retaken (task cards with the context meter and Continue, Mission control and the Accounts page with two accounts).
- The landing page's trust row is now a highlights strip: six features at a glance (parallel agents, your checks as the judge, nothing lost, issue to pull request, backend and frontend in one goal, bounded runs). The twelve feature cards below are cut to one or two sentences each.

## [0.7.5] - 2026-11-30

### Changed

- A usage refresh (the button beside the usage bars, `orch usage`) is free now and takes about a second: it reads Claude Code's own `/usage` instead of making a Haiku call. An older Claude Code, or text orch cannot read, still gets the Haiku call.
- The app reads every Claude account's usage when it starts, so the bars show current numbers before the first run (`orch usage --free`: never the Haiku call).
- Mission control shows the usage bars and today's spend of every Claude account when there are profiles, each named; the header's spend is the total. Before, it showed the default account's alone, unlabelled.
- Every tooltip that explains something has the same shape: a bold heading (the control's name) above the description. Some were a single "Name: description" line before.
- The app behaves like a desktop app: an arrow cursor everywhere, and labels, hints, headings and buttons can no longer be selected by accident. Goals, agent text, paths, errors, notes, live output and code stay selectable.

### Fixed

- A repo set to a Claude profile that was since removed showed the default account's usage under the removed profile's name; it is now labelled as the default account.
- A weekly usage limit whose message names a date ("resets Dec 1, 9:59pm") gets its reset time; before, the date stopped the time from being read.

## [0.7.4] - 2026-11-29

### Added

- **Continue in Claude Code** on a finished task: opens a terminal in the repo with that agent's conversation (`claude --resume`, new `orch continue SESSION`), so you can take over where it stopped. On the PC only; tasks that ran in a worktree have no button.
- The goal box, the group goal box and the Big brief: `@` suggests the repo's files (both repos' in a group, by role), and a pasted or dropped screenshot is saved to `.orchestrator/attachments` (in both repos for a group), named in the text for the agents to open, and shown as a thumbnail you can remove. PNG, JPEG, GIF or WebP up to 1.4 MB; on the PC only.
- A context meter on each task card: how full the agent's context window is, amber past 70% and red past 85% (new event `task_context`).

### Changed

- Release notes are the version's CHANGELOG.md section (with a short requirements footer), on GitHub and in the app's update notes, instead of a link to the changelog. A tag without its section fails the release build.

### Fixed

- The release notes in About can be selected and copied again.

## [0.7.3] - 2026-11-29

### Added

- Desktop app: a tray icon (click to show the window; **Show** and **Quit** in its menu). Closing the window or quitting while runs are active or starts are queued asks first: **Keep running in tray** (the window hides, the runs go on) or **Stop runs and quit**.
- Desktop app: the window title says what runs and what waits for you ("YAAIORCH · 2 running · 1 needs you"), the same text is the tray tooltip, the taskbar icon shows the live round's progress (paused when a run waits for you or for the usage limit), and the taskbar flashes when a run starts waiting for you.
- A click on a notification opens what it is about: the window comes to the front (out of the tray too) on that repo or group, or on Agent M for a command waiting for approval. Desktop and browser mode; on Windows while the notification is on screen (not from the Action Center).
- The first-run checks above a repo explain themselves: hover the help icon after a finding for what it means for a run and what to do in the app, e.g. what "checks: none found" means and how to add some.
- One-click fixes next to those findings: **Log in** (Claude not logged in), **Initialize Git** (not a Git repository, or no commits yet: `orch init-git` makes one with a first commit, adding a .gitignore when there is none), **Set up checks** (queues a goal that adds tests and the stack's other checks) and **Install** links for missing tools. Uncommitted changes get none: they are your work.
- A failed goal says why in plain words and what to try next: out of budget, the usage limit, an agent that took too long, uncommitted changes, stopped, stuck, out of rounds, with what the last round shows (a failing check, an agent that changed nothing, a rejected review).
- Tooltips on the goal box and queue controls (Power, Rounds, Max $, Plan only, Add to queue, Run now, Run settings, Process queue, Loop) say what each does.

### Changed

- Desktop app: launching it again brings the open window to the front instead of starting a second app and server; the window keeps its size, position and maximized state between launches; the native title bar is dark; a release build has no browser context menu (Back, Reload, Inspect) outside text fields and selections, and F5 / Ctrl+R no longer reload the page mid-run.

## [0.7.2] - 2026-11-29

### Fixed

- About shows the update the app found at start (the sidebar's **Update available**) right away, with its notes and **Install**, instead of asking you to check again.

## [0.7.1] - 2026-11-29

### Changed

- A busy run costs the app much less. Live output lines are added ten times a second in one batch instead of one render per line, and the log's text is only built while Live output is open. Only the timers redraw every second (the status bar's, the run's, a running task's and the task timeline), instead of the whole repo page, and the run panel skips the redraws new log lines cause.
- With several repos open, a busy run redraws only its own repo page: the other repos' pages no longer redraw on every batch of its output.
- The README describes the 0.7 app: the sidebar instead of repo tabs, the footer's settings and usage bars, the ⋯ menu, the run's status bar, Mission control, reordering repos and `orch usage`.

### Fixed

- Tall tooltips near the top of the window (Share to CLAUDE.md, the Overview cards) went off screen. A tooltip is now measured first and goes below its element when it does not fit above.
- The Mission control button's tooltip showed a literal `\n` instead of a heading.
- Browser checks: a browser that does not open its DevTools port within 20 s (a cold first start on a slow machine or CI runner) is closed and started once more before the check fails.
- The sidebar's drag handle no longer touches the repo avatar: rows that can be reordered keep a small gutter for it.

## [0.7.0] - 2026-11-28

### Fixed

- A round's plan cost and its token count no longer run together ("(plan $0.05)15 in").
- The Agents page's agent cards no longer overlap when their text wraps (a narrow window or a phone).
- A refresh button beside the 5-hour and weekly usage bars gets a fresh reading for the open repo's account: one tiny Haiku call (a fraction of a cent, counted in the day's spending). On the command line: `orch usage`.
- The 5-hour and weekly usage no longer start blank: the last readings are remembered and shown at the next start until their window resets (a reading only comes with an agent call, so before this the bars stayed empty until the first run).
- Dragging a repo in the desktop app's sidebar now works (the window's own file-drop handling swallowed the drag).

### Added

- **Mission control**: every repo and group at once, full screen (with a full-screen button), readable from across the room. A tile per repo, running ones first, with a progress ring, what it does now, time and cost; a tile that waits for you breathes amber. Click a tile to go there, Esc to leave. It sits under Overview in the sidebar.
- **Repo avatars**: each repo gets a coloured monogram from its name ("SA" for shop-api), the same everywhere and on every start, in the sidebar (with the status dot on its corner), the repo's header and the Overview. Groups get a round one.
- **Styled tooltips and toasts.** Every hint in the app shows in a styled panel after a short pause (a first line becomes its heading) instead of the browser's plain tooltip. Errors and confirmations ("Goal added to the queue", "Path copied", a repo's account switched) slide in from the corner and leave on their own; errors stay longer and can be closed. Errors no longer push the page down.
- The landing page counts visits with GoatCounter (open source, no cookies, no personal data, so no consent banner), plus clicks on downloads (named by the file, so by OS, kind and version), the releases page, the guide and the GitHub repo. The script is a self-hosted copy of GoatCounter's (`docs/assets/goatcounter-count.js`), so DNS and ad blockers that list its host do not stop the count; visitors who block it anyway are simply not counted.
- The landing page shows the redesigned app. Every screenshot is retaken (the header shows a live run), the "Inside a run" carousel grows from four to ten views (mission control, the work board, plan approval, a finished goal, a round's diff, Agent M, run settings, New project, repo groups and accounts), and a new **Mission control** section has its own place on the scroll ruler. The phone shot shows a run with Stop pinned to the top.

### Changed

- **New project** and the **repo group** form are redesigned: a header with an icon, labels above their fields with a hint below, short sections (Where, What to build, How to run it), and a footer with Cancel and the main action, over a softly blurred backdrop; on phones they slide up from the bottom. New project shows the folder it will create, folds Setup and Remote into More options, and makes Start building a switch. The group form shows the backend and the frontend as two cards, each with its own settings, joined by the API contract.
- A tidier repo page. While a repo runs or waits, a status bar under its header shows what it is doing (the round and its step, or what waits for you), for how long and at what cost, with **Stop** (and **Stop after this goal** for a queue) right there instead of at the bottom. **Big brief** is a tab in the goal box instead of a card of its own; **Live output** starts folded and opens itself when a run ends with an error, and follows new lines only while you are at the bottom; GitHub issue import folds away in the Queue until used. **Learn repo** and **Share to CLAUDE.md** move into a ⋯ menu. The goal you are typing is kept per repo across reloads, **Ctrl+Enter** runs it (or queues it while the repo is busy), and clicking the path copies it.
- Run settings are switches in four groups (Speed, Extra reviews, You decide, Git), each with a one-line description, instead of a row of checkboxes.
- A more polished look. The sidebar's pages (Overview, Agents, Agent M, Remote, Accounts) and its Open repo / New project / New group actions have proper icons (Lucide, ISC) instead of text symbols, sit left-aligned without boxes, and the current page gets a soft highlight. Cards lift off the page with a faint shadow instead of a hard outline, panels inside them (the run settings groups, Models) are darker insets, the status bar floats, and dividers are quieter; inputs keep a visible edge. The UI font, Inter, is bundled (OFL-1.1), so it looks the same on every system and needs no network; costs, timers and counts use even-width figures.
- The sidebar footer is two lines: what runs (and a coffee cup while the computer is kept awake), with a settings button for **Parallel runs**, **Notify** and **Keep computer awake** and an About button, then the usage and spend meter. Subtle motion throughout: pages fade up when you switch to them, menus and popovers open with a short drop, unfolded sections ease in, and the run's status bar and banners slide in. All of it is off when the system asks for reduced motion.
- Icons and motion that carry meaning. Buttons carry icons (Run now, Add to queue, Stop, Process queue, Loop, Learn, Share), and so do the Queue, Last run, Run history and Live output titles. Each step of a round (Plan, Build, Checks, QA) shows its state as an icon, with a spinning ring for the one in progress. A thin line along the run's status bar fills as the round moves on. When a goal ends, a green check (or red cross) draws itself beside it, and the repo's dot in the sidebar pulses once if you were watching. Costs roll up instead of jumping, buttons give a little when pressed, queue goals and board cards lift on hover, and the Goal / Big brief underline slides between tabs.
- The sidebar: drag a repo to reorder the list (or Alt+↑/↓), and the order is remembered. Closing a repo asks first, and its close button has a proper hover. The footer always shows this account's 5-hour and weekly usage as bars (a tick at your pause cap, amber when near, red at it), the Limits popup closes when you click elsewhere, and the desktop app checks for updates at start and shows **Update available** above the status line.
- Tidier controls. Checkboxes beside fields (Plan only, Approve plan, Fast path) are chips of the same height, tinted when on. Number fields lose their spinner arrows. The Big brief box looks like the Goal box. Tabs get a rounded hover. Warnings and errors have an icon and a soft tint, with the doctor's findings in neat rows. Round diffs read like code: added lines green, removed lines red, hunks and file headers marked.
- On phones, and so in remote access, the run's status bar stays at the top while you scroll, so Stop is always in reach. The round's steps fit one row of icons, the drawer has finger-sized rows, and the long folder path is hidden. Tapping a switch no longer leaves a grey square or a stuck hover box behind it, and switches and check marks are drawn so that Safari on iPhone and iPad shows them too. The Agents page fits a phone: the agent list scrolls in a strip above the selected agent instead of two squeezed columns.
- The dropdowns look like the Open in and Claude account menus: **Power** (with the models each tier uses) in a repo, a group and New project, the usage-limit choice, a group's **On limit** and **Lands as**, the Agents page's **Repo** (with each repo's parent folder, so same-named repos are told apart) and **Use instead**, the **Web app** for browser checks (an app at the repo's root shows as Repo root), and each role's model under **Models** (Tier default with the model it resolves to, haiku, sonnet, opus, or **Custom model ID…**, which opens a text box for a full ID).

## [0.6.7] - 2026-11-28

### Added

- **Claude accounts per repo.** Each repo can run on its own Claude Code login, the way editor profiles work: a work account for work repos and your own for the rest. A profile is a Claude folder of its own (`~/.yaaiorch/profiles/<id>/claude`, or one you pick) with its own login, settings, plugins, MCP servers and agents; a repo on it runs orch, and every `claude` it starts, with that folder as `CLAUDE_CONFIG_DIR`. Repos without one keep the default account. orch now reads user agents and skills from `CLAUDE_CONFIG_DIR` when it is set, instead of always `~/.claude`.
- **Accounts** page (PC only): add a profile, log it in, see who each account is logged in as (email, organisation, plan), give it its own **Daily $**, rename or remove it, and see today's spend and the repos on it. **Log in** (or **Switch account**) opens a terminal window on the PC running `claude auth login` for that folder, and the page updates when the login lands. Each repo has a **Claude** account menu in its header and an account tag on its tab; Agent M's chat has the same menu (switching starts a new conversation, in a chat folder of that account's own). A group whose repos use different accounts says so and does not start. A paired phone sees which account a repo uses but cannot change it.
- Limits per Claude account: a usage limit, a reading over a usage cap or a used-up daily budget holds new runs only on the account it belongs to, and a start waiting for its account no longer holds back starts on another. **Daily $** stays the default account's budget; Agent M's chat counts toward the account it runs on. Banners show per account, and **Try now** clears only that account.
- `orch account [--json] [--login]`: who the Claude folder in use (`CLAUDE_CONFIG_DIR`, else `~/.claude`) is logged in as, and a login window for it (Windows: a console window; macOS: Terminal; Linux: the first terminal emulator found; where none opens, the error gives the command to run yourself). Only the email, organisation, plan and login method are read from the CLI's answer. When a profile is not logged in, the doctor names its folder and points to the Accounts page, since a plain `claude auth login` would log in the default folder.

### Changed

- The landing page has a **Claude accounts** section after Remote access: a work account for work repos and your own for the rest, with a simulated account menu, and its own place on the scroll ruler. The "Use it your way" card mentions it too.
- The landing page has more motion, at an unhurried pace. The header comes in line by line, with the screenshot last, and screenshots rotate every 5.5 seconds instead of 4. Sections fade up as you scroll to them. The workflow strip lights each step in turn, with a bar that fills as it goes. The eval count climbs to its value. The hero screenshot tilts toward the pointer, and feature cards get a spotlight that follows it. Screenshots slide up gently when they change, the phone floats, a soft aurora drifts behind the page, and the top bar gets a shadow once you scroll. All of it is off without JavaScript or with reduced motion.
- On wide screens with a mouse, the landing page has a scroll ruler on the right: ticks that move with the page and swell under the position marker, a mark where each section begins, and the section names in the margin (passed ones at the top, the current one larger, upcoming ones at the bottom), each a link. Click the ruler to jump to that point.

## [0.6.6] - 2026-11-26

### Fixed

- The macOS and Linux desktop builds compile again (0.6.5's release failed on a missing import in the PATH fix-up that only runs there).
- Keep awake on Linux starts `systemd-inhibit` by the full path found on PATH, as the unit test expects.

## [0.6.5] - 2026-11-26

### Added

- Remote access from a phone (**Remote** in the sidebar, off by default): a Cloudflare quick tunnel (no account; `cloudflared` is downloaded on first use from a pinned release and checked against its SHA-256) and pairing by QR code. The code works once for 5 minutes, the PC allows or denies each device, and a device gets its own key in an HttpOnly, Secure, SameSite=Strict cookie (only a hash is stored). New devices only view; Control is a switch per device; folders, limits, always-allow rules and remote access stay on the PC; Remove cuts a device off at once. Remote access starts off at every start, and every new address drops the paired devices (their cookies belonged to the old one): the PC says how many, a device that pairs again is offered its old role (**Allow with control (as before)**), and a phone that cannot reach the PC for 30 s says why. Phones get updates by long polling, since quick tunnels hold back event streams. A phone layout, and the pairing page.

### Changed

- One backend: the desktop app now runs the same server as browser mode (`server.ts`, bundled as `server.mjs`) with its bundled Node.js, instead of a second backend written in Rust that had to be kept in sync by hand. The window shows a splash screen until the server is up. Open repos, limits and today's spend carry over (same settings file). The server only answers the app's own window, gets its session token over a private pipe (never in the environment that orch and the agents inherit), stops its runs when the app is gone, and is restarted if it crashes. Every feature now exists once, and the desktop app runs the code the test suite covers.

### Added

- Keep the computer awake while agents work, so a run waiting out a usage limit is still going when the limit resets: `--keep-awake` on `orch run`, `loop`, `new --start` and `group run` (config `keepAwake`, `--no-keep-awake` to turn it off), and a **Keep computer awake while running** switch in the app's sidebar, on by default, that adds it to every such run. Only idle sleep is blocked: the screen may still turn off, and closing a laptop's lid still sleeps it. A small helper holds the request (Windows: `SetThreadExecutionState` from a hidden PowerShell; macOS: `caffeinate`; Linux: `systemd-inhibit`) and ends with orch, so a crashed run never keeps the machine awake.

## [0.6.4] - 2026-11-26

### Added

- Repo groups wait out a Claude usage limit instead of giving up: `orch group run` takes `--on-limit wait|stop` (**On limit** on the group page), and `wait` is the default, as for `orch run`. A member run that hits the limit sets its work aside, waits for the reset and carries on from it, while the other repo keeps building; a coordinator call that hits it waits and asks again. The group page says who is waiting and until when, and a member repo waiting inside a group shows that wait instead of just "in group". Stopping the group during such a wait parks the work that run had set aside on the group's `orchestrator/interrupted-group-*` branch, like any other stopped group. `--on-limit stop` keeps the old behaviour: both repos are parked as interrupted and the run exits with code 3.
- Eval cases for repo groups: `group-reviews`, `group-price-bugs` and `group-orders` run `orch group run` on a backend and a frontend repo and grade both with hidden tests. The frontend's hidden tests drive the web client against the backend the same run built, so a contract the two sides read differently fails even when each repo's own tests pass. The goals leave the API's pagination and error shape to be found in the backend. `node evals/run.ts --cases group-reviews,group-price-bugs,group-orders` runs them; `--reference` checks each repo's hidden tests on their own. First run at `economy`: 5 of 6 passed at $1.62 per group goal; the one false pass came from a member run's QA, not the contract ([results](docs/evals/2026-11-25.md)).

- Repo groups can land on branches and pull requests: `orch group run --branch` puts the work on `orch/group-<name>-<goal>` in each repo, and the branches the run started on never move; `--pr` also pushes both and opens a pull request per repo, each naming the other's, with that repo's goal, the group goal and the contract. **Lands as** on the group page (commits, branches, pull requests). `--pr` checks for an `origin` in both repos before anything is built; on other hosts than GitHub, or without `gh`, the run pushes and prints the page to open each pull request. A failed run parks the work as before and leaves no group branch behind; `orch group rollback` refuses a passed branch run, which changed no base branch.

### Changed

- QA checks every name the goal fixes (exported functions, their parameters and return shape, routes, fields, error codes) in the code itself, and the architect lists them in the verify task.

### Fixed

- Repo groups: the integration check no longer undoes the frontend's goal. It only knew the contract, which covers the HTTP side, so in the group evals it twice rewrote a correctly built web client to match the API's shapes (`listOrders()` turned into a one-page fetcher returning `{items, nextCursor}`, `placeOrder` renamed) and passed. It now gets the frontend's goal and keeps every name, parameter and return value that goal states.
- Repo groups: a group goal that passed after a failed integration round no longer leaves that round's `orchestrator/checkpoint-*` branch in the frontend repo. The group now removes the checkpoints its own member runs left behind when it passes, as it already did when it parks a repo, and only those: an older checkpoint on the same commit stays.
- Repo groups: the cost of a member run that was retried (after a usage limit) now counts every attempt toward the group's `--max-cost`, not only the last.
- Evals: the `--resume` command the runner prints when it stops early now carries the options the run was started with (`--orch`, `--max-cost`, `--max-rounds`, `--parallel` and the like), so a resumed run uses the same orch and limits.

## [0.6.3] - 2026-11-25

### Added

- Gate checks: `"gateChecks"` in `.orchestrator/config.json` names slow suites (end-to-end, performance) that YAAIORCH runs after the ordinary checks pass but the agents get no permission to run, like tests that only run in CI. A failure fails the round and its output goes to the fix round; agents are told the names, not the commands, and the commands are denied in their settings. Keep an in-repo gate suite under `"protect"`. The run view marks them (**gate**) and shows when they were skipped because an earlier check failed; `orch doctor` warns when an ordinary check's permission would let agents run one anyway.
- Three eval cases that need a fix round (`lib-intervals-perf`, `lib-recurrence-fuzz`, `tickets-export-e2e`): each has a gate suite outside the repo that checks behaviour against an oracle and house rules the goal does not state. All 40 runs on 21 November passed, and all 31 with the house rules needed a fix round. Session resume made no measurable difference on them ([results](docs/evals/2026-11-21.md)).

### Changed

- The structured events have one set of types, `orch-events.ts`, shared by orch, the browser server and the UI: a field renamed or dropped on one side now fails the typecheck instead of showing up as a blank in the run view. A unit test checks that the docs list every event and that the desktop app counts the same events toward the daily budget as the browser server.

### Fixed

- On Linux and macOS a missing `gh` (or `claude`) is now reported as not found. Before, `orch doctor` showed a missing GitHub CLI as installed but logged out, and `--pr` on GitHub failed with an error instead of linking to the page that opens the pull request. This also made the scenario tests fail in CI, where the runners have their own `gh`.
- CI uses the Node 24 versions of the GitHub Actions (`checkout`, `setup-node`, `setup-python`, `setup-go` v7), which ends the Node 20 deprecation warning.
- A fix round now sees every failing test of a failed check, not only the last: the output it gets drops stack traces and, for node --test, gives each failing test an equal share of 1,500 characters (instead of the last 800 characters of the output). Before, a check that failed two tests cost an extra round, one per test.
- Repo groups: when one member's run fails and the group stops the other, a git add or commit that stop interrupted no longer leaves a stale `.git/index.lock` (or ref lock) behind. That lock made the stopped repo's park fail too, so its work stayed in place and `orch group rollback` needed the lock removed by hand. Once the stopped run has exited, the group removes the git locks written since it started; an older lock is left alone.
- The JSDoc house rule in the `lib-intervals-perf` and `lib-recurrence-fuzz` gates accepts a `@param` whose type spans several lines or nests braces (`{{start: string, ...}}`), which a run on 21 November was wrongly failed for, and no longer accepts a parameter that only appears as a property inside another parameter's type.

## [0.6.2] - 2026-11-21

### Added

- Automatic updates for the desktop app: **About YAAIORCH** checks GitHub Releases for a newer version, downloads and installs a signed update with progress, and restarts the app. Checking works any time; installing waits until no repo or group is running. Updates are signed with minisign (Ed25519): the public key is embedded in the app, the private key is a GitHub Secret, and every download is verified before it is installed. Release notes are shown as plain Markdown, never as HTML. The release workflow (`release.yml`) builds Windows x64 (NSIS and MSI), macOS (universal) and Linux x64 (AppImage), writes the update manifest (`latest.json`) through `tauri-action`, and attaches everything plus the CLI bundle and checksums to a draft release you review and publish. Installers are still not code-signed. Updates start from this version: earlier versions need one manual install. See [docs/UPDATER.md](docs/UPDATER.md) for setup and signing key generation.

## [0.6.1] - 2026-11-20

### Added

- Pull requests on any git host: `--pr` pushes with git to whatever `origin` is. On GitHub, `gh` opens the pull request as before; on GitLab, Bitbucket, Codeberg (Gitea, Forgejo) and other hosts, or on GitHub without `gh`, the run shows a link that opens it in one click (the one the host prints on push, else one built for the host). CI watching and issue comments stay GitHub-only.
- New projects can start with a remote: **Remote** in **+ New project**, or `orch new --remote URL` (any host, or a local path). It becomes `origin` and gets the first commit, so pull requests have a base there.
- **Always allow npm install …** on Agent M's card: allow every command that starts with the same two words (`Bash(npm install:*)` in config `allow`, `orch decide ID prefix`), after a confirmation that says what it allows. Offered only for a single plain command; never for a shell, an interpreter, `rm`, `curl`, `git` and the like, or `npm exec` / `dlx`; a chained command (`npm install x && …`) still asks.
- **Always-allowed commands** in a repo's run settings: what Agent M's **Always allow** added for that repo, each with **Remove** (`orch allow`, `orch allow --remove RULE`). Before, only editing `config.json` undid it.
- A size limit for committed files: a new or changed file over 5 MB (a binary, a dump, build output) is not committed and fails the round, like a secret. `"maxFileSize"` (MB, `0` for none) or `--max-file-size` sets it.
- `orch doctor` reports the GitHub CLI (`gh`). With `--pr` (the UI passes its **Open pull request** switch) or `pr` in the config it checks what pull requests need: a warning without an `origin`, and for a GitHub origin when `gh` is missing or logged out; another host needs no `gh`. GitHub issue intake warns the same way. README's requirements and the release notes now name `gh`: optional, GitHub only, logged in on its own (a git login is not enough).

### Changed

- Agent text is easier to read: plans, plan approvals, group goals, the API contract, task reports, failures and agent questions render their Markdown (code, bold, lists, links), and a long single paragraph is shown one sentence per line (`structureText`, split only at a real sentence end, never inside code, quotes or brackets). What agents are asked to write is unchanged.
- The desktop app bundles Node.js 24.22.3 (LTS, the version CI tests with) instead of 22.14.0, which was missing several security releases.
- CI also runs the tests on Node 22, the oldest supported version.
- The landing page mentions pushes to any git host, the file size limit, the always-allowed list, and the GitHub CLI as optional. The Agent M screenshot shows the new button, and the repo group screenshot was retaken at the same zoom as the others (it was captured at a smaller scale) and shows the new plan formatting.

### Fixed

- The unit and group tests failed on Node 22: they imported tsx's CommonJS entry. They now load its ESM entry (`test/tsx.mjs`).
- The Agents page no longer asks the server for a repo's agents before a repo is selected (an `unknown repo` error in the server log).

## [0.6.0] - 2026-11-20

### Added

- Repo groups: one goal across a backend and a frontend repo (`orch group add|run|stop|rollback`, and a group page in the app: **+ New group**, run, approve the plan, stop, roll back; member repos show their part and refuse their own runs meanwhile). A coordinator writes the API contract and a goal per repo, both repos build in parallel against it, then the frontend is checked against the running backend (live calls to every case it relies on, and a browser check when the frontend has a `serve`); a failure goes back to the side at fault. On failure both repos are reset and their work parked; `orch group rollback` undoes a passed goal in both.
- Repo groups: the integration check's agents call the running backend through a probe tool (`orch run --probe URL`, an MCP server limited to that backend), and a contract case that was not checked live fails the check. Before, agents had no way to reach the backend (no shell), and integration could pass on code reading alone.
- Skills and custom agents can be turned off per repo (switches on the **Agents** page, `orch agents --disable-skill` / `--disable-agent`): a skill turned off is hidden from every agent and never offered to the architect, an agent turned off never gets a task.
- Events `group_approval_wait` and `group_approval` for a group plan waiting with `--approve-plan`; `orch group list --json` names each group's run `dir`.

### Changed

- `orch group add` over an existing group keeps its `contract` and `integrationRounds`.
- A user agent named `coordinator` is now treated as the repo-group coordinator and left out of plans.
- The landing page has a fourth screenshot (a repo group waiting for plan approval, on two demo repos) and a repo groups feature card, and lists macOS with the desktop app.
- The landing page screenshots rotate every four seconds with a progress bar, pausing for interaction or reduced-motion preferences.
- Added source and release license notices and guidance to distinguish unofficial forks from YAAIORCH.

### Fixed

- Landing page: the screenshot slider keeps one frame ratio and a two-line caption slot, so the tabs no longer move between slides. The three screenshots were retaken at the same size and zoom.

## [0.5.6] - 2026-11-18

### Added

- Agent swaps: use a differently named user or project agent in any built-in role with config `"swap"`, `orch agents --swap be=backend-builder`, or **Use instead** on the **Agents** page. Plans, permissions and model roles stay unchanged; `--unswap` restores the built-in.

### Fixed

- The Tauri dev app now prefers its freshly rebuilt `orch.mjs`, so newly added CLI options such as agent `--swap` are available without a stale packaged-resource copy taking precedence.

## [0.5.5] - 2026-11-18

### Added

- **Agent M: shell commands you approve** (`--commands`, config `"commands": "ask"`, **Commands via Agent M** in run settings): implementers may run shell commands (install a dependency, a generator, a migration), each one only after you allow it. The new **Agent M** page in the sidebar (with a count of waiting commands; cards in the run view too) lists them across all repos with the agent, its reason and the exact command: **Allow**, **Always allow** (adds the exact command to config `allow`) or **Deny**. Always allow is refused for a command with `*`, parentheses or a secret, since the rule would act as a wildcard or store the secret. Unanswered commands are denied after `--command-timeout` minutes (default 10); waiting does not count against `--agent-timeout`; a command whose agent crashed is reported as cancelled. Read-only roles never ask. Built on Claude Code's `--permission-prompt-tool` with a small MCP server (`orch permit`); `orch decide ID allow|deny|always` answers from a terminal. New events `command_wait` and `command_decided`. Commands run on your machine without a sandbox: read each one.
- **Ask Agent M**: a chat on the same page for questions about your setup and open repos ("Which MCP servers are connected?", "Why did the last run fail?"). Haiku answers from a status of the machine (`orch doctor`, plugins, `claude mcp list`) and of each repo (queue, last run, recent failures, brief), may read the repos' files but never changes them or runs commands, and formats its answers (lists, code, links). Opening the page gathers the machine status in the background, so a first answer takes seconds; follow-ups continue the same session; the cost counts toward the daily budget. `orch chat` (JSON on stdin, `--warm`) backs it.
- **Published eval results** ([November 2026](docs/evals/2026-11-18.md)): 55 runs on 10 cases, every one passed the hidden tests, no false passes.

### Changed

- **The fast path is the default**: round 1 is one agent doing the whole goal, judged by the checks, and the full loop runs only if that fails. In the evals it passed all 18 runs (as did the full loop, with no false passes either way) at about half the cost and time. `--no-fast` or config `"fast": false` turns it off; `--approve-plan`, `--critic` and `--dry-run` keep the full loop unless `--fast` is given too. The UI's **Fast path** box is now ticked by default (repos with saved settings keep theirs).
- Run history keeps the newest 200 attempts per repo (`ORCH_HISTORY_KEEP` changes it), and listing reads only the start and end of a large run file, so the History tab stays fast as runs pile up.
- Eval runner: plugins and hooks off by default (`--user-plugins`), `--usage-cap` to leave part of the subscription window free, a plain tier now means the full loop (`--no-fast`), and a relative `--claude-bin` works.

### Fixed

- Desktop app on macOS and Linux: find `claude`, `gh`, `git` and `node` when started from Finder, the Dock or a launcher ("claude --version failed"), by taking PATH from the login shell plus the usual install dirs (`~/.local/bin`, `~/.claude/local`, `/opt/homebrew/bin`, `/usr/local/bin`, …).
- A render error in one page no longer blanks the whole app: the page shows the error with **Try again** and **Reload**, and the sidebar stays usable.
- The desktop app no longer freezes while adding or retrying a goal, and the browser server no longer pauses live updates while it lists or saves agents.
- Normalize planned paths across platforms and report a missing GitHub CLI consistently on Linux and macOS.
- CI typechecking and scenario tests now account for supported Node.js APIs, parallel agent ordering, worktree paths, and slower test runners; the dashboard eval reference stays within mobile viewports across platform fonts.

## [0.5.4] - 2026-11-16

### Added

- Opt-in worktrees for parallel build tasks. Every task starts from the same round snapshot; diffs apply back after completion, and a conflicting worktree is preserved with its recovery path reported.
- A cross-repo Overview work board for active tasks, human input, verification/PR review, and completed queue goals.
- A landing-page screenshot slider, including a simulated three-project work board.

## [0.5.3] - 2026-11-16

### Added

- An About dialog with project credits, version and license.
- Automatic browser-check setup for common web apps: review the detected script, discover the local server URL, and log in from run settings.
- Opt-in agent decision cards with suggested or free-text answers, independent parallel questions and read-only history.
- Browser-check screenshot previews in live rounds and replayed run history.
- Queue ordering controls for pending goals with the same priority, using the queue's lock-protected writer.
- **Run again** from history to start a new attempt with the repo's current settings.

### Changed

- Built-in agents request task acceptance criteria, focused tests and clearer verification and blocker reports.
- Updated the project site and screenshot to show run history and task timelines.
- Updated the project site to highlight automatic browser-check setup and optional agent questions.

## [0.5.2] - 2026-11-14

### Added

- **Run visualization**: per-round phase timelines, a focused failure summary and bounded live task activity categories.
- **Parallel task timeline**: see task durations and overlap in live and recorded rounds.
- **Run history**: record each goal attempt's events locally and replay past runs in the desktop app or browser UI, including interrupted attempts.
- Power, rounds, per-goal and queue budgets are remembered separately for each repo in the desktop app and browser UI.

### Changed

- Updated the project site and screenshot to highlight browser checks, task reports, round diffs, token counts and the agent roster.

## [0.5.1] - 2026-11-14

### Added

- **Task reports and round diffs**: expand agent reports on task cards and inspect each round's Git changes, including in the last-run summary.
  Reports and diffs are bounded, recognized secrets are redacted, and sensitive or unisolatable diffs are hidden.
- **Token counts alongside cost** in active runs and persisted run summaries, including input and output totals;
  cache reads and creation are included in input and shown in the count's tooltip.
- **Agent roster page**: view built-in, user-level and project agents plus discovered skills for each repo;
  edit project agents or save repo-local overrides without changing your global Claude Code definitions.
- **Browser checks for QA.** With `"serve": {"url": "http://localhost:5173", "command": "npm run dev"}` in
  `.orchestrator/config.json`, the architect can give a verify task a `visual` list of pages (path, the changed
  element's selector, clicks to reach a state, widths, light and dark). After the checks, orch starts the dev server
  (and keeps it for the goal), opens each page in your installed Chrome, Edge, Chromium or Brave, headless and over
  the DevTools protocol (no new dependency), and saves screenshots to `.orchestrator/visual/`. QA opens them and gets
  what the browser measured: uncaught page errors, console errors, failed requests, horizontal overflow, layout shift.
  A page that does not render (HTTP error, blank page, build error overlay, missing selector, a click that finds
  nothing, a redirect off localhost) fails the round. `orch browser login` logs in to the app once on the repo's
  own browser profile, which the checks reuse; `orch browser install` downloads Chrome for Testing when no browser
  is installed; `orch doctor` reports the browser; `--no-visual` / `"visual": false` turns the checks off. Needs
  Node.js 22 (the desktop app's bundled Node.js has it). The run view shows a **Browser** row per round.
- **Visual eval cases** `web-dashboard-bug` and `web-pricing`, graded in a real browser (overflow at 375px, card
  layout, dark-mode contrast), and the `+novisual` config suffix, to measure the browser checks:
  `node evals/run.ts --cases web-dashboard-bug,web-pricing --power economy,economy+novisual --repeat 3`.
- **Open in VS Code** on every repo page, with a menu for Cursor, Windsurf, VS Code Insiders and the system file
  manager. Editors open through their URL scheme (`vscode://file/...`), so nothing is spawned; the app remembers
  the editor you used last.

### Fixed

- **The macOS universal build** of the desktop app: `fetch-node.mjs` now keeps the x64 and arm64 Node.js binaries
  next to the fused universal one, since Tauri's per-architecture builds look for them. 0.5.0 shipped without a
  macOS app because of this.

## [0.5.0] - 2026-11-13

From backlog to merged pull request: goals come in from GitHub issues (or a backlog file), run in priority order,
comment on their issue, open a pull request and see its CI through, fixing it when it fails. Safer unattended runs
(protected paths, a secret scan before every commit), a redesigned app, and a desktop app that brings its own
Node.js. Tested with the fake claude and a fake gh; the issue and CI flows have not run against real GitHub yet.

### Changed

- **The desktop app brings its own Node.js**: the installers include the official Node.js 22 build for their
  platform (checked against its SHA-256 at build time), so Node.js no longer has to be installed or on PATH.
  `YAAIORCH_NODE` points the app at another one. The CLI bundle still needs Node.js 20+.
- **A new look for the app**: a left sidebar with the repos and their status (Overview, Open repo, New project,
  and limits, parallel runs and notifications at the bottom), and a cleaner repo page: a goal composer with the run
  settings folded into one panel, the Big brief in its own card, and from 1180px the run and live output beside
  the queue. One dark theme built on design tokens, pill badges, switches, status stripes on tasks, a modal for New
  project, and empty states that say what to do next.

### Added

- **orch sees its pull requests through CI**: with `--pr`, orch waits for the pull request's checks; when one
  fails, it runs a fix goal on the PR branch with the failing job's log (up to `--ci-fixes N`, default 2; it may
  not touch the workflows), pushes and waits again. The run panel and the issue comment show the CI result.
  `--no-ci-watch` to skip it. New `ci` event.
- **Issues hear back, and priorities count**: a goal from a GitHub issue comments on it when it starts, is done
  (with the pull request), fails for good (with what was still wrong) or is blocked; `--no-issue-comments` to
  stay quiet. Labels `p1`-`p9` or `priority: high|low` (and `(p1)` in a backlog item) decide which runnable goal
  goes first; the queue shows them.
- **Protected paths**: the config's `protect` list (default `.github/workflows/`; `--protect`) is off limits to
  agents: a plan that lists such a file goes back to the architect, and a change there anyway is reverted and
  fails the round. New `protected` event.
- **Secret scan**: before every commit the changes are checked for known key and token formats, private keys and
  `.env` files. A finding blocks the commit (so nothing is pushed) and fails the round; the value is never
  printed. `--no-secret-scan` / `"secretScan": false`. New `secrets` event.
- **Goals from your backlog**: `orch intake --github LABEL` queues open GitHub issues with that label (via `gh`),
  `--backlog BACKLOG.md` the unchecked items of a backlog file, each once and without changing your files.
  `orch loop --intake github:LABEL` keeps pulling new issues in when the queue runs dry, and with `--pr` the pull
  request closes the issue. In the UI: **Issues label**, **Import issues**, and **Loop (watch)** with the label.
  Issue text becomes agent instructions, so use a label only people you trust can set. New `intake` event.
- Eval cases built to need a fix round, `api-patch-contract` and `lib-retry-lint`, on two new fixtures whose house
  rules only the repo's checks enforce; they measure session resume, the critics and escalation.
- Unit tests for the UI's run view (`reduce.ts`) and the desktop app's project-name check.

### Fixed

- The pull request link in the run panel did nothing in the desktop app; it now opens the system browser.
- The UI's daily budget capped each goal of a queue, so the goal it ran out in failed (and blocked the goals that
  need it). A queue now gets what is left of the day as its overall budget: that goal stays pending and the
  queue stops, like with **Budget $**.

## [0.4.0] - 2026-11-13

From one goal at a time to whole projects: give orch a big brief (or a spec for a new project) and it splits it
into goals that build on each other, runs them unattended with a budget, retries and progress, and opens one
pull request for the lot. Also better results per round (session resume, diff critic, review lens, tidier
memory), a plan approval gate, notifications, and `claude` started without a shell on Windows. Tested end to
end with the fake claude and in a real smoke run; the new features are not measured by the evals yet.

### Added

- **Budget and progress for a whole queue**: **Budget $** in the queue section (and **Total $** for a new project)
  caps all the goals a loop runs together (`--max-cost-total`). The latest brief's progress shows above the
  queue (a bar, goals done, failed and blocked, what it cost, a rough time left) and as "7/23" in the overview,
  updated live: the loop now records each goal's cost and time in the queue and emits `queue_changed`.
- **Goals that build on each other**: a split brief says which earlier goals each goal needs. A failed goal is
  tried again one power tier higher (`--retries N`, default 1); if it still fails, the goals that need it are
  marked **blocked** and skipped, independent ones go on, and you get a notification. **Retry** (`orch retry ID`)
  puts it back with what it blocked. New `retry` and `blocked` events; the queue shows each goal's dependencies.
- **Big briefs**: `orch split "<brief>"` (or `--brief-file`, `--start`) and a **Big brief** box per repo: the
  architect splits a long brief into goals in build order, you edit the list and queue it, or queue it and start
  the loop. The brief is kept in `.orchestrator/spec.md` and read by every goal's architect, and when the queue
  runs dry a coverage check queues what is still missing (at most twice; `--no-coverage`). `orch new` uses the
  same splitter, takes `--start`, and queues up to 30 goals. New `split_proposal` and `coverage` events.
- **+ New project** in the UI: pick a parent folder and a name, paste the spec, optionally a setup command, a
  budget and **Start building right away**; the new project opens in its own tab.
- **New projects**: `orch new DIR "<spec>"` (or `--spec-file`) creates a git repo with `SPEC.md`, uses the spec as
  the project brief, and queues the architect's goals (scaffold first) with suggested checks; run `orch loop`
  there to build it.
- **Dependency setup**: `"setup": "npm install"` in the config (or `orch new --setup`) is run by orch before the
  checks whenever a manifest or lock file changed; the folders it creates stay out of git. Agents still never
  install anything.
- Eval case `greenfield-inventory`: an empty repo, a scaffold goal and a feature goal.
- **Notifications** (**Notify** in the header): a desktop notification when a goal passes or fails, a plan
  waits for approval, or a run waits for the usage limit or your cap, while the window is not in front. The
  desktop app uses the Tauri notification plugin, browser mode the browser's notifications.
- **Plan approval** (`--approve-plan`, **Approve plans** in the run settings): after planning, the run waits for
  you to build the plan, edit it, or send it back to the architect with a reason. The run panel shows the plan
  with those three buttons; in a terminal, `orch approve [--reject "why"] [--plan-stdin]`. New `approval_wait`
  and `approval` events.
- **A branch and a pull request per goal** (`--branch`, `--pr`; **Branch per goal** and **Open pull request** in
  the run settings): each goal runs on its own `orch/<id>-<slug>` branch and orch switches back afterwards, so
  your branch never changes. With `--pr`, a passed goal is pushed and a pull request opened with `gh`; a
  missing remote or `gh` is reported without failing the goal. New `goal_branch` and `pr` events.
- **Diff critic** (`--diff-critic`, **Diff critic** in the run settings): the critic also reviews each round's
  change against the goal, next to QA; a rejection fails the round.
- **Review lens** (`--review`, **Review lens**): a read-only reviewer checks each round's change for bugs and
  security problems, the new built-in `reviewer` or your own agents (`--reviewers security-reviewer,...`).
  Both diff reviews are skipped when a check already failed, are off by default, and count toward the budget.
  New `review` event; eval configs `+diffcritic` and `+review`.
- **Tidy notes**: when `.orchestrator/notes.md` passes 5,000 characters, one cheap call merges duplicate
  lessons and drops ones that no longer apply, instead of only cutting the oldest. New `notes_tidy` event.
- **Share what was learned**: `orch share` (**Share to CLAUDE.md**) writes the brief and lasting lessons as a
  section of the repo's `CLAUDE.md` and commits it on an `orchestrator/claude-md-*` branch for you to review
  and merge; your working tree is untouched. Sharing again replaces the section. New `share_start` /
  `share_end` events.
- **Session resume for fix rounds**: when a round fails, the next round's implementer tasks continue the same
  agent's session from that round (on the same files) instead of starting cold, so they keep what they read
  and did. After a stuck round they start fresh; if a session is gone they start cold. A phantom completion's
  retry is told, in the same session, which files did not change. The run panel marks resumed tasks.
  `--no-resume` or `"resume": false` turns it off; eval config suffix `+noresume`. Not measured yet.

### Changed

- Checks are read again every round (after the build), so checks from a package.json the agents just wrote run
  in the same round.
- Development: ESLint, Prettier, rustfmt and clippy run in CI (`npm run lint`, `npm run format:check`);
  the code was formatted once (that commit is in `.git-blame-ignore-revs`).
- Windows: `claude` is started without cmd.exe. orch finds it on PATH once: the native `claude.exe` runs
  directly, and npm's `claude.cmd` is unwrapped to node and the script it starts. This removes cmd.exe's
  quoting rules from every agent call (a `CLAUDE_BIN` path with `&`, `%` or `^` works) and Node's `DEP0190`
  warning. The current directory is no longer searched, so a target repo cannot plant a `claude.cmd`.
  A shim orch cannot read still goes through cmd.exe, and `orch doctor` says so.

### Fixed

- A goal cut short by the usage limit started over after the reset, redoing (and paying for) the work it had
  already committed. The next attempt now brings that work back from where it was parked and tells the
  architect, which plans only what remains. New `resumed` event.
- A goal stopped because the queue's budget (`--max-cost-total`, **Budget $**) ran out was marked failed, which
  now also blocked every goal that needs it. It stays pending with a note instead, the loop stops, and a run
  with more budget carries on. A goal over its own `--max-cost` still fails.
- `--branch` with a brief: each goal branched from the starting branch, so later goals never saw the earlier
  goals' work. A brief's goals now share one branch, `orch/brief-<id>`; a failed goal is parked instead of
  staying under the next ones, and `--pr` opens one pull request for the brief that grows with each goal.

## [0.3.0] - 2026-11-13

Reliability and memory: the orchestrator learns a repo (project brief, notes between goals, `orch learn`),
plans get an optional critic, fix rounds build on the previous round, and running it unattended is safer
(a run lock per repo, safe queue edits, plan path checks, retries, a loop budget, a protected browser
server). Relicensed under GPL-3.0-only.

### Added

- **Retry of transient errors**: an agent call that fails with an API overload, a 5xx or 429 API error or a
  dropped connection is retried once after 15 s. The usage limit, the budget and timeouts are never retried.
- **Files outside the plan**: files changed outside every task's file list are reported to QA (and shown in
  the run panel); with `--strict-files` (config `strictFiles`) they fail the round. New `unowned` event.
- **Loop budget**: `--max-cost-total USD` (config `maxCostTotal`) caps a whole `loop` run; each goal gets at
  most what is left and the loop stops before the next goal when it is used up (`loop_stop`, reason `budget`).
- Tests: scenarios for phantom completion, a failed foundation task, retries, files outside the plan and the
  loop budget, and unit tests for orch.ts's parsing and validation helpers (`test/unit.test.mjs`).
- Evals: **series cases** (`tickets-series`, `api-series`): three goals in a row on one repo, graded at the
  end, to measure the project brief and notes; runner configs `+nomem` (`--no-brief --no-notes`) and
  `+critic`, combinable with a tier and `+fast`.
- **Stop after this goal** for queue loops: `orch stop-after` or a button in the UI while a queue runs;
  the current goal finishes and the rest stay pending.
- **Project brief**: the architect writes `.orchestrator/brief.md` (stack, layout, conventions,
  commands) on the first run; later rounds, later goals and the fast path's agent reuse it instead of
  re-reading the repo. `--no-brief` or `"brief": false` turns it off.
- **Context between rounds**: a fix round's architect sees what the previous round planned, how each
  task ended and the diff since the checkpoint, not only the failure messages.
- **Per-task escalation**: a stuck round where some tasks failed and others completed moves only the
  failing tasks' agents up a tier (shown in the run panel); otherwise the whole round moves up as before.
- **Memory between goals**: `.orchestrator/notes.md` collects QA's notes, the first failures of goals
  that needed several rounds and what failed goals left unresolved; the architect reads it before
  planning. `--no-notes` or `"notes": false` turns it off.
- **Plan critic** (off by default): `--critic`, `"critic": true` or **Plan critic** in the run settings.
  A built-in read-only `critic` agent reviews each plan before building; a rejection goes back to the
  architect once. The run panel shows its verdict. New `critic` event.

- **Learn repo**: `orch learn` (and a **Learn repo** button) studies the repo in one read-only call and
  writes the project brief up front. Implementers and QA now get the brief and recent notes too, not only
  the architect. The brief records the commit it describes; after 20 or more changed files the next goal's
  architect checks and corrects it. New `learn_start` / `learn_end` events; the cost counts toward the
  daily budget.

These are not measured by the evals yet (the current cases pass in round 1).

### Changed

- **License: GPL-3.0-only** (was MIT). Versions up to and including 0.2.0 remain available under MIT.

### Fixed

- Two orch processes could run in the same repo (for example a CLI `loop` next to the UI) and overwrite
  each other's work. A run lock (`.orchestrator/run.lock`) now allows one at a time; a lock left by a
  crashed or killed process is taken over automatically.
- Goals added while a loop was running could be lost (both read and rewrote `queue.json`). Queue edits now
  happen under a short lock, and the browser server adds goals through `orch add`.
- State files (`queue.json`, `last-run.json`, `brief.md`, `notes.md`) are written atomically, and a damaged
  `queue.json` is reported instead of being replaced with an empty queue.
- Plans are checked as untrusted input: file paths outside the repo (absolute, `..`, drive or UNC paths, or
  through a symlink or junction), inside `.git/` or `.orchestrator/`, and oversized plans are rejected with
  the task and file named.

### Security

- The browser-mode server could be driven by any web page you visited (it accepted every request on
  `localhost:4317`), for example to start runs on your Claude account. It now refuses requests whose
  `Host` or `Origin` is not local (this also stops DNS rebinding) and requires a per-process session
  token on every `/api` call; the UI fetches it automatically. The desktop app was not affected.

## [0.2.0] - 2026-11-12

Several repos at once, shared limits across them, control over cost (daily budget, usage caps, plugins
for agents) and safer git and budget handling.

### Added

- Model selection per role (architect, implementers, heavy tasks, QA, fast-path agent) and per agent:
  `--model architect=opus,impl=haiku,be=<model id>`, `"models"` in `.orchestrator/config.json`, and a
  **Models** section in the UI. Aliases step up with the tier when a round gets stuck; full IDs stay.
- **When the usage limit is hit** setting: `--on-limit wait|stop`, `"onLimit"` in config, and a UI
  choice. `wait` (default) now applies to `orch run` too: the interrupted work is set aside and the
  goal is retried after the reset.
- UI: Fast path checkbox; the run panel shows the models used per round.
- App icon for the desktop app and the browser UI.
- Eval runner: `--orch-model` passes a model spec to every orch run.
- **Several repos at once**: one tab per repo in the browser UI and the desktop app, each with its own
  goal, queue, settings and log and a status dot; a global **Parallel** limit (default 2) with a start
  queue; open repos are remembered (`~/.yaaiorch/ui.json`, `<app config>/repos.json`).
- **Shared usage limit** across repos: when one repo hits it, new runs in every repo wait for the
  reset, with one banner and a **Try now** button.
- **Daily budget** across repos (**Daily $**): counts every agent call's cost, caps each run's
  `--max-cost` to what is left, holds new runs and stops a queue before its next goal when used up;
  the day's total survives restarts. A waiting repo shows why it waits.
- **Overview** tab (two or more repos): one row per repo with phase, goal, round, tasks, cost and
  queue, and Open / Stop buttons.
- **Usage caps in percent**: the header shows the Claude subscription's 5-hour and weekly usage, and
  **Limits** has "Pause at 5h %" and "Pause at week %" (CLI: `--usage-cap 5h=80,week=90`, config
  `usageCap`). At a cap, new runs wait and running goals pause before their next agent call until the
  window resets (or stop, with `--on-limit stop`). New `usage` event.
- **Plugins for agents**: agents load your Claude Code plugins and hooks, which add context to every
  call. A **Plugins** section per repo lists them with the tokens each adds and has a switch per plugin,
  one for all and one for hooks. CLI: `orch plugins [--details]`, `--plugins off`,
  `--disable-plugins ID,ID`, `--no-hooks`, config `plugins`. Claude Code itself is unchanged.

### Changed

- Agents run with `--output-format stream-json --verbose` (to read the usage windows); the final result
  is parsed as before.
- `orch run` waits for the usage-limit reset by default instead of exiting with code 3; use
  `--on-limit stop` for the old behaviour (the eval runner does).

### Fixed

- Round commits failed when the target repo's `.gitignore` lists `.orchestrator/`: the work stayed
  staged, the goal still passed, and the next run refused the dirty tree.
- A passed goal no longer deletes its checkpoint when the final commit fails (for example a rejecting
  pre-commit hook): the checkpoint and the rollback offer stay, and the run says what is uncommitted.
  `orch rollback` and parking failed work skip commit hooks, since those commits only land on
  `orchestrator/*` side branches, so recovery cannot be blocked.
- `--max-cost` could be overspent by parallel agents: each build agent got the whole remaining budget.
  Now every call reserves its share before it starts (parallel build tasks split what is left equally)
  and releases it when it ends, also on failure or timeout.
- A repo paused at your usage cap no longer says "waiting for the usage limit" in its tab and the
  overview: it says "paused at your usage cap".

## [0.1.0] - 2026-11-12

First public release.

### Orchestrator (`orch.ts`)

- Loop: architect plan → foundation tasks in order → build tasks in parallel → the repo's checks →
  QA verdicts, repeated with the failures until QA passes or max rounds is reached.
- Commands: `run`, `add`, `loop`, `status`, `agents`, `doctor`, `rollback`, `prune`.
- Power tiers `economy`, `balanced`, `heavy`, `max` mapping roles to models.
- Built-in `architect`, `fe`, `be` and `qa` agents; user and project agents are discovered and
  override them. Reply formats are appended to every prompt.
- Plan validation (agents, phases, owned files, normalized paths) with one retry on a rejected plan.
- Phantom-completion check: a task that claims success without changing its files is re-run.
- The orchestrator runs the repo's checks itself (`.orchestrator/config.json` or `package.json`
  scripts); a failed check fails the round regardless of QA.
- Git: refuses a dirty tree, checkpoint branch per goal, a commit per round, checkpoint deleted on
  pass, failed loop goals parked on `orchestrator/failed-*`; `rollback` keeps discarded work on
  `orchestrator/discarded-*`; `prune` removes old branches.
- Limits: per-agent timeout that kills the process tree, budget per goal (`--max-cost`), stuck
  detection that moves up a tier and then stops.
- Least privilege: architect and QA run read-only (`default` permission mode, edit tools denied);
  implementers get `acceptEdits` plus an allow-list for the check commands.
- Usage limit: detected with its reset time; the goal stops with exit code 3, `loop` requeues it and
  waits for the reset.
- Structured `@@ORCH@@` event stream for UIs, including costs per task, round and goal.

### UI (`orch-ui/`)

- React UI with live task cards, check badges, costs, power tier per round and stuck notes.
- Browser mode (`server.ts`, HTTP + SSE) and a Tauri v2 desktop app with a repo picker.
- Doctor banner, rollback offer with confirmation, budget field, Stop with stopped-run detection.

### Evals (`evals/`)

- 10 cases over three dependency-free fixtures (Node library, Node API, Python package), graded by
  hidden tests the agents never see, each with a reference solution.
- Runner with per-tier and per-case tables, false-pass count, `--reference` self-check,
  `--resume` and `--wait-on-limit`.

### Testing

- Fake `claude` (`test/fake-claude/`) and 19 end-to-end scenario tests (`npm test` in `orch-ui`),
  run in CI on Linux and Windows, plus the desktop backend's spawn test against the fake.
- Eval suite grown to 21 cases on five fixtures (Node library, Node API, Node shop, layered Node
  ticket service, Python, Go), including 4 long-horizon cases.
- Single-agent control group in the eval runner (`--single <models>`), and `+fast` tier labels.

### Experimental

- `--fast`: round 1 is one generalist `dev` agent judged by the repo's checks; the full loop runs
  only if that fails. Not yet measured with real models.

### Fixed

- Windows: a `CLAUDE_BIN` path containing spaces (for example under `C:\Program Files`) broke every
  agent call and `orch doctor`, because cmd.exe received it unquoted.

### Known limitations

- Installers are not code-signed: Windows SmartScreen and macOS Gatekeeper will warn.
- The desktop app needs Node.js 20+ on PATH and Claude Code installed and logged in.
- On the eval cases so far, a single `claude -p` call matches the loop's pass rate at similar or lower
  cost; the loop's advantages today are unattended safety (checks, rollback, budgets, usage-limit
  waiting). See TODO.md for the measurements.

[Unreleased]: https://github.com/alyn3d/yaaiorch/compare/v0.7.10...HEAD
[0.7.10]: https://github.com/alyn3d/yaaiorch/compare/v0.7.9...v0.7.10
[0.7.9]: https://github.com/alyn3d/yaaiorch/compare/v0.7.8...v0.7.9
[0.7.8]: https://github.com/alyn3d/yaaiorch/compare/v0.7.7...v0.7.8
[0.7.7]: https://github.com/alyn3d/yaaiorch/compare/v0.7.6...v0.7.7
[0.7.6]: https://github.com/alyn3d/yaaiorch/compare/v0.7.5...v0.7.6
[0.7.5]: https://github.com/alyn3d/yaaiorch/compare/v0.7.4...v0.7.5
[0.7.4]: https://github.com/alyn3d/yaaiorch/compare/v0.7.3...v0.7.4
[0.7.3]: https://github.com/alyn3d/yaaiorch/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/alyn3d/yaaiorch/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/alyn3d/yaaiorch/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/alyn3d/yaaiorch/compare/v0.6.7...v0.7.0
[0.6.7]: https://github.com/alyn3d/yaaiorch/compare/v0.6.6...v0.6.7
[0.6.6]: https://github.com/alyn3d/yaaiorch/compare/v0.6.5...v0.6.6
[0.6.5]: https://github.com/alyn3d/yaaiorch/compare/v0.6.4...v0.6.5
[0.6.4]: https://github.com/alyn3d/yaaiorch/compare/v0.6.3...v0.6.4
[0.6.3]: https://github.com/alyn3d/yaaiorch/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/alyn3d/yaaiorch/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/alyn3d/yaaiorch/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/alyn3d/yaaiorch/compare/v0.5.6...v0.6.0
[0.5.6]: https://github.com/alyn3d/yaaiorch/compare/v0.5.5...v0.5.6
[0.5.5]: https://github.com/alyn3d/yaaiorch/compare/v0.5.4...v0.5.5
[0.5.4]: https://github.com/alyn3d/yaaiorch/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/alyn3d/yaaiorch/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/alyn3d/yaaiorch/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/alyn3d/yaaiorch/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/alyn3d/yaaiorch/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/alyn3d/yaaiorch/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/alyn3d/yaaiorch/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/alyn3d/yaaiorch/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/alyn3d/yaaiorch/releases/tag/v0.1.0
