// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useState } from "react";
import type { AgentRoster, RosterEntry } from "./types";
import { transport } from "./transport";
import { baseName } from "./repoStatus";
import { PickMenu } from "./PickMenu";
import { tip } from "./tip";

const promptOf = (content: string) => content.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, "").trimStart();
const descriptionOf = (content: string, fallback: string) =>
  /^description:\s*(.*)$/m.exec(/^---\r?\n([\s\S]*?)\r?\n---/.exec(content)?.[1] ?? "")?.[1] ?? fallback;

function sourceLabel(source: RosterEntry["source"]) {
  return source === "builtin" ? "Built-in" : source === "user" ? "User-level" : "Project";
}

export function AgentsPage({ repos, repo, onRepoChange }: { repos: string[]; repo: string; onRepoChange: (repo: string) => void }) {
  const [roster, setRoster] = useState<AgentRoster | null>(null);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setRoster(null);
    setError("");
    setLoading(true);
    setEditing(false);
    if (!repo) {
      setLoading(false);
      return;
    }
    transport.agents(repo).then(
      (data) => {
        if (!active) return;
        setRoster(data);
        setSelected((name) => (data.agents.some((a) => a.name === name) ? name : (data.agents[0]?.name ?? "")));
        setLoading(false);
      },
      (e) => {
        if (!active) return;
        setError((e as Error).message);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [repo, refresh]);

  const agent = roster?.agents.find((a) => a.name === selected);
  const customAgents = roster?.agents.filter((item) => item.source !== "builtin") ?? [];
  const swap = roster?.swap?.[agent?.name ?? ""];
  const offSkills = new Set(roster?.disabled?.skills ?? []);
  const offAgents = new Set(roster?.disabled?.agents ?? []);
  /** The built-in role a custom agent stands in for, if any: it cannot be turned off while swapped in. */
  const roleOf = (name: string) => Object.entries(roster?.swap ?? {}).find(([, target]) => target === name)?.[0];
  const toggle = async (kind: "skill" | "agent", name: string, enabled: boolean) => {
    setSaving(true);
    setError("");
    try {
      await transport.toggleRoster(repo, kind, name, enabled);
      setRefresh((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const startEdit = (entry?: RosterEntry) => {
    setError("");
    if (!entry) setSelected("");
    setDraftName(entry?.name ?? "");
    setDraftDescription(entry ? descriptionOf(entry.content, entry.description) : "");
    setDraftPrompt(entry ? promptOf(entry.content) : "");
    setEditing(true);
  };
  const save = async () => {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(draftName.trim())) {
      setError("Use a name starting with a letter or number; letters, numbers, dashes and underscores are allowed.");
      return;
    }
    if (!draftDescription.trim() || !draftPrompt.trim()) {
      setError("Add a description and agent instructions before saving.");
      return;
    }
    setSaving(true);
    setError("");
    const name = draftName.trim();
    const content = `---\nname: ${name}\ndescription: ${draftDescription.trim()}\n---\n\n${draftPrompt.trim()}\n`;
    try {
      await transport.saveAgent(repo, name, content);
      setSelected(name);
      setEditing(false);
      setRefresh((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const setSwap = async (target?: string) => {
    if (!agent) return;
    setSaving(true);
    setError("");
    try {
      await transport.swapAgent(repo, agent.name, target);
      setRefresh((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="agents-page">
      <header className="page-head">
        <div className="page-title">
          <h2>Agent roster</h2>
          <p className="muted">Agents and skills available to this repo’s architect. Turn custom agents and skills off per repo.</p>
        </div>
        <div className="page-actions">
          <div className="pick-field">
            Repo
            <PickMenu
              label="Repo for agent roster"
              value={repo}
              title={repo}
              // The parent folder tells apart repos that share a name.
              options={repos.map((path) => ({ value: path, label: baseName(path), note: baseName(path.replace(/[\\/][^\\/]+[\\/]?$/, "")) }))}
              align="right"
              onPick={onRepoChange}
            />
          </div>
          <button disabled={loading || saving} onClick={() => setRefresh((n) => n + 1)}>
            Refresh
          </button>
        </div>
      </header>

      <p className="muted agent-scope">
        Edits are saved as repo-local overrides in <code>.claude/agents/</code>; built-in and user-level definitions are not changed.
      </p>
      {error && (
        <p className="error callout" role="alert">
          {error}
        </p>
      )}
      {loading && <p className="muted">Discovering agents and skills…</p>}
      {!loading && !roster && !error && <p className="empty">Open a repo to view its agents.</p>}

      {roster && (
        <>
          <section className="card">
            <div className="card-head">
              <h3>Agents</h3>
              <span className="count">{roster.agents.length}</span>
              <span className="spacer" />
              <button onClick={() => startEdit()}>+ New agent</button>
            </div>
            <div className="agent-layout">
              <div className="agent-list" aria-label="Agents">
                {roster.agents.map((item) => (
                  <button
                    key={item.name}
                    className={`agent-choice ${selected === item.name && !editing ? "selected" : ""}`}
                    aria-pressed={selected === item.name && !editing}
                    onClick={() => {
                      setSelected(item.name);
                      setEditing(false);
                    }}
                  >
                    <span className="agent-choice-head">
                      <strong>{item.name}</strong>
                      {offAgents.has(item.name) && <span className="badge failed">off</span>}
                      <span className={`badge ${item.source === "project" ? "done" : ""}`}>{sourceLabel(item.source)}</span>
                    </span>
                    <span className="muted">{item.description || "No description"}</span>
                  </button>
                ))}
                {!roster.agents.length && <p className="empty">No agents discovered.</p>}
              </div>
              <div className="agent-detail">
                {editing ? (
                  <>
                    <div className="card-head">
                      <h3>{selected ? (agent?.source === "project" ? "Edit agent" : "Create project override") : "New agent"}</h3>
                      <span className="spacer" />
                      <button disabled={saving} onClick={() => setEditing(false)}>
                        Cancel
                      </button>
                      <button className="primary" disabled={saving} onClick={save}>
                        {saving ? "Saving…" : "Save to repo"}
                      </button>
                    </div>
                    <label className="agent-field">
                      Name
                      <input value={draftName} disabled={!!selected} onChange={(e) => setDraftName(e.target.value)} />
                    </label>
                    <label className="agent-field">
                      Description
                      <input value={draftDescription} onChange={(e) => setDraftDescription(e.target.value)} maxLength={500} />
                    </label>
                    <label className="agent-field">
                      Instructions
                      <textarea value={draftPrompt} onChange={(e) => setDraftPrompt(e.target.value)} rows={18} />
                    </label>
                  </>
                ) : agent ? (
                  <>
                    <div className="card-head">
                      <h3>{agent.name}</h3>
                      <span className="badge">{sourceLabel(agent.source)}</span>
                      <span className="spacer" />
                      <button onClick={() => startEdit(agent)}>{agent.source === "project" ? "Edit" : "Create project override"}</button>
                    </div>
                    <p className="muted">{agent.description || "No description"}</p>
                    {agent.source !== "builtin" && (
                      <label
                        className="check switch agent-enabled"
                        title={
                          roleOf(agent.name)
                            ? `In use\nUsed in the ${roleOf(agent.name)} role; unswap it first.`
                            : "Use in this repo\nOff: the architect never gives this agent a task in this repo."
                        }
                      >
                        <input
                          type="checkbox"
                          role="switch"
                          checked={!offAgents.has(agent.name)}
                          disabled={saving || (!!roleOf(agent.name) && !offAgents.has(agent.name))}
                          onChange={(e) => toggle("agent", agent.name, e.target.checked)}
                        />{" "}
                        Use in this repo
                      </label>
                    )}
                    {agent.source === "builtin" && (
                      <div className="agent-swap">
                        <div className="pick-field">
                          Use instead
                          <PickMenu
                            label={`Agent to use instead of ${agent.name}`}
                            value={swap ?? ""}
                            disabled={saving}
                            options={[
                              { value: "", label: `Built-in ${agent.name}` },
                              // A swap to an agent that is no longer there still shows, checked, so it can be undone.
                              ...(swap && !customAgents.some((item) => item.name === swap) ? [{ value: swap, label: swap, note: "not found" }] : []),
                              ...customAgents.map((item) => ({ value: item.name, label: item.name, note: sourceLabel(item.source) })),
                            ]}
                            onPick={(v) => setSwap(v || undefined)}
                          />
                        </div>
                        {swap && (
                          <button disabled={saving} onClick={() => setSwap()}>
                            Use built-in
                          </button>
                        )}
                      </div>
                    )}
                    <pre className="agent-prompt">{promptOf(agent.content) || "No instructions provided."}</pre>
                  </>
                ) : (
                  <p className="empty">Select an agent to view its instructions.</p>
                )}
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h3>Discovered skills</h3>
              <span className="count">
                {offSkills.size
                  ? `${roster.skills.length - roster.skills.filter((x) => offSkills.has(x.name)).length} of ${roster.skills.length} on`
                  : roster.skills.length}
              </span>
            </div>
            <p className="muted">
              A skill turned off is hidden from every agent in this repo and never offered to the architect. Plugin skills follow their plugin (Run settings).
            </p>
            {roster.skills.length ? (
              <ul className="roster-skills">
                {roster.skills.map((skill) => (
                  <li key={skill.name} className={offSkills.has(skill.name) ? "off" : undefined}>
                    <div>
                      <strong>{skill.name}</strong>
                      <p className="muted">{skill.description || "No description"}</p>
                    </div>
                    <span
                      className={`badge ${skill.source === "project" ? "done" : ""}`}
                      title={
                        skill.source === "plugin"
                          ? tip("Skill from Plugin", `Turn off the ${skill.name.split(":")[0]} plugin in Run settings to disable this skill.`)
                          : undefined
                      }
                    >
                      {skill.source === "project" ? "Project" : skill.source === "plugin" ? "Skill from Plugin" : "User-level"}
                    </span>
                    {skill.source !== "plugin" && (
                      <label className="check switch" title={offSkills.has(skill.name) ? "Off in this repo" : "On in this repo"}>
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={`Use ${skill.name} in this repo`}
                          checked={!offSkills.has(skill.name)}
                          disabled={saving}
                          onChange={(e) => toggle("skill", skill.name, e.target.checked)}
                        />
                      </label>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty">No skills discovered in this repo or your Claude Code user folder.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
