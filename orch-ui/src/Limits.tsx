// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useState } from "react";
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
export function LimitField({
  label,
  title,
  value,
  min,
  max,
  onSave,
  suffix,
  className,
}: {
  label: string;
  title: string;
  value: number | null;
  min: number;
  max: number;
  suffix?: string;
  className?: string;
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
    <label className={className} title={tip(label, title)}>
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

export const BUDGET_TIP =
  "Spending cap per day (local time) for the repos on this Claude account. Each run's max cost is capped to what is left; when it is used up, new starts wait for tomorrow and a queue stops before its next goal. Empty = no cap.";
export const capTip = (label: string) =>
  `When a Claude account's ${label} usage reaches this percentage, its new runs wait and its running goals pause before their next agent call, until the window resets (a repo whose usage-limit setting is "Stop" stops instead). Empty = no cap.`;

/** Sidebar footer: today's spend; on the PC a button to Settings → Limits (the daily budgets and usage caps; the usage is in UsageBars). */
export function Limits({ g, onOpen }: { g: Global; onOpen?: () => void }) {
  const overBudget = g.budget.limit !== null && g.budget.spent >= g.budget.limit;
  const meter = (
    <span className={`meter ${overBudget ? "over" : ""}`}>
      {usd(g.budget.spent)}
      {g.budget.limit !== null ? <span className="muted">/{usd(g.budget.limit)}</span> : null}
    </span>
  );
  if (!onOpen)
    return (
      <div className="limits" title={tip("Spent today", "Since midnight, local time, on the default Claude account")}>
        {meter}
      </div>
    );
  return (
    <button className="limits" onClick={onOpen} title={tip("Limits", "Today's spend (default account). Opens the daily budgets and usage caps in Settings.")}>
      {meter}
      <span className="limits-label">Limits</span>
    </button>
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
