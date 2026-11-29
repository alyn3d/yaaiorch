// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { ActivityKind, RoundView, RunView, TaskView } from "./types";

export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  read: "Requested a file read",
  search: "Requested a file search",
  edit: "Requested a file edit",
  command: "Requested a command",
  skill: "Requested a skill",
  web: "Requested a web tool",
  agent: "Requested a subagent",
  other: "Requested a tool",
  limit: "Activity limit reached; further requests are not shown",
};

export const isActivity = (value: unknown): value is ActivityKind => typeof value === "string" && Object.hasOwn(ACTIVITY_LABELS, value);

export function taskTimeline(tasks: TaskView[], now: number, live: boolean) {
  const rows = tasks.flatMap((task) => {
    const start = task.startedAt;
    if (start === undefined || !Number.isFinite(start)) return [];
    const recordedEnd = task.endedAt !== undefined && Number.isFinite(task.endedAt) && task.endedAt >= start ? task.endedAt : undefined;
    const running = live && task.status === "running" && recordedEnd === undefined;
    const end = recordedEnd ?? (running ? Math.max(start, now) : start);
    return [{ task, start, end, knownEnd: recordedEnd !== undefined || running, running }];
  });
  if (!rows.length) return null;
  rows.sort((a, b) => a.start - b.start || a.task.id - b.task.id);
  const start = rows[0].start;
  const end = Math.max(...rows.map((row) => row.end));
  const span = Math.max(end - start, 1);
  return {
    span: end - start,
    rows: rows.map((row) => ({ ...row, offset: row.start - start, left: ((row.start - start) / span) * 100, width: ((row.end - row.start) / span) * 100 })),
  };
}

type PhaseState = "pending" | "active" | "done" | "failed" | "attention" | "skipped" | "waiting" | "interrupted";
type Phase = { label: string; state: PhaseState };

function tasksState(tasks: TaskView[], planned: boolean, live: boolean): PhaseState {
  if (!planned) return live ? "pending" : "skipped";
  if (!tasks.length || tasks.every((t) => t.status === "SKIPPED")) return "skipped";
  if (live && tasks.some((t) => t.status === "running")) return "active";
  if (tasks.some((t) => ["FAILED", "FAIL", "ERROR"].includes(t.status))) return "failed";
  if (tasks.some((t) => ["PARTIAL", "PHANTOM", "UNKNOWN"].includes(t.status))) return "attention";
  if (tasks.some((t) => ["queued", "running", "STOPPED"].includes(t.status))) return live ? "pending" : "interrupted";
  return "done";
}

/** Only show an active phase when an event actually identifies it. */
export function roundPhases(run: RunView, round: RoundView): Phase[] {
  const live = run.status === "running" && run.rounds.at(-1) === round && round.passed === undefined;
  const planned = !!round.planned || !!round.summary || round.tasks.length > 0;
  const pendingQuestions = live ? (run.questions ?? []).filter((q) => !q.answered && q.round === round.round) : [];
  const plan: PhaseState =
    round.mode === "direct"
      ? "skipped"
      : (run.approval?.round === round.round && live) || (!planned && pendingQuestions.length)
        ? "waiting"
        : planned
          ? "done"
          : live
            ? "active"
            : "interrupted";
  const forPhase = (phase: TaskView["phase"]) => {
    const tasks = round.tasks.filter((t) => t.phase === phase);
    const running = tasks.filter((t) => t.status === "running");
    if (live && running.length && running.every((t) => pendingQuestions.some((q) => q.taskId === t.id))) return "waiting";
    return tasksState(tasks, planned, live);
  };
  const checks: PhaseState = round.checks
    ? !round.checks.length
      ? "skipped"
      : round.checks.some((c) => !c.ok)
        ? "failed"
        : "done"
    : round.checksStarted
      ? live
        ? "active"
        : "interrupted"
      : !live
        ? "skipped"
        : "pending";
  const phases: Phase[] = [
    { label: "Plan", state: plan },
    { label: "Foundation", state: forPhase("foundation") },
    { label: "Build", state: forPhase("build") },
    { label: "Checks", state: checks },
  ];
  if (round.visualStarted || round.visual) {
    phases.push({
      label: "Browser",
      state: round.visual ? (round.visual.problems.length ? "failed" : "done") : live ? "active" : "interrupted",
    });
  }
  phases.push({ label: "QA", state: forPhase("verify") });
  if (run.dryRun && run.status === "passed") {
    for (const phase of phases.slice(1)) phase.state = "skipped";
  }
  return phases;
}

