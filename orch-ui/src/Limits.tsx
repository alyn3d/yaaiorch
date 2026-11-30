// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState } from "react";
import { tip } from "./tip";
import { RefreshCw } from "lucide-react";
import type { AccountLimits, Global, UsageWindow } from "./types";
import { usd } from "./repoStatus";

export const WINDOWS: { key: UsageWindow; short: string; label: string }[] = [
  { key: "fiveHour", short: "5h", label: "5-hour" },
  { key: "week", short: "Week", label: "weekly" },
];
export const clock = (ms: number) => new Date(ms).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });

/** The first window whose latest reading is at or over its cap and has not reset yet. */
export function overCap(g: Global, now: number) {
  for (const w of WINDOWS) {
    const u = g.usage[w.key],
      cap = g.usageCap[w.key];
    if (u && cap !== null && u.pct >= cap && u.resetsAt > now) return { ...w, ...u, cap };
  }
  return null;
}

/** A number field edited as text and saved on Enter or blur. Empty = none; out-of-range input is dropped. */
function LimitField({
  label,
  title,
  value,
  min,
  max,
  onSave,
  suffix,
}: {
  label: string;
  title: string;
  value: number | null;
  min: number;
  max: number;
  suffix?: string;
  onSave: (v: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft === null) return;
    const v = draft.trim() === "" ? null : Number(draft);
    setDraft(null);
    if (v === null || (Number.isFinite(v) && v >= min && v <= max)) onSave(v);
  };
  return (
    <label title={tip(label, title)}>
      {label}
      <input
        className="limit"
        inputMode="decimal"
        placeholder="none"
        value={draft ?? (value === null ? "" : String(value))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && save()}
      />
      {suffix}
    </label>
  );
}

/** Sidebar footer: today's spend, with a Limits panel for the daily budget and the usage caps (the usage is in UsageBars). */
export function Limits({ g, onBudget, onCap }: { g: Global; onBudget: (v: number | null) => void; onCap: (w: UsageWindow, v: number | null) => void }) {
  const overBudget = g.budget.limit !== null && g.budget.spent >= g.budget.limit;
  // A popover: a click outside it or Escape closes it.
  const box = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => {
      if (box.current) box.current.open = false;
    };
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      box.current?.querySelector("summary")?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <details className="limits" ref={box} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary title={"Limits\nToday's spend, the daily budget and the usage caps"}>
        <span className={`meter ${overBudget ? "over" : ""}`} title={"Spent today\nSince midnight, local time"}>
          {usd(g.budget.spent)}
          {g.budget.limit !== null ? <span className="muted">/{usd(g.budget.limit)}</span> : null}
        </span>
        <span className="limits-label">Limits</span>
      </summary>
      <div className="limits-panel">
        <LimitField
          label="Daily $"
          value={g.budget.limit}
          min={0.01}
          max={1e6}
          onSave={onBudget}
          title="Spending cap for all repos together, per day (local time). Each run's max cost is capped to what is left; when it is used up, new starts wait for tomorrow and a queue stops before its next goal. Empty = no cap."
        />
        {WINDOWS.map((w) => (
          <LimitField
            key={w.key}
            label={`Pause at ${w.short.toLowerCase()} usage`}
            suffix="%"
            value={g.usageCap[w.key]}
            min={1}
            max={100}
            onSave={(v) => onCap(w.key, v)}
            title={`When the Claude subscription's ${w.label} usage reaches this percentage, new runs wait and running goals pause before their next agent call, until the window resets (with "Stop" as the usage-limit setting, the goal stops instead). Empty = no cap.`}
          />
        ))}
        <p className="muted">
          Usage comes from the latest agent call in any repo (Claude subscriptions only; API-key logins report none). A call already running can go a little
          past a cap.
        </p>
      </div>
    </details>
  );
}

/**
 * The subscription's 5-hour and weekly usage as two bars, always in view: the latest reading from the account's agent
 * calls, a tick at the user's pause cap, amber near the cap (or 75 %), red at it (or 90 %). `account` names it when
 * there are profiles.
 */
export function UsageBars({
  usage,
  caps,
  now,
  account,
  onRefresh,
}: {
  usage: AccountLimits["usage"];
  caps: Global["usageCap"];
  now: number;
  account?: string;
  /** Ask for a fresh reading (`orch usage`); the new numbers arrive with the next global state. */
  onRefresh?: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const bars = (
    <div className="usage-bars" aria-label={`Claude usage${account ? ` (${account})` : ""}`}>
      {WINDOWS.map((w) => {
        const u = usage[w.key];
        const live = !!u && u.resetsAt > now;
        const pct = live ? Math.max(0, Math.min(100, u!.pct)) : 0;
        const cap = caps[w.key];
        const tone = !live ? "" : (cap !== null && pct >= cap) || pct >= 90 ? "over" : (cap !== null && pct >= cap - 10) || pct >= 75 ? "near" : "";
        const head = `Claude ${w.label} usage${account ? ` on ${account}` : ""}`;
        const title = live
          ? tip(head, `${Math.round(pct)}% used, resets ${clock(u!.resetsAt)}.${cap !== null ? ` Runs pause at ${cap}%.` : ""}`)
          : tip(head, `No reading yet: it shows after the next agent call${onRefresh ? ", or press refresh" : ""} (Claude subscriptions only).`);
        return (
          <div key={w.key} className={`usage-bar ${tone}`} title={title}>
            <span className="usage-name">{w.short}</span>
            <span className="usage-track">
              <span className="usage-fill" style={{ transform: `scaleX(${pct / 100})` }} />
              {cap !== null && <span className="usage-cap" style={{ left: `${cap}%` }} />}
            </span>
            <span className="usage-pct">{live ? `${Math.round(pct)}%` : "—"}</span>
          </div>
        );
      })}
    </div>
  );
  if (!onRefresh) return bars;
  return (
    <div className="usage-row">
      {bars}
      <button
        className="ghost icon-button usage-refresh"
        aria-label="Refresh usage"
        title={`Refresh usage${account ? ` on ${account}` : ""}
Reads Claude Code's own /usage: free. An older Claude Code asks Haiku for one word instead (a fraction of a cent).`}
        disabled={busy}
        aria-busy={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onRefresh();
          } finally {
            setBusy(false);
          }
        }}
      >
        <RefreshCw size={13} aria-hidden className={busy ? "is-spinning" : undefined} />
      </button>
    </div>
  );
}
