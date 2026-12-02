// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "./useOrch";
import type { AgentCommand, Profile } from "./types";
import { baseName } from "./repoStatus";
import { transport } from "./transport";
import { Markdown } from "./AgentText";
import { AccountMenu } from "./AccountMenu";
import { tip } from "./tip";
import "./AgentM.scss";

export type CommandDecision = "allow" | "always" | "prefix" | "deny";
type Decide = (repo: string, id: string, decision: CommandDecision) => Promise<boolean>;

const OUTCOME: Record<string, { label: string; tone: string }> = {
  allow: { label: "allowed", tone: "done" },
  always: { label: "always allowed", tone: "done" },
  prefix: { label: "allowed with any arguments", tone: "done" },
  auto: { label: "allowed by Agent M", tone: "done" },
  deny: { label: "denied", tone: "failed" },
  timeout: { label: "no answer, denied", tone: "failed" },
  cancelled: { label: "run stopped", tone: "" },
};

/** Commands still waiting in running runs, oldest first, and the answered ones (newest first). */
export function commandsOf(sessions: Record<string, Session>, order: string[]) {
  const waiting: { repo: string; c: AgentCommand }[] = [];
  const answered: { repo: string; c: AgentCommand }[] = [];
  for (const repo of order) {
    const run = sessions[repo]?.run;
    for (const c of run?.commands ?? []) {
      if (!c.decision && run?.status === "running") waiting.push({ repo, c });
      else answered.push({ repo, c: c.decision ? c : { ...c, decision: "cancelled" } });
    }
  }
  return { waiting, answered: answered.reverse() };
}

const RISK: Record<string, { label: string; tone: string }> = {
  low: { label: "low risk", tone: "done" },
  medium: { label: "medium risk", tone: "warn" },
  high: { label: "high risk", tone: "failed" },
};

/** Agent M's check under a command: what it does and its risk, or that it is still checking (or could not). */
function CommandReviewLine({ command }: { command: AgentCommand }) {
  const r = command.review;
  if (!r) return command.checking && !command.decision ? <p className="command-review muted">Agent M is checking this command…</p> : null;
  if (r.error) return <p className="command-review muted">Agent M could not check this command: {r.error}</p>;
  const risk = r.risk ? RISK[r.risk] : undefined;
  return (
    <div className="command-review">
      <p>
        {risk && (
          <span className={`badge ${risk.tone}`} title={r.reason ? tip("Agent M's rating", r.reason) : undefined}>
            {risk.label}
          </span>
        )}{" "}
        <span className="md-inline">{r.summary}</span>
      </p>
      {r.manual && !command.decision && <p className="muted">Left to you: {r.manual}.</p>}
    </div>
  );
}