/**
 * How far the live round is, from 0 to 1 (null when nothing runs): the share of its steps that are settled, a step in
 * progress or waiting counting half. Steps that do not run this round are left out.
 */
export function roundProgress(run: RunView): number | null {
  const round = run.rounds.at(-1);
  if (run.status !== "running" || !round) return null;
  const phases = roundPhases(run, round).filter((p) => p.state !== "skipped");
  if (!phases.length) return 0;
  const score = phases.reduce(
    (n, p) => n + (p.state === "done" || p.state === "failed" ? 1 : p.state === "active" || p.state === "waiting" || p.state === "attention" ? 0.5 : 0),
    0,
  );
  return score / phases.length;
}

export function failureSummary(run: RunView): { round: number; issues: string[]; note?: string; previous: boolean } | null {
  if (run.status === "passed") return null;
  for (let i = run.rounds.length - 1; i >= 0; i--) {
    const r = run.rounds[i];
    const issues = r.failures.length
      ? r.failures
      : [
          ...r.tasks.flatMap((t) =>
            t.error
              ? [`${t.agent}: ${t.error}`]
              : t.failures.length
                ? t.failures.map((f) => `${t.agent}: ${f}`)
                : ["FAILED", "FAIL", "ERROR", "PARTIAL", "PHANTOM", "UNKNOWN"].includes(t.status)
                  ? [`${t.agent}: ${t.status.toLowerCase()}`]
                  : [],
          ),
          ...(r.checks ?? []).filter((c) => !c.ok).map((c) => `${c.gate ? "Gate check" : "Check"} "${c.name}" failed (exit ${c.code ?? "unknown"}).`),
          ...(r.visual?.problems ?? []).map((p) => `Browser check: ${p}`),
          ...(r.reviews ?? []).filter((review) => !review.approved).flatMap((review) => review.issues.map((issue) => `${review.agent}: ${issue}`)),
        ];
    if (issues.length || r.passed === false) {
      return { round: r.round, issues: issues.length ? [...new Set(issues)] : ["The round did not pass."], note: r.note, previous: i < run.rounds.length - 1 };
    }
  }
  return null;
}

/** "4m 12s", "1h 03m". */
export const elapsedText = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600),
    m = Math.floor((t % 3600) / 60),
    sec = t % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(sec).padStart(2, "0")}s` : `${sec}s`;
};

/** What a live run is doing, in a few words: what waits for you first, else the round and its step. */
export function runPhase(run: RunView, now: number): string {
  if (run.approval) return "waiting for your plan approval";
  if (run.questions?.some((q) => !q.answered)) return "an agent is asking you something";
  if (run.commands?.some((c) => !c.decision)) return "a command waits for Agent M";
  if (run.waitingUntil && run.waitingUntil > now)
    return `${run.waitingReason === "usage_cap" ? "paused at your usage cap" : "waiting for the usage limit"} until ${new Date(run.waitingUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  const r = run.rounds.at(-1);
  if (!r) return "starting";
  const step =
    r.architect === "running"
      ? "planning"
      : r.passed !== undefined
        ? "finishing"
        : r.visualStarted && !r.visual
          ? "browser check"
          : r.checksStarted && !r.checks
            ? "running checks"
            : r.checks
              ? "QA"
              : "building";
  return `round ${r.round} of ${run.maxRounds} · ${step}`;
}

/** Something in this run waits for the user: a plan to approve, an agent's question, a command for Agent M. */
export function needsYou(run: RunView | null | undefined): boolean {
  if (!run || run.status !== "running") return false;
  return !!run.approval || !!run.questions?.some((q) => !q.answered) || !!run.commands?.some((c) => !c.decision);
}

/** A context reading for the task card: percent of the window, a tone, and "84k of 200k tokens". */
export function contextLevel(used: number, window: number): { pct: number; tone: "" | "warn" | "bad"; label: string } {
  const pct = window > 0 ? Math.min(100, Math.round((used / window) * 100)) : 0;
  const k = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`);
  return { pct, tone: pct >= 85 ? "bad" : pct >= 70 ? "warn" : "", label: `${k(used)} of ${k(window)} tokens` };
}
