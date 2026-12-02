// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import { PickMenu } from "./PickMenu";
import { GoalInput } from "./GoalInput";
import { CHECKS_GOAL, findingFix, findingHelp } from "./findingHelp";
import { ConfirmDialog } from "./ConfirmDialog";
import { openExternal } from "./links";
import { pluginOpts } from "./Plugins";
import type { Finding, Power, Profile, RunView } from "./types";
import { DiffViewer, RunPanel, TokenCount } from "./RunView";
import { BriefBox, CHECK_TASKS_TIP } from "./Brief";
import { OpenIn } from "./OpenIn";
import { AccountMenu } from "./AccountMenu";
import { LocalModelButton } from "./LocalModel";
import { MoreMenu } from "./MoreMenu";
import { RepoAvatar } from "./RepoAvatar";
import { toast } from "./Toaster";
import { CountUp } from "./CountUp";
import { elapsedText as elapsed, roundProgress, runPhase } from "./runProgress";
import {
  BookOpen,
  Eraser,
  History,
  ListChecks,
  ListOrdered,
  ListPlus,
  ListTodo,
  Play,
  Repeat,
  Share2,
  SkipForward,
  Square,
  SquareTerminal,
  X as XIcon,
} from "lucide-react";
import { briefProgress, leftText } from "./progress";
import { usd } from "./repoStatus";
import { POWER_OPTIONS, SettingsPanel, modelSpec, useRepoSettings } from "./Settings";
import { RunHistory } from "./RunHistory";
import { transport } from "./transport";
import { useFindings, type Session } from "./useOrch";

/** Everything for one repo: goal form, settings, notices, queue, run panel and log. */
/**
 * `profiles`: the Claude profiles. `onAccounts` opens the Accounts page; with it (the PC) the header has the account
 * picker, without it (a paired phone) only the account's name.
 */
/** The status bar's phase and elapsed time: the one part of the repo page that ticks every second while it runs. */
function StatusClock({ run, startedAt }: { run: RunView | null; startedAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      {run && run.status === "running" ? `${runPhase(run, now)} · ` : ""}
      {elapsed(now - startedAt)}
    </>
  );
}

const NO_PROFILES: Profile[] = [];

/**
 * Memoized: the app re-renders on every log flush of any repo, and a session that did not change keeps its object, so
 * only the repo whose run moved redraws (keep the props stable: `onAccounts` is a `useCallback` in `App`).
 */
