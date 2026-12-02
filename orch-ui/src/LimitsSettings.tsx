// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { Global, Profile, UsageWindow } from "./types";
import { BUDGET_TIP, LimitField, WINDOWS, capTip, clock } from "./Limits";
import { usd } from "./repoStatus";

/**
 * Settings → Limits: each Claude account's daily budget with today's spend, and the usage caps (one setting for every
 * account, each account paused on its own readings). What a run does at the limit is a run setting (New repos, or a
 * repo's own run settings).
 */
export function LimitsSettings({
  g,
  profiles,
  now,
  onBudget,
  onCap,
}: {
  g: Global;
  profiles: Profile[];
  now: number;
  /** "" the default account, else a profile id. */
  onBudget: (account: string, v: number | null) => void;
  onCap: (w: UsageWindow, v: number | null) => void;
}) {
  const accounts = [{ key: "", name: "Default" }, ...profiles.map((p) => ({ key: p.id, name: p.name }))];
  return (
    <div className="mcp-panel">
      <p className="dialog-intro">
        Spending and usage limits, <strong>per Claude account</strong>: a limit reached on one account holds only the repos that run on it.
      </p>
      <section className="dialog-section">
        <h3>Daily budget</h3>
        <div className="limits-table" role="table" aria-label="Daily budget per account">
          {accounts.map(({ key, name }) => {
            const b = g.accounts?.[key]?.budget ?? (key === "" ? g.budget : undefined);
            const limit = key === "" ? g.budget.limit : (profiles.find((p) => p.id === key)?.dailyBudget ?? null);
            const spent = b?.spent ?? 0;
            const over = limit !== null && spent >= limit;
            return (
              <div className="limits-account" role="row" key={key || "default"}>
                <strong role="cell">{name}</strong>
                <span role="cell" className={`meter ${over ? "over" : ""}`} title={"Spent today\nSince midnight, local time"}>
                  {usd(spent)} today
                </span>
                <LimitField className="limit-field" label="Daily $" value={limit} min={0.01} max={1e6} title={BUDGET_TIP} onSave={(v) => onBudget(key, v)} />
              </div>
            );
          })}
        </div>
      </section>
      <section className="dialog-section">
        <h3>Usage caps</h3>
        <div className="limits-caps">
          {WINDOWS.map((w) => (
            <LimitField
              key={w.key}
              className="limit-field"
              label={`Pause at ${w.short.toLowerCase()} usage`}
              suffix="%"
              value={g.usageCap[w.key]}
              min={1}
              max={100}
              title={capTip(w.label)}
              onSave={(v) => onCap(w.key, v)}
            />
          ))}
        </div>
        <ul className="limits-readings">
          {accounts.map(({ key, name }) => {
            const usage = g.accounts?.[key]?.usage ?? (key === "" ? g.usage : {});
            const parts = WINDOWS.map((w) => {
              const u = usage[w.key];
              return u && u.resetsAt > now ? `${w.short} ${Math.round(u.pct)}% (resets ${clock(u.resetsAt)})` : `${w.short} —`;
            });
            return (
              <li key={key || "default"} className="muted">
                {name}: {parts.join(" · ")}
              </li>
            );
          })}
        </ul>
        <p className="muted small">
          Usage comes from each account's latest agent call (Claude subscriptions only; API-key logins report none). A call already running can go a little past
          a cap.
        </p>
      </section>
    </div>
  );
}
