// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpCircle,
  Bot,
  Coffee,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Info,
  Layers,
  LayoutDashboard,
  Menu,
  Radar,
  Settings2,
  Smartphone,
  SquareLetterM,
  UserRound,
  X,
} from "lucide-react";
import { SettingsDialog, type SettingsSection } from "./SettingsDialog";
import { LimitsSettings } from "./LimitsSettings";
import { notifyOn as notifyOnSaved, onNotificationClick, setNotifyOn } from "./notify";
import { useOrch } from "./useOrch";
import { RepoView } from "./RepoView";
import { isTauri, transport } from "./transport";
import { Overview } from "./Overview";
import { NewProjectDialog } from "./NewProject";
import { baseName, repoStatus, usd } from "./repoStatus";
import { Limits, UsageBars, clock, overCap } from "./Limits";
import { ConfirmDialog } from "./ConfirmDialog";
import { Toaster, toast } from "./Toaster";
import { TooltipLayer } from "./TooltipLayer";
import { MissionControl } from "./MissionControl";
import { RepoAvatar } from "./RepoAvatar";
import { checkForUpdates } from "./updater";
import { installKind } from "./installKind";
import { AgentsPage } from "./Agents";
import { AgentMPanel, commandsOf, useAgentMChat } from "./AgentM";
import { About } from "./About";
import { ErrorBoundary } from "./ErrorBoundary";
import { GroupDialog, GroupView } from "./GroupView";
import type { GroupConfig } from "./types";
import { Splash } from "./Splash";
import { PairRequests, RemoteAccess } from "./RemoteAccess";
import { AccountsPage } from "./Accounts";
import { desktopStatus } from "./desktopStatus";
import { useDesktopStatus, useQuitGuard } from "./desktop";

