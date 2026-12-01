// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useState } from "react";
import type { Proposal, TaskProgress } from "./useOrch";
import { GoalInput } from "./GoalInput";

/** The Check tasks button's tooltip (also on the repo's More menu). */
export const CHECK_TASKS_TIP =
  "Check tasks\nRead-only: the architect finds the repo's task list, roadmap or backlog (TODO.md, ROADMAP.md, BACKLOG.md, docs), " +
  "checks each item against the code (done, partial, open) and proposes the next goals from the first milestone with open " +
  "items. Items only you can settle (a provider, a price, a design choice) come back as questions, never as goals. They " +
  "open here for you to edit, then queue; nothing is queued by itself. One agent call at this power tier.";

/**
 * Where the task list stands (Check tasks): a count per status, and each item with what the architect found, under its
 * milestone; items that need the owner show their question (and open the list).
 */
function TaskReport({ progress, file }: { progress: TaskProgress[]; file?: string }) {
  const count = (s: TaskProgress["status"]) => progress.filter((p) => p.status === s).length;
  const badge = { done: "done", partial: "", open: "", "needs-you": "warn" } as const;
  const asks = count("needs-you");
  return (
    <details className="tasks-check" open={asks > 0 || undefined}>
      <summary>
        {file || "Task list"}: {count("done")} done · {count("partial")} partial · {count("open")} open
        {asks > 0 && ` · ${asks} need${asks === 1 ? "s" : ""} you`}
      </summary>
      <ul>
        {progress.map((p, i) => (
          <li key={i}>
            {p.milestone && p.milestone !== progress[i - 1]?.milestone && <strong className="milestone">{p.milestone}</strong>}
            <span className={`badge ${badge[p.status]}`}>{p.status === "needs-you" ? "needs you" : p.status}</span> <span className="goal">{p.item}</span>
            {p.question ? <span className="question"> {p.question}</span> : p.note && <span className="muted"> {p.note}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * A goal being edited: `key` stays the same through edits and moves; `after` holds the keys of goals it needs; `item`:
 * the task-list item it came from (a proposal from the task list), so it is never queued twice.
 */
type Draft = { key: number; goal: string; after: number[]; item?: string };
let nextKey = 1;

const draftKey = (repo: string) => `yaaiorch.brief:${repo}`;
const loadDraft = (repo: string) => {
  try {
    return localStorage.getItem(draftKey(repo)) ?? "";
  } catch {
    return "";
  }
};

/**
 * A big brief: the architect splits it into goals (`orch split --propose`), you edit the list, then queue it, or queue
 * it and start the loop. The brief is kept in .orchestrator/spec.md for every goal's architect and a coverage check.
 * Goals proposed from the repo's task list (Learn and propose goals, a "what's next?" goal) are edited here too, and
 * queued as plain goals, without the brief.
 */
export function BriefBox({
  repo,
  busy,
  disabled,
  proposal,
  call,
  opts,
}: {
  repo: string;
  busy: boolean;
  disabled: boolean;
  proposal?: Proposal;
  call: (path: string, body?: Record<string, unknown>) => Promise<boolean>;
  opts: Record<string, unknown>;
}) {
  const [brief, setBrief] = useState(() => loadDraft(repo));
  const [goals, setGoals] = useState<Draft[]>([]);
  const [shownAt, setShownAt] = useState<number | null>(null);
  /** The list being edited came from the task list, not from the brief. */
  const [fromTasks, setFromTasks] = useState(false);
  /** The task-list report that was put away (by Discard or by queueing its goals). */
  const [doneAt, setDoneAt] = useState<number | null>(null);
  const report = proposal?.progress?.length && proposal.at === shownAt && proposal.at !== doneAt ? proposal : undefined;
  const [working, setWorking] = useState(false);

  // A new proposal from the architect replaces the list being edited.
  useEffect(() => {
    if (proposal && proposal.at !== shownAt) {
      const keys = proposal.goals.map(() => nextKey++);
      // `after` from orch: 1-based positions of the goals each one needs.
      setGoals(
        proposal.goals.map((goal, i) => ({
          key: keys[i],
          goal,
          after: (proposal.after?.[i] ?? []).map((p) => keys[p - 1]).filter(Boolean),
          ...(proposal.keys?.[i] ? { item: proposal.keys[i] } : {}),
        })),
      );
      setFromTasks(proposal.source === "tasks");
      setShownAt(proposal.at);
    }
  }, [proposal, shownAt]);

  const save = (text: string) => {
    setBrief(text);
    try {
      localStorage.setItem(draftKey(repo), text);
    } catch {
      /* storage blocked: the draft lives until reload */
    }
  };
  const edit = (i: number, text: string) => setGoals(goals.map((g, j) => (j === i ? { ...g, goal: text } : g)));
  const remove = (i: number) => {
    const gone = goals[i].key;
    setGoals(goals.filter((_, j) => j !== i).map((g) => ({ ...g, after: g.after.filter((k) => k !== gone) })));
  };
  /** Positions (1-based) of the goals `g` needs that come before it in the list as it is now. */
  const needsOf = (g: Draft, list: Draft[]) => g.after.map((k) => list.findIndex((x) => x.key === k) + 1).filter((p) => p > 0 && p < list.indexOf(g) + 1);
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= goals.length) return;
    const next = [...goals];
    [next[i], next[j]] = [next[j], next[i]];
    setGoals(next);
  };
  const kept = goals.filter((g) => g.goal.trim());
  const clean = kept.map((g) => ({ goal: g.goal.trim(), after: needsOf(g, kept), ...(fromTasks && g.item ? { key: g.item } : {}) }));
  const queue = async (start: boolean) => {
    setWorking(true);
    const ok = await call("split-accept", fromTasks ? { tasks: true, goals: clean } : { brief, goals: clean });
    if (ok) {
      setGoals([]);
      setDoneAt(shownAt);
      if (start) await call("loop", { ...opts, untilEmpty: true });
    }
    setWorking(false);
  };

  return (
    // The Big brief tab of a repo's composer (RepoView).
    <div className="brief-box">
      <p className="muted">
        Paste a whole brief or spec. The architect splits it into goals in build order; you edit the list, then queue it. Every goal's architect also reads the
        brief, and when the queue runs dry a coverage check queues what is still missing.
      </p>
      <GoalInput
        repo={repo}
        label="Big brief"
        rows={8}
        placeholder="What should be built, in as much detail as you have. @ names a file; paste or drop screenshots or mockups."
        value={brief}
        onChange={save}
      />
      <div className="row">
        <button
          disabled={busy || disabled || !brief.trim()}
          title={"Split into goals\nOne read-only architect call at this power tier; it reads the repo and proposes goals. Nothing is queued yet."}
          onClick={() => call("split", { brief, ...opts })}
        >
          Split into goals
        </button>
        <button disabled={busy || disabled} title={CHECK_TASKS_TIP} onClick={() => call("tasks", opts)}>
          Check tasks
        </button>
        {proposal && (
          <span className="muted">
            {proposal.goals.length} goals proposed{proposal.source === "tasks" ? " from the task list" : ""}
          </span>
        )}
      </div>
      {report?.progress && <TaskReport progress={report.progress} file={report.file} />}
      {report && !report.goals.length && <p className="muted">Nothing new to propose: every open item is done or already in the queue.</p>}
      {goals.length > 0 && (
        <div className="proposal">
          {fromTasks && (
            <p className="muted">
              From the repo&apos;s task list. They are queued as plain goals, without the brief above; an item already in the queue is skipped.
            </p>
          )}
          <ol>
            {goals.map((g, i) => (
              <li key={g.key}>
                <span className="num">{i + 1}.</span>
                <span className="goal">
                  <textarea rows={2} value={g.goal} onChange={(e) => edit(i, e.target.value)} />
                  {needsOf(g, goals).length > 0 && (
                    <span className="muted" title={"Depends on\nNot run if one of these fails"}>
                      after {needsOf(g, goals).join(", ")}
                    </span>
                  )}
                </span>
                <span className="moves">
                  <button title="Earlier" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button title="Later" disabled={i === goals.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <button title="Remove" onClick={() => remove(i)}>
                    ✕
                  </button>
                </span>
              </li>
            ))}
          </ol>
          <div className="row">
            <button onClick={() => setGoals([...goals, { key: nextKey++, goal: "", after: goals.map((g) => g.key) }])}>+ Add goal</button>
            <button
              onClick={() => {
                setGoals([]);
                setDoneAt(shownAt);
              }}
            >
              Discard
            </button>
            <span className="spacer" />
            <button disabled={working || !clean.length} onClick={() => queue(false)}>
              Queue {clean.length} goals
            </button>
            <button
              className="primary"
              disabled={working || busy || disabled || !clean.length}
              title={"Queue and start\nQueue them and run the queue until it is empty, with the run settings above"}
              onClick={() => queue(true)}
            >
              Queue and start
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
