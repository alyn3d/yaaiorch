// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useState } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
import type { Session } from "./useOrch";
import type { Global } from "./types";
import { baseName, repoStatus, usd } from "./repoStatus";
import { elapsedText, needsYou, roundProgress, runPhase } from "./runProgress";
import { RepoAvatar } from "./RepoAvatar";
import { CountUp } from "./CountUp";
import { UsageBars } from "./Limits";

/** A ring that fills with the round's progress; indeterminate (spinning arc) while it is not known yet. */
function ProgressRing({ value, tone }: { value: number | null; tone: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg className={`progress-ring ${tone}${value === null ? " is-unknown" : ""}`} viewBox="0 0 64 64" width={64} height={64} aria-hidden>
      <circle className="ring-track" cx="32" cy="32" r={r} />
      <circle className="ring-fill" cx="32" cy="32" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - (value ?? 0.25))} />
    </svg>
  );
}

/**
 * Mission control: everything at once, full screen, readable from across the room. A tile per repo and group, running
 * ones first, with what it does now, time, cost and progress; a tile that needs you pulses. Esc or a tile closes it.
 */
export function MissionControl({
  sessions,
  keys,
  global,
  accounts = [],
  onOpen,
  onClose,
}: {
  sessions: Record<string, Session>;
  /** Repos, then groups (their run dirs). */
  keys: string[];
  global: Global;
  /** The Claude accounts (profile id, "" the default) with their names; empty without profiles. */
  accounts?: { key: string; name: string }[];
  onOpen(key: string): void;
  onClose(): void;
}) {
  const [now, setNow] = useState(Date.now());
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && onClose();
    const fs = () => setFull(!!document.fullscreenElement);
    window.addEventListener("keydown", esc);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", esc);
      document.removeEventListener("fullscreenchange", fs);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [onClose]);

  const tiles = keys
    .map((key) => ({ key, s: sessions[key] }))
    .filter((t) => t.s)
    .map(({ key, s }) => {
      const st = repoStatus(s, now);
      const live = !!s.state.running && s.run?.status === "running";
      const rank = needsYou(s.run) ? 0 : live ? 1 : s.state.queued ? 2 : st.tone === "failed" ? 3 : 4;
      return { key, s, st, live, rank };
    })
    .sort((a, b) => a.rank - b.rank);
  const running = tiles.filter((t) => t.s.state.running).length;
  const waiting = tiles.filter((t) => t.s.state.queued || needsYou(t.s.run)).length;
  // With several Claude accounts: one pair of bars and the day's spend per account, and the total spend above.
  const perAccount = accounts.filter((a) => global.accounts?.[a.key]).map((a) => ({ ...a, limits: global.accounts![a.key] }));
  const multi = perAccount.length > 1;
  const spentToday = multi ? perAccount.reduce((sum, a) => sum + a.limits.budget.spent, 0) : global.budget.spent;

  return (
    <div className="mission" role="dialog" aria-modal="true" aria-label="Mission control">
      <header className="mission-head">
        <div>
          <h2>Mission control</h2>
          <p className="muted">
            {running} running · {waiting} waiting · {usd(spentToday)} today{multi ? ` on ${perAccount.length} accounts` : ""}
          </p>
        </div>
        <span className="spacer" />
        {multi ? (
          <div className="mission-usage is-multi">
            {perAccount.map((a) => (
              <div key={a.key} className="mission-account">
                <div className="mission-account-head">
                  <span className="mission-account-name">{a.name}</span>
                  <span>{usd(a.limits.budget.spent)} today</span>
                </div>
                <UsageBars usage={a.limits.usage} caps={global.usageCap} now={now} account={a.name} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mission-usage">
            <UsageBars usage={global.usage} caps={global.usageCap} now={now} />
          </div>
        )}
        {document.fullscreenEnabled && (
          <button
            className="ghost icon-button"
            title={full ? "Leave full screen" : "Full screen"}
            aria-label={full ? "Leave full screen" : "Full screen"}
            onClick={() => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
          >
            {full ? <Minimize2 size={17} aria-hidden /> : <Maximize2 size={17} aria-hidden />}
          </button>
        )}
        <button className="ghost icon-button" title="Close (Esc)" aria-label="Close mission control" onClick={onClose}>
          <X size={18} aria-hidden />
        </button>
      </header>
      {tiles.length === 0 ? (
        <p className="mission-empty muted">No repo open yet.</p>
      ) : (
        <div className="mission-grid">
          {tiles.map(({ key, s, st, live }) => {
            const name = s.state.group?.name ?? baseName(key);
            const run = s.run;
            const attention = needsYou(run);
            return (
              <button
                key={key}
                className={`mission-tile tone-${st.tone || "idle"}${attention ? " needs-you" : ""}${live ? " is-live" : ""}`}
                onClick={() => {
                  onOpen(key);
                  onClose();
                }}
              >
                <div className="tile-top">
                  <RepoAvatar name={name} size={34} group={!!s.state.group} />
                  <div className="tile-name">
                    <strong>{name}</strong>
                    {/* A running tile shows its goal below; here just that it runs (or what kind of run). */}
                    <span className="muted">{live ? (s.state.running?.label.startsWith("run:") ? "running" : s.state.running?.label) : st.label}</span>
                  </div>
                </div>
                {live && run ? (
                  <div className="tile-live">
                    <ProgressRing value={roundProgress(run)} tone={attention ? "warn" : "running"} />
                    <div className="tile-facts">
                      <span className="tile-goal" title={run.goal}>
                        {run.goal}
                      </span>
                      <span className="tile-phase">{runPhase(run, now)}</span>
                      <span className="tile-meta">
                        {s.state.running ? elapsedText(now - s.state.running.startedAt) : ""} · <CountUp value={run.cost} format={usd} />
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="tile-idle">
                    {s.state.lastRun?.goal ? <span className="tile-goal">{s.state.lastRun.goal}</span> : <span className="muted">No goal run yet</span>}
                    <span className="muted">{s.state.queue.filter((i) => i.status === "pending").length} queued</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