const ACTIVE_KEY = "yaaiorch.activeRepo";
/** The overview tab's key; never a repo path. */
const OVERVIEW = "*overview";
const AGENTS = "*agents";
const AGENT_M = "*agent-m";
const ACCOUNTS = "*accounts";
export function App() {
  const {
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
    canPickRepo,
    profiles,
    accounts,
    refreshAccounts,
  } = useOrch();
  /** A profile's display name; "" (the default account) is "Default". */
  const accountName = (key: string) => (key ? (profiles.find((p) => p.id === key)?.name ?? key) : "Default");
  /** A paired phone: it never manages this PC (paths, limits, remote access); a view-only one changes nothing. */
  const viewOnly = client.remote && client.role === "view";
  /** The group form: a new group (no `initial`) or an edit. */
  const [groupDialog, setGroupDialog] = useState<{ initial?: GroupConfig } | null>(null);
  /** A group just saved: shown once its session arrives. */
  const [savedGroup, setSavedGroup] = useState("");
  const [notifyOn, setNotifyOnState] = useState(notifyOnSaved);
  const [newProject, setNewProject] = useState(false);
  const [about, setAbout] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState<SettingsSection | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const aboutButton = useRef<HTMLButtonElement>(null);
  const [agentRepo, setAgentRepo] = useState("");
  // Re-render every 30 s so the usage-limit banner disappears when its reset time passes.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [active, setActive] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const openAccounts = useCallback(() => setActive(ACCOUNTS), []);
  const [adding, setAdding] = useState(false);
  /** Narrow screens (phones): the sidebar is a drawer behind the top bar's menu button. */
  const [navOpen, setNavOpen] = useState(false);
  const [newPath, setNewPath] = useState("");
  /** Mission control: the full-screen view of every repo. */
  const [mission, setMission] = useState(false);

  /** A repo the user asked to close, waiting for "Close it?". */
  const [closing, setClosing] = useState("");
  /** Dragging a repo in the sidebar: which one, and where it would land (before `over`, or after it with `after`). */
  const [drag, setDrag] = useState<{ repo: string; over?: string; after?: boolean } | null>(null);
  /** The repo list in a new order: the server saves it and sends it back in the next init. */
  const moveRepo = (repo: string, to: string, after: boolean) => {
    if (repo === to) return;
    const rest = order.filter((r) => r !== repo);
    const at = rest.indexOf(to) + (after ? 1 : 0);
    const next = [...rest.slice(0, at), repo, ...rest.slice(at)];
    if (next.join("\n") !== order.join("\n")) void guard(() => transport.reorderRepos(next));
  };
  /** Desktop: a newer release, found by a check a few seconds after start. */
  const [update, setUpdate] = useState("");
  useEffect(() => {
    if (!isTauri || client.remote) return;
    const t = setTimeout(async () => {
      if ((await installKind()) === "store") return; // the Microsoft Store updates it
      checkForUpdates().then(
        (info) => info.availableVersion && info.availableVersion !== info.currentVersion && setUpdate(info.availableVersion),
        () => {
          /* offline or no release feed: About still has Check for updates */
        },
      );
    }, 4000);
    return () => clearTimeout(t);
  }, [client.remote]);

  /** A repo (or group) whose run just ended while you watched: its dot flashes green or red once. */
  const lastTone = useRef<Record<string, string>>({});
  const [flash, setFlash] = useState<Record<string, string>>({});
  useEffect(() => {
    const ended: Record<string, string> = {};
    for (const key of [...order, ...groups]) {
      const s = sessions[key];
      if (!s) continue;
      const tone = repoStatus(s, Date.now()).tone;
      if (lastTone.current[key] === "running" && (tone === "done" || tone === "failed")) ended[key] = tone;
      lastTone.current[key] = tone;
    }
    if (!Object.keys(ended).length) return;
    setFlash((f) => ({ ...f, ...ended }));
    setTimeout(
      () =>
        setFlash((f) => {
          const rest = { ...f };
          for (const k of Object.keys(ended)) delete rest[k];
          return rest;
        }),
      2600,
    );
  }, [sessions, order, groups]);

  // Keep a valid tab selected as repos open and close. The overview is there from two repos on.
  const showOverview = order.length >= 2;
  const showAgents = order.length > 0;
  const waitingCommands = commandsOf(sessions, order).waiting.length;
  const agentMChat = useAgentMChat();
  const current =
    active === AGENTS && showAgents
      ? AGENTS
      : active === AGENT_M
        ? AGENT_M
        : active === ACCOUNTS && !client.remote
          ? ACCOUNTS
          : order.includes(active) || groups.includes(active) || (active === OVERVIEW && showOverview)
            ? active
            : (order[0] ?? "");
  // A click on a notification opens what it is about: Agent M's page for a command, else the repo or group.
  useEffect(() => onNotificationClick((t) => setActive(t.event === "command_wait" ? AGENT_M : t.repo)), []);
  useEffect(() => {
    if (!savedGroup) return;
    const dir = groups.find((g) => sessions[g]?.state.group?.name === savedGroup);
    if (dir) {
      setActive(dir);
      setSavedGroup("");
    }
  }, [savedGroup, groups, sessions]);
  useEffect(() => {
    if (!order.includes(agentRepo)) setAgentRepo(order.includes(active) ? active : (order[0] ?? ""));
  }, [order, active, agentRepo]);
  useEffect(() => {
    try {
      if (current) localStorage.setItem(ACTIVE_KEY, current);
    } catch {
      /* storage blocked: the selection is just not remembered */
    }
  }, [current]);

  // The drawer closes once a page is picked, and on Escape.
  useEffect(() => setNavOpen(false), [current]);
  useEffect(() => {
    if (!navOpen) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setNavOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [navOpen]);
  const pageTitle =
    current === OVERVIEW
      ? "Overview"
      : current === AGENTS
        ? "Agents"
        : current === AGENT_M
          ? "Agent M"
          : current === ACCOUNTS
            ? "Claude accounts"
            : (sessions[current]?.state.group?.name ?? (current ? baseName(current) : "YAAIORCH"));
  /** Something waits for the human (a command, a pairing request): the menu button shows it while the drawer is shut. */
  const attention = waitingCommands + (client.remote ? 0 : (remote?.requests.length ?? 0));

  // A group run takes a parallel slot like a repo's run.
  const running = [...order, ...groups].filter((r) => sessions[r]?.state.running).length;
  const waiting = [...order, ...groups].filter((r) => sessions[r]?.state.queued).length;
  /** The desktop app's title, taskbar and tray, and the question when closing it would stop work. */
  const desktop = desktopStatus(sessions, [...order, ...groups]);
  useDesktopStatus(desktop);
  const quitGuard = useQuitGuard(desktop);

  const guard = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };
  const addRepo = async () => {
    if (canPickRepo) await guard(() => transport.addRepo());
    else if (await guard(() => transport.addRepo(newPath))) {
      setNewPath("");
      setAdding(false);
    }
  };

  if (!ready) return <Splash error={startError} />;
  return (
    <div className={`shell${client.remote ? " remote-client" : ""}${navOpen ? " nav-open" : ""}`}>
      {/* Narrow screens only (CSS): the page's name and what runs, with the sidebar behind the menu button. */}
      <header className="appbar">
        <button className="ghost appbar-menu" aria-label="Menu" aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>
          <Menu size={18} aria-hidden />
          {attention > 0 && (
            <span className="nav-alert" aria-label={`${attention} waiting for you`}>
              {attention}
            </span>
          )}
        </button>
        <img src="/logo-64.png" alt="" width={22} height={22} />
        <span className="appbar-title">{pageTitle}</span>
        <span className="appbar-status muted">
          <span className={`dot ${connected ? "on" : ""}`} aria-hidden />
          {connected ? (running ? `${running} running` : "idle") : "offline"}
        </span>
      </header>
      {navOpen && <div className="drawer-backdrop" onClick={() => setNavOpen(false)} aria-hidden />}
      <aside className="sidebar">
        <div className="brand">
          <img className="logo" src="/logo-64.png" alt="" width={26} height={26} />
          <div className="brand-text">
            <h1 title="Yet Another AI Orchestrator">YAAIORCH</h1>
            <span className="tagline">AI orchestrator</span>
          </div>
        </div>

        <nav className="nav" aria-label="Repos">
          {showOverview && (
            <button
              className={`nav-item ${current === OVERVIEW ? "active" : ""}`}
              aria-current={current === OVERVIEW ? "page" : undefined}
              onClick={() => setActive(OVERVIEW)}
            >
              <LayoutDashboard className="nav-icon" size={16} strokeWidth={1.75} aria-hidden />
              <span className="nav-label">Overview</span>
              <span className="nav-meta">{order.length}</span>
            </button>
          )}
          {(order.length > 0 || groups.length > 0) && (
            <button
              className="nav-item"
              onClick={() => setMission(true)}
              title={"Mission control\nEvery repo at once, full screen: what runs, how far, what needs you"}
            >
              <Radar className="nav-icon" size={16} strokeWidth={1.75} aria-hidden />
              <span className="nav-label">Mission control</span>
            </button>
          )}
          {showAgents && (
            <button
              className={`nav-item ${current === AGENTS ? "active" : ""}`}
              aria-current={current === AGENTS ? "page" : undefined}
              onClick={() => {
                setAgentRepo(order.includes(active) ? active : order.includes(agentRepo) ? agentRepo : (order[0] ?? ""));
                setActive(AGENTS);
              }}
            >
              <Bot className="nav-icon" size={16} strokeWidth={1.75} aria-hidden />
              <span className="nav-label">Agents</span>
            </button>
          )}
          <button
            className={`nav-item ${current === AGENT_M ? "active" : ""}`}
            aria-current={current === AGENT_M ? "page" : undefined}
            onClick={() => setActive(AGENT_M)}
            title={"Agent M\nAllow or deny the shell commands your agents want to run"}
          >
            <SquareLetterM className="nav-icon" size={16} strokeWidth={1.75} aria-hidden />
            <span className="nav-label">Agent M</span>
            {waitingCommands > 0 && (
              <span className="nav-alert" aria-label={`${waitingCommands} waiting`}>
                {waitingCommands}
              </span>
            )}
          </button>
          {!client.remote && (
            <button
              className="nav-item"
              onClick={() => setSettingsOpen("remote")}
              title={"Remote\nWatch and steer YAAIORCH from your phone (Settings → Remote access)"}
            >
              <Smartphone className="nav-icon" size={16} strokeWidth={1.75} aria-hidden />
              <span className="nav-label">Remote</span>
              {remote?.enabled && <span className={`status ${remote.tunnel.status === "on" ? "done" : "warn"}`} aria-label="remote access is on" />}
              {!!remote?.requests.length && (
                <span className="nav-alert" aria-label={`${remote.requests.length} pairing request`}>
                  {remote.requests.length}
                </span>
              )}
            </button>
          )}
          {!client.remote && (
            <button
              className={`nav-item ${current === ACCOUNTS ? "active" : ""}`}
              aria-current={current === ACCOUNTS ? "page" : undefined}
              onClick={() => setActive(ACCOUNTS)}
              title={"Accounts\nClaude logins: a different account per repo"}
            >
              <UserRound className="nav-icon" size={16} strokeWidth={1.75} aria-hidden />
              <span className="nav-label">Accounts</span>
              {profiles.length > 0 && <span className="nav-meta">{profiles.length + 1}</span>}
            </button>
          )}
          <p className="nav-section">Repos</p>
          {order.map((repo) => {
            const s = sessions[repo];
            if (!s) return null;
            const st = repoStatus(s, now);
            const busy = !!s.state.running || !!s.state.queued || !!s.state.inGroup;
            return (
              <div
                key={repo}
                className={`nav-item repo-item ${repo === current ? "active" : ""}${drag?.repo === repo ? " is-dragging" : ""}${drag?.over === repo && drag.repo !== repo ? (drag.after ? " drop-after" : " drop-before") : ""}`}
                title={`${repo}\n${st.label}${s.state.profile ? `\nClaude account: ${accountName(s.state.profile)}` : ""}\nDrag to reorder (or Alt+↑/↓)`}
                draggable={!client.remote && order.length > 1}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", repo);
                  setDrag({ repo });
                }}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  const box = e.currentTarget.getBoundingClientRect();
                  const after = e.clientY > box.top + box.height / 2;
                  if (drag.over !== repo || drag.after !== after) setDrag({ ...drag, over: repo, after });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag) moveRepo(drag.repo, repo, !!drag.after);
                  setDrag(null);
                }}
                onDragEnd={() => setDrag(null)}
              >
                {!client.remote && order.length > 1 && <GripVertical className="nav-grip" size={14} aria-hidden />}
                <button
                  className="nav-main"
                  aria-current={repo === current ? "page" : undefined}
                  onClick={() => setActive(repo)}
                  onKeyDown={(e) => {
                    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown") || client.remote) return;
                    e.preventDefault();
                    const i = order.indexOf(repo);
                    const j = i + (e.key === "ArrowUp" ? -1 : 1);
                    if (j >= 0 && j < order.length) moveRepo(repo, order[j], e.key === "ArrowDown");
                  }}
                >
                  <RepoAvatar name={baseName(repo)} status={st.tone} flash={flash[repo]} />
                  <span className="nav-text">
                    <span className="nav-label">
                      {baseName(repo)}
                      {s.state.profile && <span className="badge account-tag">{accountName(s.state.profile)}</span>}
                    </span>
                    <span className="nav-sub">{st.label}</span>
                  </span>
                </button>
                <button
                  className="nav-close"
                  disabled={busy}
                  aria-label={`Close ${baseName(repo)}`}
                  title={busy ? "Close\nStop this repo's run before closing the tab." : "Close\nThe repo is not changed."}
                  onClick={() => setClosing(repo)}
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            );
          })}
          {!order.length && <p className="nav-empty">No repo open yet</p>}
          {groups.length > 0 && <p className="nav-section">Groups</p>}
          {groups.map((dir) => {
            const s = sessions[dir];
            const g = s?.state.group;
            if (!s || !g) return null;
            const st = repoStatus(s, now);
            return (
              <div
                key={dir}
                className={`nav-item repo-item ${dir === current ? "active" : ""}`}
                title={[...g.repos.map((r) => `${r.role}: ${r.path}`), st.label].join("\n")}
              >
                <button className="nav-main" aria-current={dir === current ? "page" : undefined} onClick={() => setActive(dir)}>
                  <RepoAvatar name={g.name} status={st.tone} flash={flash[dir]} group />
                  <span className="nav-text">
                    <span className="nav-label">{g.name}</span>
                    <span className="nav-sub">{st.label}</span>
                  </span>
                </button>
              </div>
            );
          })}
          {client.remote ? null : canPickRepo || !adding ? (
            <div className="nav-actions">
              <button className="ghost" onClick={() => (canPickRepo ? addRepo() : setAdding(true))} title={"Open repo\nOpen another repo folder"}>
                <FolderOpen size={15} strokeWidth={1.75} aria-hidden /> Open repo
              </button>
              <button className="ghost" onClick={() => setNewProject(true)} title={"New project\nStart a project from a spec in a new folder"}>
                <FolderPlus size={15} strokeWidth={1.75} aria-hidden /> New project
              </button>
              <button className="ghost" onClick={() => setGroupDialog({})} title={"New group\nOne goal across a backend and a frontend repo"}>
                <Layers size={15} strokeWidth={1.75} aria-hidden /> New group
              </button>
            </div>
          ) : (
            <form
              className="nav-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                addRepo();
              }}
            >
              <input
                autoFocus
                placeholder="Path to the repo folder"
                aria-label="Path to the repo folder"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
              />
              <div className="row">
                <button className="primary" type="submit">
                  Open
                </button>
                <button type="button" onClick={() => setAdding(false)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </nav>

        <div className="sidebar-foot">
          {update && (
            <button
              className="update-notice"
              onClick={() => setAbout(true)}
              title={"Update available\nA newer YAAIORCH is out: see what changed and install it from About"}
            >
              <ArrowUpCircle size={15} aria-hidden />
              <span>Update available</span>
              <span className="update-version">v{update}</span>
            </button>
          )}
          {/* One line: connection and runs, then settings and About; usage bars and today's spend (Limits) under it. */}
          <div className="foot-row foot-status">
            <span className={`dot ${connected ? "on" : ""}`} aria-hidden />
            <span className="muted" title={"Running\nRepos running now / repos allowed to run at once"}>
              {connected ? `${running}/${maxParallel} running${waiting ? ` · ${waiting} waiting` : ""}` : "disconnected"}
            </span>
            {global.keepAwake && running > 0 && (
              <span className="awake-mark" title={"Keep computer awake\nOn: this computer will not sleep while runs go on"}>
                <Coffee size={13} aria-hidden />
              </span>
            )}
            <span className="spacer" />
            {!client.remote && (
              <button
                ref={settingsButton}
                className="ghost icon-button"
                aria-label="Settings"
                title={
                  "Settings\nParallel runs, notifications, keep awake, limits, defaults for new repos, each Claude account's MCP servers and plugins, remote access"
                }
                onClick={() => setSettingsOpen("general")}
              >
                <Settings2 size={16} aria-hidden />
              </button>
            )}
            <button ref={aboutButton} className="ghost icon-button" aria-label="About YAAIORCH" title="About YAAIORCH" onClick={() => setAbout(true)}>
              <Info size={16} aria-hidden />
            </button>
          </div>
          {(() => {
            // The usage of the account the open repo runs on (the default one elsewhere, and for a profile that is
            // gone: the bars are then labelled as the default account's, which they are).
            const profile = sessions[current]?.state.profile ?? "";
            const key = global.accounts?.[profile] ? profile : "";
            const usage = global.accounts?.[key]?.usage ?? global.usage;
            return (
              <UsageBars
                usage={usage}
                caps={global.usageCap}
                now={now}
                account={profiles.length ? accountName(key) : undefined}
                onRefresh={viewOnly ? undefined : () => guard(() => transport.refreshUsage(key))}
              />
            );
          })()}
          <fieldset className="contents" disabled={client.remote}>
            <Limits g={global} onOpen={client.remote ? undefined : () => setSettingsOpen("limits")} />
          </fieldset>
        </div>
      </aside>

      <Toaster />
      <TooltipLayer />
      {mission && (
        <MissionControl
          sessions={sessions}
          keys={[...order, ...groups]}
          global={global}
          accounts={profiles.length ? ["", ...profiles.map((p) => p.id)].map((key) => ({ key, name: accountName(key) })) : []}
          onOpen={setActive}
          onClose={() => setMission(false)}
        />
      )}
      <main className="main">
        <ErrorBoundary resetKey={current}>
          {settingsOpen && !client.remote && (
            <SettingsDialog
              key={settingsOpen}
              initial={settingsOpen}
              limits={
                <LimitsSettings
                  g={global}
                  profiles={profiles}
                  now={now}
                  onBudget={(account, v) =>
                    guard(() =>
                      account === ""
                        ? transport.setDailyBudget(v)
                        : transport.saveProfiles(
                            profiles.map(({ id, name, configDir, dailyBudget }) => ({
                              id,
                              name,
                              configDir,
                              dailyBudget: id === account ? (v ?? undefined) : dailyBudget,
                            })),
                          ),
                    )
                  }
                  onCap={(w, v) => guard(() => transport.setUsageCap({ ...global.usageCap, [w]: v }))}
                />
              }
              remote={<RemoteAccess remote={remote} guard={guard} />}
              general={
                <>
                  <label
                    className="setting-row"
                    title={
                      "Parallel runs\nHow many repos may run at the same time; further starts wait for a free slot. Repos on one Claude account share its usage limit."
                    }
                  >
                    <span className="setting-text">
                      <span className="setting-name">Parallel runs</span>
                      <span className="setting-hint">Repos that may run at once</span>
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={maxParallel}
                      onChange={(e) => {
                        const n = Math.round(Number(e.target.value));
                        if (n >= 1 && n <= 16) guard(() => setMaxParallel(n));
                      }}
                    />
                  </label>
                  <label
                    className="setting-row"
                    title={
                      "Notify\nA desktop notification when a goal passes or fails, an agent or plan needs your input, or a run waits for the usage limit (only while this window is not in front)"
                    }
                  >
                    <span className="setting-text">
                      <span className="setting-name">Notify</span>
                      <span className="setting-hint">When a goal ends or needs you</span>
                    </span>
                    <input type="checkbox" role="switch" checked={notifyOn} onChange={(e) => void setNotifyOn(e.target.checked).then(setNotifyOnState)} />
                  </label>
                  <label
                    className="setting-row"
                    title={
                      "Keep computer awake\nWhile a goal, queue, new project or group goal runs, this computer does not go to sleep on its own, so a run waiting out the usage limit carries on after the reset. The screen may still turn off; closing a laptop's lid or choosing Sleep still sleeps it. Applies to runs started from now on."
                    }
                  >
                    <span className="setting-text">
                      <span className="setting-name">Keep computer awake</span>
                      <span className="setting-hint">{global.keepAwake && running > 0 ? "Awake now, while runs go on" : "While runs go on"}</span>
                    </span>
                    <input type="checkbox" role="switch" checked={global.keepAwake} onChange={(e) => guard(() => transport.setKeepAwake(e.target.checked))} />
                  </label>
                </>
              }
              profiles={profiles}
              repos={order}
              currentRepo={order.includes(current) ? current : null}
              profileOfRepo={(repo) => sessions[repo]?.state.profile ?? null}
              onAccounts={() => setActive(ACCOUNTS)}
              onClose={() => {
                setSettingsOpen(null);
                settingsButton.current?.focus();
              }}
            />
          )}
          {about && (
            <About
              busy={running > 0}
              onClose={() => {
                setAbout(false);
                aboutButton.current?.focus();
              }}
            />
          )}
          {closing && (
            <ConfirmDialog
              title={`Close ${baseName(closing)}?`}
              confirmLabel="Close repo"
              onCancel={() => setClosing("")}
              onConfirm={() => {
                const repo = closing;
                setClosing("");
                void guard(() => transport.removeRepo(repo));
              }}
            >
              <p className="muted">
                Its tab closes; the folder, its queue and its history stay as they are. Open it again any time with <b>Open repo</b>.
              </p>
            </ConfirmDialog>
          )}
          {quitGuard.asking && (
            <ConfirmDialog
              title="Quit YAAIORCH?"
              confirmLabel="Stop runs and quit"
              danger
              onCancel={quitGuard.cancel}
              onConfirm={quitGuard.quit}
              secondary={{ label: "Keep running in tray", onClick: quitGuard.keepRunning }}
            >
              <p className="muted">
                {[desktop.running && `${desktop.running} running`, desktop.queued && `${desktop.queued} waiting to start`].filter(Boolean).join(", ")}. Quitting
                stops them now. Or keep them running with the window hidden: the tray icon brings it back.
              </p>
            </ConfirmDialog>
          )}
          {groupDialog && (
            <GroupDialog
              initial={groupDialog.initial}
              repos={order}
              onClose={() => setGroupDialog(null)}
              onSaved={(name) => {
                setGroupDialog(null);
                setSavedGroup(name);
              }}
            />
          )}
          {newProject && (
            <NewProjectDialog
              onClose={() => setNewProject(false)}
              onCreated={(repo) => {
                setNewProject(false);
                setActive(repo);
              }}
            />
          )}

          {!connected && startError && (
            <section className="callout bad banner" role="alert">
              <div className="callout-text">
                <strong>Not connected</strong>
                <span>{startError}</span>
              </div>
            </section>
          )}
          {!client.remote && <PairRequests remote={remote} guard={guard} />}
          {client.remote && (
            <section className="callout banner" role="status">
              <div className="callout-text">
                <strong>
                  Remote: {client.name} · {client.role === "control" ? "control" : "view only"}
                </strong>
                <span>
                  {client.role === "control"
                    ? "You can start, stop, approve and answer. Opening repos, limits and paired devices stay on the PC."
                    : "You can watch everything here. To act from this device, switch on Control for it on the PC."}
                </span>
              </div>
            </section>
          )}
          {Object.entries(global.accounts ?? { "": global }).map(([key, acct]) => {
            // One set of banners per Claude account; with profiles, each names its account and clears only it.
            const on = profiles.length ? ` on ${accountName(key)}` : "";
            const clear = () => transport.clearLimit(profiles.length ? key : undefined);
            const o = overCap({ ...global, usage: acct.usage }, now);
            return (
              <div key={`limits-${key}`} className="contents">
                {acct.usageLimit && acct.usageLimit.until > now && (
                  <section className="callout warn banner" role="status">
                    <div className="callout-text">
                      <strong>Claude usage limit reached{on}</strong>
                      <span>
                        in {baseName(acct.usageLimit.repo)}. New runs on {profiles.length ? "this account" : "the same Claude account"} wait until{" "}
                        {clock(acct.usageLimit.until)}; running ones wait on their own.
                      </span>
                    </div>
                    <button onClick={() => guard(clear)} title={"Try now\nStart waiting runs now; if the limit is still on, they hit it again and wait."}>
                      Try now
                    </button>
                  </section>
                )}
                {o && (
                  <section className="callout warn banner" role="status">
                    <div className="callout-text">
                      <strong>Usage cap reached{on}</strong>
                      <span>
                        Claude {o.label} usage is at {o.pct}% (your cap: {o.cap}%). New runs wait and running goals pause before their next agent call until{" "}
                        {clock(o.resetsAt)}.
                      </span>
                    </div>
                    <button
                      onClick={() => guard(clear)}
                      title={"Try now\nForget the reading and start waiting runs now; the next agent call reads the usage again."}
                    >
                      Try now
                    </button>
                  </section>
                )}
                {acct.budget.limit !== null && acct.budget.spent >= acct.budget.limit && (
                  <section className="callout bad banner" role="status">
                    <div className="callout-text">
                      <strong>Daily budget used up{on}</strong>
                      <span>
                        {usd(acct.budget.spent)} of {usd(acct.budget.limit)} spent today. New runs wait until tomorrow; raise or clear{" "}
                        {key ? "its budget on the Accounts page" : <em>Daily $</em>} to continue now.
                      </span>
                    </div>
                  </section>
                )}
              </div>
            );
          })}

          <fieldset className="contents" disabled={viewOnly}>
            {current === ACCOUNTS && (
              <AccountsPage
                profiles={profiles}
                accounts={accounts}
                refresh={refreshAccounts}
                sessions={sessions}
                order={order}
                global={global}
                now={now}
                guard={guard}
              />
            )}
            {order.length === 0 && !newProject && current !== AGENT_M && current !== ACCOUNTS && !groups.includes(current) && (
              <section className="empty-state">
                <img src="/logo-64.png" alt="" width={48} height={48} />
                <h2>No repo open</h2>
                <p className="muted">
                  Open a git repo, or start a new project from a spec. Each repo gets its own queue and log; up to {maxParallel} run at the same time.
                </p>
                <div className="row">
                  <button className="primary" onClick={() => (canPickRepo ? addRepo() : setAdding(true))}>
                    Open repo
                  </button>
                  <button onClick={() => setNewProject(true)}>New project</button>
                </div>
              </section>
            )}

            {showOverview && current === OVERVIEW && (
              <Overview sessions={sessions} order={order} now={now} onOpen={setActive} onStop={(repo) => guard(() => transport.call("stop", { repo }))} />
            )}

            {current === AGENTS && <AgentsPage repos={order} repo={agentRepo} onRepoChange={setAgentRepo} />}

            {current === AGENT_M && (
              <AgentMPanel
                sessions={sessions}
                order={order}
                decide={(repo, id, decision) => transport.call("decide-command", { repo, id, decision })}
                chat={agentMChat}
                profiles={client.remote ? [] : profiles}
                onAccounts={client.remote ? undefined : () => setActive(ACCOUNTS)}
              />
            )}

            {order.map(
              (repo) =>
                sessions[repo] && (
                  <RepoView
                    key={repo}
                    session={sessions[repo]}
                    hidden={repo !== current}
                    profiles={profiles}
                    onAccounts={client.remote ? undefined : openAccounts}
                  />
                ),
            )}
            {groups.map(
              (dir) =>
                sessions[dir]?.state.group && (
                  <GroupView
                    key={dir}
                    session={sessions[dir]}
                    sessions={sessions}
                    hidden={dir !== current}
                    onOpenRepo={setActive}
                    onEdit={(initial) => setGroupDialog({ initial })}
                    accountName={accountName}
                  />
                ),
            )}
          </fieldset>
        </ErrorBoundary>
      </main>
    </div>
  );
}