export const RepoView = memo(function RepoView({
  session,
  hidden,
  profiles = NO_PROFILES,
  onAccounts,
}: {
  session: Session;
  hidden: boolean;
  profiles?: Profile[];
  onAccounts?: () => void;
}) {
  const { state, log, run } = session;
  const repo = state.repo;
  const goalKey = `yaaiorch.goal:${repo}`;
  const [goal, setGoalState] = useState(() => {
    try {
      return localStorage.getItem(goalKey) ?? "";
    } catch {
      return "";
    }
  });
  const setGoal = (v: string) => {
    setGoalState(v);
    try {
      if (v) localStorage.setItem(goalKey, v);
      else localStorage.removeItem(goalKey);
    } catch {
      /* storage blocked: the text lives until reload */
    }
  };
  /** The composer shows the goal box or the big brief; a new split proposal brings the brief forward. */
  const [tab, setTab] = useState<"goal" | "brief">("goal");
  const proposalAt = session.proposal?.at;
  useEffect(() => {
    if (proposalAt) setTab("brief");
  }, [proposalAt]);
  /** Live output starts closed and opens itself when a process ends with an error. */
  const [logOpen, setLogOpen] = useState(false);
  const lastLine = log.at(-1) ?? "";
  useEffect(() => {
    if (/^-- exited \((?!0\)|null\))/.test(lastLine)) setLogOpen(true);
  }, [lastLine]);
  /** The log follows new lines only while it is scrolled to the bottom, so reading older lines is not interrupted. */
  const stick = useRef(true);
  /** How far the live round is, for the line along the status bar's bottom. */
  const roundDone = state.running && run ? roundProgress(run) : null;
  /** The Goal / Big brief underline slides to the selected tab: its place and width, measured from the tab. */
  const tabsRef = useRef<HTMLDivElement>(null);
  const [underline, setUnderline] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const active = tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (active) setUnderline({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [tab, hidden, session.proposal?.goals.length]);
  const [settings, setSettings, settingsError] = useRepoSettings(repo);
  const { power, maxRounds, maxCost, queueBudget } = settings;
  /** A GitHub label to import issues with; Loop (watch) keeps pulling new ones in. */
  const [label, setLabel] = useState(() => {
    try {
      return localStorage.getItem(`yaaiorch.intake:${repo}`) ?? "";
    } catch {
      return "";
    }
  });
  const saveLabel = (v: string) => {
    setLabel(v);
    try {
      localStorage.setItem(`yaaiorch.intake:${repo}`, v);
    } catch {
      /* storage blocked */
    }
  };
  const [dryRun, setDryRun] = useState(false);
  const [confirmRollback, setConfirmRollback] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  const call = useCallback(
    async (path: string, body: Record<string, unknown> = {}) => {
      try {
        await transport.call(path, { ...body, repo });
        return true;
      } catch (e) {
        toast.error((e as Error).message);
        return false;
      }
    },
    [repo],
  );
  // Stable handlers, so the memoised run panel skips the renders a log flush causes.
  const runHandlers = useMemo(
    () => ({
      onAnswer: (b: Record<string, unknown>) => call("approve", b),
      onQuestionAnswer: (b: Record<string, unknown>) => call("answer", b),
      onCommandDecide: (b: Record<string, unknown>) => call("decide-command", b),
    }),
    [call],
  );
  /** The log as one text, built only while Live output is open (and once per change, not per render). */
  const logText = useMemo(() => (logOpen && !hidden ? log.join("\n") : ""), [log, logOpen, hidden]);

  useEffect(() => {
    const el = logRef.current;
    if (el && !hidden && logOpen && stick.current) el.scrollTop = el.scrollHeight;
  }, [log, hidden, logOpen]);

  // A group run holds this repo (its events show here): its own starts are refused until the group is done.
  const busy = !!state.running || !!state.queued || !!state.inGroup;
  /** Bumped after a finding's fix, so the doctor runs again and the fixed finding goes away. */
  const [recheck, setRecheck] = useState(0);
  const findings = useFindings(repo, busy, settings.pr, recheck);
  const [confirmInitGit, setConfirmInitGit] = useState(false);
  const [fixing, setFixing] = useState(false);
  const fix = async (action: () => Promise<unknown>, done: string) => {
    setFixing(true);
    try {
      await action();
      toast.success(done);
      setRecheck((n) => n + 1);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setFixing(false);
    }
  };
  /** A finding's one-click fix (findingFix). Logging in, Git and install pages are for the PC only. */
  const fixButton = (f: Finding) => {
    const x = findingFix(f);
    if (!x || (x.kind !== "checks" && !onAccounts)) return null;
    if (x.kind === "link")
      return (
        <a className="finding-fix" href={x.url} target="_blank" rel="noreferrer" onClick={(e) => openExternal(e, x.url)}>
          {x.label}
        </a>
      );
    const run =
      x.kind === "login"
        ? () => fix(() => transport.profileLogin(state.profile ?? null), "A login window opened: finish there, then this check clears.")
        : x.kind === "init-git"
          ? () => setConfirmInitGit(true)
          : () => fix(() => transport.call("add", { repo, goal: CHECKS_GOAL }), "Added a goal to the queue that sets up checks: run it from the queue.");
    return (
      <button className="ghost finding-fix" disabled={fixing || busy} onClick={() => void run()}>
        {x.label}
      </button>
    );
  };
  // An empty or out-of-range field must not reach orch.ts as 0 or NaN.
  const cap = Number(maxCost);
  const models = modelSpec(settings);
  const opts = {
    power,
    maxRounds: Math.min(20, Math.max(1, Math.round(maxRounds) || 1)),
    dryRun,
    maxCost: cap > 0 ? cap : undefined,
    models: models.spec,
    onLimit: settings.onLimit,
    fast: settings.fast,
    critic: settings.critic,
    diffCritic: settings.diffCritic,
    review: settings.review,
    reviewers: settings.reviewers || undefined,
    branch: settings.branch || settings.pr,
    worktrees: settings.worktrees,
    pr: settings.pr,
    approvePlan: settings.approvePlan,
    ask: settings.ask,
    commands: settings.commands,
    autoCommands: settings.commands && settings.autoCommands,
    plugins: pluginOpts(settings.plugins),
  };
  const badSettings = !!models.error;
  const total = Number(queueBudget);
  const loopOpts = { ...opts, maxCostTotal: total > 0 ? total : undefined, ...(settings.refill > 0 ? { refill: settings.refill } : {}) };
  const labelOk = /^[\w .:/-]{1,50}$/.test(label.trim());
  const progress = briefProgress(state.queue);
  const rounds = state.lastRun?.state ?? [];
  // last-run.json names the checkpoint only while that branch exists, so this survives restarts.
  const checkpoint = busy ? undefined : state.lastRun?.checkpoint;
  const problems = findings.filter((f) => f.level !== "ok");
  useEffect(() => setConfirmRollback(false), [checkpoint]);

  const enabled = [
    settings.fast && "fast path",
    settings.critic && "plan critic",
    settings.diffCritic && "diff critic",
    settings.review && "review lens",
    settings.approvePlan && "approve plans",
    settings.ask && "agent questions",
    settings.commands && (settings.autoCommands ? "commands via Agent M, safe ones allowed" : "commands via Agent M"),
    (settings.branch || settings.pr) && (settings.pr ? "pull request" : "branch per goal"),
    settings.worktrees && "task worktrees",
  ].filter(Boolean) as string[];
  const name = repo.split(/[\\/]/).filter(Boolean).pop() ?? repo;

  return (
    <div className="repo-view" hidden={hidden}>
      <header className="page-head">
        <div className="page-title">
          <h2 className="title-with-avatar">
            <RepoAvatar name={name} size={26} />
            {name}
          </h2>
          <button
            className="path path-copy"
            title={`${repo}\nClick to copy the path`}
            onClick={() => void navigator.clipboard?.writeText(repo).then(() => toast.success("Path copied"))}
          >
            {repo}
          </button>
        </div>
        <div className="page-actions">
          {onAccounts ? (
            <AccountMenu
              value={state.profile ?? null}
              profiles={profiles}
              disabled={busy}
              title={
                busy
                  ? "Stop this repo's run (or its group's) before changing its Claude account"
                  : "The Claude login this repo's agents use. Accounts are added and logged in on the Accounts page."
              }
              onPick={(profile) =>
                void call("repo-profile", { profile }).then(
                  (ok) =>
                    ok &&
                    toast.success(`${name} now uses the ${profile ? (profiles.find((p) => p.id === profile)?.name ?? profile) : "default"} Claude account`),
                )
              }
              onManage={onAccounts}
            />
          ) : (
            // A paired phone: which account, without the means to change it (that stays on the PC).
            <span className="account-pick" title={"Claude account\nThe Claude login this repo's agents use; it is changed on the PC."}>
              Claude <strong>{profiles.find((p) => p.id === state.profile)?.name ?? "Default"}</strong>
            </span>
          )}
          {/* Ollama lives on the PC: a paired phone does not get it (its routes are PC only). */}
          {onAccounts && <LocalModelButton repo={repo} busy={busy} />}
          <OpenIn repo={repo} />
          <MoreMenu
            label="More actions for this repo"
            items={[
              {
                label: "Learn repo",
                icon: <BookOpen size={15} strokeWidth={2} aria-hidden />,
                disabled: busy || badSettings,
                title:
                  "Read-only: the architect studies the repo and writes .orchestrator/brief.md (stack, layout, conventions, commands), which every later goal and its agents reuse. Runs at this power tier; one agent call.",
                onClick: () => void call("learn", opts),
              },
              {
                label: "Check tasks",
                icon: <ListTodo size={15} strokeWidth={2} aria-hidden />,
                disabled: busy || badSettings,
                title: CHECK_TASKS_TIP,
                onClick: () => void call("tasks", opts),
              },
              {
                label: "Share to CLAUDE.md",
                icon: <Share2 size={15} strokeWidth={2} aria-hidden />,
                disabled: busy || badSettings,
                title:
                  "Proposes what orch learned here (the project brief and lasting notes) as a section of CLAUDE.md, committed on an orchestrator/claude-md-* branch for you to review and merge. Your working tree is not touched. One agent call.",
                onClick: () => void call("share", opts),
              },
            ]}
          />
        </div>
      </header>

      {(state.running || state.queued) && (
        <section className={`run-status ${state.running ? "is-running" : "is-waiting"}`} role="status">
          <span className="run-status-dot" aria-hidden />
          <div className="run-status-text">
            {state.running ? (
              <>
                <strong>{state.running.label}</strong>
                <span className="muted">
                  <StatusClock run={run} startedAt={state.running.startedAt} />
                  {run && run.status === "running" && run.cost > 0 && (
                    <>
                      {" · "}
                      <CountUp value={run.cost} format={usd} />
                    </>
                  )}
                </span>
              </>
            ) : (
              <>
                <strong>Waiting to start</strong>
                <span className="muted">{state.waitReason ?? "free slot"}</span>
              </>
            )}
          </div>
          <span className="spacer" />
          {state.running?.label === "queue loop" && (
            <button
              title={"Stop after this goal\nLet the current goal finish, then stop the queue (pending goals stay pending)"}
              onClick={() => call("stop-after")}
            >
              <SkipForward size={15} strokeWidth={2} aria-hidden /> Stop after this goal
            </button>
          )}
          <button className="danger" onClick={() => call("stop")}>
            {state.queued && !state.running ? (
              <>
                <XIcon size={15} strokeWidth={2} aria-hidden /> Cancel
              </>
            ) : (
              <>
                <Square size={12} strokeWidth={2.5} fill="currentColor" aria-hidden /> Stop
              </>
            )}
          </button>
          {roundDone !== null && (
            <div className="run-progress" aria-hidden>
              <span style={{ transform: `scaleX(${roundDone})` }} />
            </div>
          )}
        </section>
      )}

      {problems.length > 0 && (
        <section className="callout warn">
          <div className="callout-text">
            {problems.map((f) => {
              // What it means and what to do, for someone who does not know the terms yet.
              const help = findingHelp(f);
              return (
                <p key={f.name} className={`finding ${f.level}`}>
                  <span className={`badge ${f.level === "fail" ? "failed" : "warn"}`}>{f.level}</span> <strong>{f.name}</strong> {f.detail}
                  {/* The title sits on the icon, so the tooltip opens next to it rather than over the middle of the row. */}
                  {help && (
                    <span className="finding-help" title={help} role="img" aria-label={help}>
                      <CircleHelp size={14} aria-hidden />
                    </span>
                  )}
                  {fixButton(f)}
                </p>
              );
            })}
          </div>
        </section>
      )}
      {confirmInitGit && (
        <ConfirmDialog
          title="Initialize Git here?"
          confirmLabel="Initialize Git"
          onCancel={() => setConfirmInitGit(false)}
          onConfirm={() => {
            setConfirmInitGit(false);
            void fix(() => transport.initGit(repo), "Git initialized: the folder's files are in a first commit.");
          }}
        >
          <p className="muted">
            Makes this folder a Git repository and commits the files in it as they are now, so runs get checkpoints and Roll back. A .gitignore that leaves out
            node_modules, build output and .env is added if there is none. Secrets and files over 5 MB are refused, and nothing is pushed anywhere.
          </p>
        </ConfirmDialog>
      )}

      {state.inGroup && (
        <section className="callout" role="status">
          <div className="callout-text">
            <strong>Running in group {state.inGroup}</strong>
            <span>This repo's part of the group goal shows below. Its own runs and the queue wait until the group is done; stop it from the group's page.</span>
          </div>
        </section>
      )}

      {settingsError && (
        <section className="callout warn" role="alert">
          {settingsError}
        </section>
      )}

      {checkpoint && (
        <section className="callout warn">
          <div className="callout-text">
            <span>
              The last goal ({state.lastRun?.status ?? "unfinished"}) left changes on top of <code>{checkpoint}</code>.
            </span>
            {confirmRollback && <span className="muted">Discard them? They stay on an orchestrator/discarded-* branch.</span>}
          </div>
          {confirmRollback ? (
            <div className="row">
              <button
                className="danger"
                onClick={() => {
                  setConfirmRollback(false);
                  call("rollback");
                }}
              >
                Roll back
              </button>
              <button onClick={() => setConfirmRollback(false)}>Cancel</button>
            </div>
          ) : (
            <button className="danger" onClick={() => setConfirmRollback(true)}>
              Roll back to checkpoint…
            </button>
          )}
        </section>
      )}

      <section className="card composer">
        <div className="composer-tabs" role="tablist" aria-label="What to start" ref={tabsRef}>
          {underline && <span className="tab-underline" style={{ transform: `translateX(${underline.left}px)`, width: underline.width }} aria-hidden />}
          <button role="tab" aria-selected={tab === "goal"} className={tab === "goal" ? "is-active" : ""} onClick={() => setTab("goal")}>
            Goal
          </button>
          <button
            role="tab"
            aria-selected={tab === "brief"}
            className={tab === "brief" ? "is-active" : ""}
            title={"Big brief\nSplit a whole spec into goals"}
            onClick={() => setTab("brief")}
          >
            Big brief
            {session.proposal && <span className="badge">{session.proposal.goals.length}</span>}
          </button>
        </div>
        {tab === "brief" ? (
          <BriefBox repo={repo} busy={busy} disabled={badSettings} proposal={session.proposal} call={call} opts={loopOpts} />
        ) : (
          <>
            <GoalInput
              repo={repo}
              placeholder="Describe a goal, e.g. add a login page with a /auth API. @ names a file; paste or drop a screenshot. Ctrl+Enter runs it."
              value={goal}
              onChange={setGoal}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || !goal.trim()) return;
                e.preventDefault();
                // While this repo is busy, Ctrl+Enter queues the goal instead.
                if (busy)
                  void call("add", { goal }).then((ok) => {
                    if (!ok) return;
                    setGoal("");
                    toast.success("Goal added to the queue");
                  });
                else if (!badSettings) void call("run", { goal, ...opts });
              }}
              rows={3}
            />
            <div className="composer-bar">
              <div
                className="pick-field"
                title={`Power\nHow strong (and costly) the models are. economy is cheapest and fine for small, clear goals; heavy and max use Opus for planning and QA, for big or tricky ones. A stuck goal moves up a tier by itself. hybrid builds on a model on this computer (Ollama) while Claude plans and checks; local runs every role there, free and slower. Both need a local model set for the repo ("orch local use"); a failed local round moves up to economy.`}
              >
                Power
                <PickMenu label="Power" value={power} options={POWER_OPTIONS} onPick={(v) => setSettings({ ...settings, power: v as Power })} />
              </div>
              <label
                title={`Rounds\nA round plans, builds and checks the work. When the checks or QA fail, the next round fixes what failed. The goal stops as failed after this many rounds; most goals pass in one or two.`}
              >
                Rounds
                <input type="number" min={1} max={20} value={maxRounds} onChange={(e) => setSettings({ ...settings, maxRounds: Number(e.target.value) })} />
              </label>
              <label
                title={`Max $\nA spending limit for this goal: it stops once its agent calls have cost this much (USD). Empty: no limit, only the daily budget and usage caps apply.`}
              >
                Max $
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  placeholder="none"
                  value={maxCost}
                  onChange={(e) => setSettings({ ...settings, maxCost: e.target.value })}
                />
              </label>
              <label
                className="check"
                title={`Plan only\nThe architect plans the goal and stops: you see the tasks and files it would change, nothing is built and no file changes. Cheap way to check a goal is understood.`}
              >
                <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} /> Plan only
              </label>
              <span className="spacer" />
              <button
                disabled={!goal.trim()}
                title={`Add to queue\nSave the goal for later. Process queue runs the queued goals one after another; Loop (watch) also waits for new ones.`}
                onClick={async () => {
                  if (!(await call("add", { goal }))) return;
                  setGoal("");
                  toast.success("Goal added to the queue");
                }}
              >
                <ListPlus size={15} strokeWidth={2} aria-hidden /> Add to queue
              </button>
              <button
                className="primary"
                disabled={busy || !goal.trim() || badSettings}
                title={`Run now\nStart this goal right away (Ctrl+Enter). A checkpoint is saved first, so Roll back can undo everything it changes.`}
                onClick={() => call("run", { goal, ...opts })}
              >
                <Play size={13} strokeWidth={2.5} fill="currentColor" aria-hidden /> Run now
              </button>
            </div>
          </>
        )}
        <details className="disclosure settings">
          <summary
            title={`Run settings\nHow runs work in this repo: the first fast attempt, reviews, branches and pull requests, commands agents may run, browser checks, models. The defaults suit most repos.`}
          >
            Run settings
            <span className="summary-meta">{enabled.length ? enabled.join(" · ") : "defaults"}</span>
            {badSettings && <span className="badge failed">check models</span>}
          </summary>
          <div className="disclosure-body">
            <SettingsPanel repo={repo} power={power} settings={settings} onChange={setSettings} busy={busy} />
          </div>
        </details>
      </section>

      <div className="repo-grid">
        <div className="col-main">
          {run ? (
            <RunPanel repo={repo} run={run} {...runHandlers} />
          ) : (
            <section className="card">
              <div className="card-head">
                <h3 className="title-with-icon">
                  <History size={15} strokeWidth={2} aria-hidden />
                  Last run{state.lastRun ? `: ${state.lastRun.goal.slice(0, 60)}` : ""}
                </h3>
                {state.lastRun?.status && (
                  <span className={`badge ${state.lastRun.status === "passed" ? "done" : state.lastRun.status === "running" ? "running" : "failed"}`}>
                    {state.lastRun.status}
                  </span>
                )}
                <span className="spacer" />
                {state.lastRun?.cost !== undefined && <span className="cost">${state.lastRun.cost.toFixed(2)}</span>}
                <TokenCount tokens={state.lastRun?.tokens} />
              </div>
              {rounds.length ? (
                rounds.map((r) => (
                  <div key={r.round} className="round">
                    <div className="row">
                      <strong>Round {r.round}</strong>
                      {r.power && <span className="badge">{r.power}</span>}
                      <span className={`badge ${r.passed ? "done" : "failed"}`}>{r.passed ? "Round passed" : "Round failed"}</span>
                      <span className="spacer" />
                      {r.cost !== undefined && <span className="cost">${r.cost.toFixed(2)}</span>}
                      <TokenCount tokens={r.tokens} />
                    </div>
                    <p>{r.plan}</p>
                    {r.touched.length > 0 && <p className="muted files">Touched: {r.touched.join(", ")}</p>}
                    {r.failures.length > 0 && (
                      <ul className="failures">
                        {r.failures.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    )}
                    <DiffViewer diff={r.diff} />
                  </div>
                ))
              ) : (
                <p className="empty">No run yet. Start one above, or process the queue.</p>
              )}
            </section>
          )}

          <RunHistory repo={repo} busy={busy} canRun={!badSettings} onRunAgain={(savedGoal) => call("run", { goal: savedGoal, ...opts })} />

          <details className="card output" open={logOpen} onToggle={(e) => setLogOpen((e.target as HTMLDetailsElement).open)}>
            <summary>
              <h3 className="title-with-icon">
                <SquareTerminal size={15} strokeWidth={2} aria-hidden />
                Live output
              </h3>
              <span className="muted">{log.length ? `${log.length} lines` : "empty"}</span>
              {state.running && <span className="badge running">live</span>}
            </summary>
            <pre
              ref={logRef}
              className="log"
              tabIndex={0}
              aria-label="Live output"
              onScroll={(e) => {
                const el = e.currentTarget;
                stick.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
              }}
            >
              {logText || (log.length ? "" : "No output yet")}
            </pre>
            <div className="row log-actions">
              <span className="spacer" />
              <button className="ghost" disabled={!log.length} onClick={() => call("clear-log")}>
                <Eraser size={15} strokeWidth={2} aria-hidden /> Clear
              </button>
            </div>
          </details>
        </div>

        <div className="col-side">
          <section className="card queue-card">
            <div className="card-head">
              <h3 className="title-with-icon">
                <ListOrdered size={15} strokeWidth={2} aria-hidden />
                Queue
              </h3>
              {state.queue.length > 0 && <span className="count">{state.queue.filter((i) => i.status === "pending").length} pending</span>}
            </div>
            <div className="queue-actions">
              {/* "Plan only" would leave each goal pending and replan it forever, so the loop refuses it. */}
              <button
                className="primary"
                disabled={busy || dryRun || badSettings}
                title={
                  dryRun
                    ? "Process queue\nUntick Plan only to process the queue."
                    : `Process queue\nRun the pending goals one after another, in order, until the queue is empty; then stop.`
                }
                onClick={() => call("loop", { ...loopOpts, untilEmpty: true })}
              >
                <ListChecks size={15} strokeWidth={2} aria-hidden /> Process queue
              </button>
              <button
                disabled={busy || dryRun || badSettings}
                title={
                  dryRun
                    ? "Loop (watch)\nUntick Plan only to process the queue."
                    : labelOk
                      ? `Loop (watch)\nKeeps running, and pulls new issues labelled "${label.trim()}" in`
                      : `Loop (watch)\nLike Process queue, but keeps running when the queue is empty and starts goals added later. Stop it with Stop.`
                }
                onClick={() => call("loop", { ...loopOpts, intakeLabel: labelOk ? label.trim() : undefined })}
              >
                <Repeat size={15} strokeWidth={2} aria-hidden /> Loop (watch)
              </button>
              <label
                title={
                  "Budget $\nA budget for all the goals the queue runs together (Process queue, Loop, Queue and start); it stops before the next goal once spent. Each goal's own Max $ still applies. Empty: no limit."
                }
              >
                Budget $
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="none"
                  value={queueBudget}
                  onChange={(e) => setSettings({ ...settings, queueBudget: e.target.value })}
                />
              </label>
              <label
                title={
                  "Refill from tasks\nWhen the queue runs dry, Process queue and Loop check the repo's task list (as Check tasks) and queue this many of its next goals without asking, again once another goal is done. A goal that passes ticks its item off. Refilling stops when nothing is new, the budget is spent, or every goal of the last two refills failed. Needs Budget $ or a daily budget. Off: 0."
                }
              >
                Refill
                <select value={settings.refill} onChange={(e) => setSettings({ ...settings, refill: Number(e.target.value) })}>
                  {[0, 1, 2, 3, 5, 10].map((n) => (
                    <option key={n} value={n}>
                      {n ? `${n} goal${n === 1 ? "" : "s"}` : "off"}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <details className="intake-box" open={!!label.trim() || undefined}>
              <summary>GitHub issues</summary>
              <div className="queue-actions intake">
                <label
                  title={
                    "Issues label\nOpen GitHub issues with this label become goals (needs gh, logged in). Anyone who can set the label can direct the agents, so use one only people you trust can set. Loop (watch) keeps pulling new ones in."
                  }
                >
                  Issues label
                  <input placeholder="e.g. orch" value={label} onChange={(e) => saveLabel(e.target.value)} />
                </label>
                <button
                  disabled={!labelOk}
                  title={"Import issues\nQueue the open issues with this label (each once)"}
                  onClick={() => call("intake", { github: label.trim() })}
                >
                  Import issues
                </button>
              </div>
            </details>
            {progress && (
              <div className="progress" title={"Brief progress\nThe goals of the latest brief"}>
                <div className="bar" aria-hidden>
                  <span className="done" style={{ width: `${(100 * progress.done) / progress.total}%` }} />
                  <span className="failed" style={{ width: `${(100 * (progress.failed + progress.blocked)) / progress.total}%` }} />
                </div>
                <p>
                  <strong>
                    {progress.done} of {progress.total} goals done
                  </strong>
                  {progress.failed > 0 && <> · {progress.failed} failed</>}
                  {progress.blocked > 0 && <> · {progress.blocked} blocked</>} · {usd(progress.cost)} spent
                  {progress.secondsLeft !== undefined && progress.done + progress.failed + progress.blocked < progress.total && (
                    <> · {leftText(progress.secondsLeft)}</>
                  )}
                  {progress.running && <span className="muted"> · now #{progress.running.id}</span>}
                </p>
              </div>
            )}
            {state.queue.length ? (
              <ul className="queue">
                {state.queue.map((i) => {
                  const samePriority = state.queue.filter((candidate) => candidate.status === "pending" && (candidate.priority ?? 3) === (i.priority ?? 3));
                  const position = samePriority.findIndex((candidate) => candidate.id === i.id);
                  return (
                    <li key={i.id} className={`queue-item ${i.status}`}>
                      <span className={`badge ${i.status === "blocked" ? "warn" : i.status}`}>{i.status}</span>
                      <div className="queue-body">
                        <p className="queue-goal">
                          <span className="queue-id">#{i.id}</span> {i.goal}
                        </p>
                        {(i.after?.length || i.issue || (i.priority && i.priority !== 3)) && (
                          <p className="queue-meta">
                            {i.after?.length ? <span>after {i.after.map((d) => `#${d}`).join(", ")}</span> : null}
                            {i.issue ? <span>issue #{i.issue}</span> : null}
                            {i.priority && i.priority !== 3 ? <span title={"Priority\nFrom the issue's labels: p1 runs first"}>p{i.priority}</span> : null}
                          </p>
                        )}
                        {i.note && <p className="note">{i.note}</p>}
                      </div>
                      {i.status === "pending" && (
                        <div className="queue-move">
                          <button
                            className="small"
                            disabled={position <= 0}
                            title={"Up\nMove earlier among goals with the same priority"}
                            onClick={() => call("move", { id: i.id, direction: "up" })}
                          >
                            Up
                          </button>
                          <button
                            className="small"
                            disabled={position < 0 || position >= samePriority.length - 1}
                            title={"Down\nMove later among goals with the same priority"}
                            onClick={() => call("move", { id: i.id, direction: "down" })}
                          >
                            Down
                          </button>
                        </div>
                      )}
                      {(i.status === "failed" || i.status === "blocked") && (
                        <button
                          className="small"
                          title={"Retry\nPut it back in the queue, with the goals it blocked (after you fixed what stopped it)"}
                          onClick={() => call("retry", { id: i.id })}
                        >
                          Retry
                        </button>
                      )}
                      {i.status !== "running" && (
                        <button
                          className="small ghost queue-remove"
                          title={
                            "Remove\nTake this goal out of the queue. Goals that waited on it no longer do. If it came from the task list or an issue, intake and Refill will not queue it again."
                          }
                          aria-label={`Remove goal #${i.id}`}
                          onClick={() => call("remove", { id: i.id })}
                        >
                          <XIcon size={14} strokeWidth={2} aria-hidden />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="empty">The queue is empty. Add a goal above, split a big brief, or import issues.</p>
            )}
            {state.removed && state.removed.length > 0 && (
              <details className="removed-box">
                <summary>Removed ({state.removed.length})</summary>
                <ul className="removed-list">
                  {state.removed.map((r) => (
                    <li key={r.id}>
                      <span className="queue-goal">
                        <span className="queue-id">#{r.id}</span> {r.goal.split("\n")[0]}
                      </span>
                      <button
                        className="small"
                        title={
                          "Restore\nPut it back at the end of the queue, pending. If it came from the task list or an issue, Check tasks, Refill and intake see it again."
                        }
                        onClick={() => call("restore", { id: r.id })}
                      >
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </div>
      </div>
    </div>
  );
});
