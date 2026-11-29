// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// What the desktop app shows outside its window (title, taskbar progress, tray tooltip) and whether closing it would
// stop runs. Pure, so it can be unit-tested; `desktop.ts` applies it through Tauri.
import type { Session } from "./useOrch";
import { needsYou, roundProgress } from "./runProgress";
import { waitLabel } from "./repoStatus";

export const APP_TITLE = "YAAIORCH - Yet Another AI Orchestrator";

export type DesktopStatus = {
  /** Repos and groups whose process runs. */
  running: number;
  /** Starts waiting for a slot, the usage limit or the budget: closing the app drops them too. */
  queued: number;
  /** Runs that wait for the user: a plan to approve, a question, a command for Agent M. */
  needs: number;
  /** Runs waiting out the usage limit or a usage cap. */
  limited: number;
  /** Window title and tray tooltip. */
  title: string;
  /** The taskbar: nothing, a bar (0-100), or a bar that says it waits (`paused`, Windows shows it yellow). */
  progress: { state: "none" | "normal" | "indeterminate" | "paused"; value?: number };
};

/** From the sessions of every repo and group tab (`keys`). */
export function desktopStatus(sessions: Record<string, Session>, keys: string[], now = Date.now()): DesktopStatus {
  const list = keys.map((k) => sessions[k]).filter((s): s is Session => !!s);
  const live = list.filter((s) => s.state.running);
  const needs = live.filter((s) => needsYou(s.run) || !!s.run?.group?.approval).length;
  const limited = live.filter((s) => waitLabel(s.run, now)).length;
  const queued = list.filter((s) => s.state.queued && !s.state.running).length;
  const parts = [live.length && `${live.length} running`, needs && `${needs} need${needs === 1 ? "s" : ""} you`, queued && `${queued} queued`].filter(Boolean);
  const title = parts.length ? `YAAIORCH · ${parts.join(" · ")}` : APP_TITLE;
  const shares = live.map((s) => (s.run ? roundProgress(s.run) : null)).filter((p): p is number => p !== null);
  const value = shares.length ? Math.max(3, Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 100)) : undefined;
  const progress: DesktopStatus["progress"] = !live.length
    ? { state: "none" }
    : needs || limited === live.length
      ? { state: "paused", value: value ?? 100 }
      : value === undefined
        ? { state: "indeterminate" }
        : { state: "normal", value };
  return { running: live.length, queued, needs, limited, title, progress };
}

/** Closing the app now would stop work: a run, or a start still waiting for its turn. */
export const wouldStopWork = (s: Pick<DesktopStatus, "running" | "queued">) => s.running + s.queued > 0;
