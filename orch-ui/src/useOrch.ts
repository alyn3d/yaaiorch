// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountStatus, ClientInfo, Finding, Global, OrchEvent, Profile, RemoteStatus, RunView, State } from "./types";
import { reduce } from "./reduce";
import { transport, type SessionInit } from "./transport";
import { notify } from "./notify";
import { notificationFor } from "./notifyText";
import { baseName } from "./repoStatus";

/** The architect's split of a big brief (`split_proposal`), waiting to be edited and queued. */
/**
 * `after[i]`: 1-based positions of the earlier goals goal i needs. `source: "tasks"`: picked from the repo's task list
 * (Check tasks, or a "what's next?" goal), queued without a brief; `keys[i]`: goal i's task-list item. Check tasks adds
 * where each item stands (`progress`) and the list it read (`file`).
 */
export type Proposal = {
  goals: string[];
  after?: number[][];
  at: number;
  source?: "tasks";
  keys?: (string | null)[];
  progress?: TaskProgress[];
  file?: string;
};
/** `needs-you`: only the owner can settle it (`question`); `milestone`: the heading it is under. */
export type TaskProgress = { item: string; status: "done" | "partial" | "open" | "needs-you"; note?: string; question?: string; milestone?: string };
/** Everything the UI knows about one repo. */
export type Session = { state: State; log: string[]; run: RunView | null; proposal?: Proposal };

/**
 * Only a proposal still to be edited and queued: `orch new` and a plain `orch split` queue theirs at once (`queued`).
 * One with no goals still shows when it carries a task-list report (Check tasks); otherwise it only carried its cost.
 */
const proposalOf = (e: OrchEvent): Proposal | undefined =>
  e.type === "split_proposal" && !e.queued && Array.isArray(e.goals) && (e.goals.length || (Array.isArray(e.progress) && e.progress.length))
    ? {
        goals: e.goals.filter((g: unknown) => typeof g === "string"),
        after: Array.isArray(e.after) ? e.after : undefined,
        at: e.t,
        ...(e.source === "tasks"
          ? {
              source: "tasks" as const,
              keys: Array.isArray(e.keys) ? e.keys : undefined,
              ...(Array.isArray(e.progress) ? { progress: e.progress } : {}),
              ...(typeof e.file === "string" ? { file: e.file } : {}),
            }
          : {}),
      }
    : undefined;

const stopped = (): OrchEvent => ({ type: "stopped", t: Date.now() });
const MAX_LOG = 5000;

function fromInit(s: SessionInit): Session {
  const replayed = (s.events as OrchEvent[]).reduce<RunView | null>(reduce, null);
  const proposal = (s.events as OrchEvent[]).map(proposalOf).filter(Boolean).at(-1);
  return { state: s.state, log: s.log, run: live(s.state) ? replayed : reduce(replayed, stopped()), proposal };
}

/** A run is still going: the repo's own process, or (a member repo) the group run that feeds it its events. */
const live = (state: State) => !!state.running || !!state.inGroup;