/** One command an agent wants to run: who asks, why, the exact command, and (while it waits) the answers. */
export function CommandCard({ repo, command, showRepo, onDecide }: { repo: string; command: AgentCommand; showRepo?: boolean; onDecide?: Decide }) {
  const [busy, setBusy] = useState(false);
  const [confirmPrefix, setConfirmPrefix] = useState(false);
  const decide = async (d: CommandDecision) => {
    setBusy(true);
    if (!(await onDecide?.(repo, command.id, d))) setBusy(false);
  };
  const outcome = command.decision ? (OUTCOME[command.decision] ?? { label: command.decision, tone: "" }) : null;
  return (
    <div className={`approval command-card ${outcome ? "answered" : ""}`}>
      <div className="row">
        <strong>
          {showRepo && `${baseName(repo)} · `}
          {command.agent}
          {command.round ? ` · Round ${command.round}` : ""}
        </strong>
        <span className={`badge ${outcome ? outcome.tone : "warn"}`}>{outcome ? outcome.label : "waiting for you"}</span>
      </div>
      {command.description && <p>{command.description}</p>}
      <pre className="command-line" aria-label={`${command.tool} command`}>
        <span className="muted">{command.tool === "PowerShell" ? "PS> " : "$ "}</span>
        {command.command}
      </pre>
      <CommandReviewLine command={command} />
      {!outcome && onDecide && confirmPrefix && command.prefix && (
        <div className="prefix-confirm" role="group" aria-label={`Allow every ${command.prefix} command`}>
          <p>
            Every <code>{command.prefix} …</code> command will run in this repo without asking, now and in later runs, whatever follows it. For{" "}
            <code>npm install</code> that means any package an agent picks, and installing one runs its scripts on your machine. Remove the rule under
            Always-allowed commands in the run settings.
          </p>
          <div className="row">
            <button className="primary" disabled={busy} onClick={() => decide("prefix")}>
              Allow every {command.prefix} …
            </button>
            <button className="ghost" disabled={busy} onClick={() => setConfirmPrefix(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {!outcome && onDecide && !confirmPrefix && (
        <div className="row">
          <button className="primary" disabled={busy} onClick={() => decide("allow")}>
            Allow
          </button>
          {!command.noAlways && (
            <button
              disabled={busy}
              onClick={() => decide("always")}
              title={"Always allow\nAllow it now, and this exact command in later runs of this repo without asking (config.json allow)."}
            >
              Always allow
            </button>
          )}
          {command.prefix && (
            <button
              disabled={busy}
              onClick={() => setConfirmPrefix(true)}
              title={`Always allow ${command.prefix} …\nAllow it now, and every command starting with "${command.prefix}" in later runs of this repo, whatever follows (config.json allow).`}
            >
              Always allow {command.prefix} …
            </button>
          )}
          <button className="danger" disabled={busy} onClick={() => decide("deny")}>
            Deny
          </button>
        </div>
      )}
    </div>
  );
}

/** One line of the Agent M conversation. */
export type ChatMessage = { role: "you" | "agent"; text: string; cost?: number; error?: boolean };

/** The conversation with Agent M, kept by the app so it survives switching pages. */
export function useAgentMChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const session = useRef<string | undefined>(undefined);
  /** The Claude account Agent M runs on (profile id, null: the default). Its sessions live in that account's folder. */
  const [profile, setProfileState] = useState<string | null>(null);
  const profileRef = useRef<string | null>(null);
  const ask = useCallback(async (question: string) => {
    const q = question.trim();
    if (!q) return;
    setMessages((m) => [...m, { role: "you", text: q }]);
    setBusy(true);
    try {
      const r = await transport.agentMAsk(q, session.current, profileRef.current);
      session.current = r.session ?? session.current;
      setMessages((m) => [...m, { role: "agent", text: r.answer, cost: r.cost }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "agent", text: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  }, []);
  const reset = useCallback(() => {
    session.current = undefined;
    setMessages([]);
  }, []);
  /** Another account: a new conversation (the old one's session belongs to the other account's folder). */
  const setProfile = useCallback(
    (p: string | null) => {
      if (p === profileRef.current) return;
      profileRef.current = p;
      setProfileState(p);
      reset();
    },
    [reset],
  );
  return { messages, busy, ask, reset, profile, setProfile };
}
export type AgentMChat = ReturnType<typeof useAgentMChat>;

const SUGGESTIONS = ["Which MCP servers are connected?", "Why did the last run fail?", "What is left in my queues?", "Is my setup ready to run agents?"];

function Chat({ chat, profiles, onAccounts }: { chat: AgentMChat; profiles: Profile[]; onAccounts?: () => void }) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  // A block body: scrollIntoView returns a Promise in newer browsers, and React would call a returned value as the cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [chat.messages.length, chat.busy]);
  const send = (q: string) => {
    if (!q.trim() || chat.busy) return;
    setText("");
    void chat.ask(q);
  };
  return (
    <section className="card agent-m-chat" aria-label="Ask Agent M">
      <div className="card-head">
        <h3>Ask Agent M</h3>
        {onAccounts && (
          <AccountMenu
            value={chat.profile}
            profiles={profiles}
            disabled={chat.busy}
            title={"Claude account\nThe account Agent M uses: its login, plugins and MCP servers, and its cost. Switching starts a new conversation."}
            onPick={chat.setProfile}
            onManage={onAccounts}
          />
        )}
        {chat.messages.length > 0 && (
          <button className="ghost" disabled={chat.busy} onClick={chat.reset}>
            New conversation
          </button>
        )}
      </div>
      <div className="agent-m-messages" aria-live="polite">
        {chat.messages.length === 0 && (
          <div className="agent-m-suggestions">
            <p className="muted">Questions about your setup, tools, plugins, MCP servers, repos, queues and runs.</p>
            <div className="row">
              {SUGGESTIONS.map((s) => (
                <button key={s} disabled={chat.busy} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.messages.map((m, i) => (
          <div key={i} className={`agent-m-msg ${m.role} ${m.error ? "error" : ""}`}>
            <span className="who">{m.role === "you" ? "You" : "Agent M"}</span>
            {m.role === "agent" && !m.error ? <Markdown text={m.text} /> : <p>{m.text}</p>}
            {m.cost !== undefined && m.cost > 0 && <span className="muted cost">${m.cost.toFixed(3)}</span>}
          </div>
        ))}
        {chat.busy && (
          <div className="agent-m-msg agent">
            <span className="who">Agent M</span>
            <p className="muted">Looking at your repos…</p>
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        className="agent-m-ask"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <textarea
          aria-label="Question for Agent M"
          placeholder="Ask about your setup or repos (Enter sends, Shift+Enter for a new line)"
          rows={2}
          maxLength={4000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
        />
        <button className="primary" type="submit" disabled={chat.busy || !text.trim()}>
          {chat.busy ? "Thinking…" : "Ask"}
        </button>
      </form>
      <p className="muted small">Haiku reads your repos to answer and never changes them. Its cost counts toward the daily budget of the account it runs on.</p>
    </section>
  );
}

/** Agent M: answers questions about the setup and repos, and every repo's agents ask here before a shell command runs (--commands). */
export function AgentMPanel({
  sessions,
  order,
  decide,
  chat,
  profiles = [],
  onAccounts,
}: {
  sessions: Record<string, Session>;
  order: string[];
  /** Sends the answer; throws when orch refuses it (already answered, run gone). */
  decide: (repo: string, id: string, decision: CommandDecision) => Promise<void>;
  chat: AgentMChat;
  /** Claude profiles Agent M may run on, besides the default account. */
  profiles?: Profile[];
  /** Opens the Accounts page (the PC only; without it, no picker). */
  onAccounts?: () => void;
}) {
  const { waiting, answered } = commandsOf(sessions, order);
  const [error, setError] = useState("");
  // Gather the machine status now, while the user reads or types, so the first answer does not wait for it.
  useEffect(() => {
    transport.agentMWarm(chat.profile).catch(() => {
      /* only a head start: asking still works without it */
    });
  }, [chat.profile]);
  const onDecide: Decide = async (repo, id, decision) => {
    setError("");
    try {
      await decide(repo, id, decision);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };
  return (
    <div className="agent-m-page">
      <header className="page-head">
        <div className="page-title">
          <h2>Agent M</h2>
          <p className="muted">Ask about your setup and repos, and allow or deny the shell commands your agents want to run.</p>
        </div>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {waiting.length > 0 && (
        <section className="agent-m-list" aria-label="Commands waiting for you">
          <h3>Waiting for you</h3>
          {waiting.map(({ repo, c }) => (
            <CommandCard key={`${repo}:${c.id}`} repo={repo} command={c} showRepo onDecide={onDecide} />
          ))}
        </section>
      )}

      <Chat chat={chat} profiles={profiles} onAccounts={onAccounts} />

      <section className="agent-m-list" aria-label="Commands">
        {waiting.length === 0 && (
          <p className="muted small">
            No command is waiting. Agents ask here when a run has <strong>Commands via Agent M</strong> on (run settings, or <code>--commands</code>). Only
            implementers ask; the architect, QA and reviewers stay read-only. An unanswered command is denied after 10 minutes.
          </p>
        )}
        {answered.length > 0 && (
          <details>
            <summary>Answered commands ({answered.length})</summary>
            <div className="agent-m-list">
              {answered.slice(0, 20).map(({ repo, c }) => (
                <CommandCard key={`${repo}:${c.id}`} repo={repo} command={c} showRepo />
              ))}
            </div>
          </details>
        )}
      </section>
    </div>
  );
}