/** Sessions for every open repo and every repo group, keyed by path (a group's: its run dir), plus the order of the tabs. */
export function useOrch() {
  const [sessions, setSessions] = useState<Record<string, Session>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [maxParallel, setMaxParallelState] = useState(2);
  const [connected, setConnected] = useState(false);
  /** The first state has arrived (until then the window shows the splash), and why the server cannot be reached. */
  const [ready, setReady] = useState(false);
  const [startError, setStartError] = useState("");
  /** Who this window is (a paired phone may only view), and remote access as the PC sees it. */
  const [client, setClient] = useState<ClientInfo>({ remote: false });
  const [remote, setRemote] = useState<RemoteStatus | null>(null);
  const [global, setGlobal] = useState<Global>({
    usageLimit: null,
    budget: { limit: null, spent: 0, day: "" },
    usage: {},
    usageCap: { fiveHour: null, week: null },
    keepAwake: true,
  });

  /** Claude profiles (accounts in their own folders), and who each account is logged in as (key: id, "" the default). */
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [accounts, setAccounts] = useState<Record<string, AccountStatus>>({});

  /** The goal each repo is running, for notification texts (live events only; replays never notify). */
  const goals = useRef(new Map<string, string>());

  /**
   * Log lines arrive one at a time, often hundreds a second while agents work. They wait here and go into the state
   * together (every 100 ms), so a busy run costs one render and one copy of the log per flush instead of per line.
   */
  const pendingLog = useRef(new Map<string, string[]>());
  const logTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushLog = useCallback(() => {
    logTimer.current = null;
    const batch = pendingLog.current;
    if (!batch.size) return;
    pendingLog.current = new Map();
    setSessions((all) => {
      let next = all;
      for (const [repo, lines] of batch) {
        const cur = next[repo];
        if (!cur) continue;
        const log = cur.log.length + lines.length > MAX_LOG ? [...cur.log, ...lines].slice(-MAX_LOG) : [...cur.log, ...lines];
        next = { ...next, [repo]: { ...cur, log } };
      }
      return next;
    });
  }, []);
  /** Lines still waiting go in first, so a log line never shows up after a state or event that followed it. */
  const flushNow = useCallback(() => {
    if (logTimer.current) clearTimeout(logTimer.current);
    flushLog();
  }, [flushLog]);

  useEffect(
    () =>
      transport.subscribe({
        onInit: (d) => {
          // The init carries the whole log: lines still waiting are in it already.
          if (logTimer.current) clearTimeout(logTimer.current);
          logTimer.current = null;
          pendingLog.current = new Map();
          setSessions(Object.fromEntries(d.sessions.map((s) => [s.state.repo, fromInit(s)])));
          setOrder(d.sessions.filter((s) => !s.state.group).map((s) => s.state.repo));
          setGroups(d.sessions.filter((s) => s.state.group).map((s) => s.state.repo));
          setMaxParallelState(d.maxParallel);
          if (d.global) setGlobal(d.global);
          setProfiles(d.profiles ?? []);
          setReady(true);
        },
        onSession: (state) => {
          flushNow();
          setSessions((all) => {
            const cur = all[state.repo] ?? { state, log: [], run: null };
            // Backends report the exit only after all output is read, so a run still "running"
            // at this point never got its goal_end.
            return { ...all, [state.repo]: { ...cur, state, run: live(state) ? cur.run : reduce(cur.run, stopped()) } };
          });
        },
        onLog: (repo, line) => {
          const lines = pendingLog.current.get(repo);
          if (lines) lines.push(line);
          else pendingLog.current.set(repo, [line]);
          logTimer.current ??= setTimeout(flushLog, 100);
        },
        onEvent: (repo, e) => {
          if ((e.type === "goal_start" || e.type === "group_start") && typeof e.goal === "string") goals.current.set(repo, e.goal);
          const n = notificationFor(baseName(repo), goals.current.get(repo), e);
          if (n) void notify(n, { repo, event: e.type });
          const proposal = proposalOf(e);
          setSessions((all) => (all[repo] ? { ...all, [repo]: { ...all[repo], run: reduce(all[repo].run, e), ...(proposal ? { proposal } : {}) } } : all));
        },
        onGlobal: setGlobal,
        onConnection: (ok, error) => {
          setConnected(ok);
          setStartError(ok ? "" : (error ?? ""));
        },
        onClient: setClient,
        onRemote: setRemote,
        // A login window just opened (pending, status not known yet) keeps what was known until the login lands.
        onAccount: (a) =>
          setAccounts((all) => {
            const key = a.id ?? "";
            return { ...all, [key]: a.pending ? { ...all[key], id: a.id, loggedIn: all[key]?.loggedIn ?? null, pending: true } : a };
          }),
      }),
    [flushLog, flushNow],
  );

  const setMaxParallel = useCallback(async (n: number) => {
    await transport.setMaxParallel(n);
  }, []);
  /** Ask every account's login again (the Accounts page on open, and its Check button). */
  const refreshAccounts = useCallback(async () => {
    const list = await transport.profileStatus();
    setAccounts(Object.fromEntries(list.map((a) => [a.id ?? "", a])));
  }, []);

  return {
    sessions,
    order,
    groups,
    maxParallel,
    setMaxParallel,
    global,
    connected,
    ready,
    startError,
    client,
    remote,
    canPickRepo: transport.canPickRepo,
    profiles,
    accounts,
    refreshAccounts,
  };
}

/** Doctor findings for one repo: on open, whenever its process ends, when its pull request switch changes, and on `recheck` (after a fix). */
export function useFindings(repo: string, busy: boolean, pr = false, recheck = 0) {
  const [findings, setFindings] = useState<Finding[]>([]);
  useEffect(() => {
    if (busy) return;
    let live = true;
    transport.doctor(repo, pr).then(
      (f) => live && setFindings(f),
      (e) => live && setFindings([{ name: "doctor", level: "fail", detail: String(e) }]),
    );
    return () => {
      live = false;
    };
  }, [repo, busy, pr, recheck]);
  return findings;
}
