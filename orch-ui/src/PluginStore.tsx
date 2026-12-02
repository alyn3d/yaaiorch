// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useState } from "react";
import { Download, Search, Trash2 } from "lucide-react";
import { transport } from "./transport";
import type { PluginFound, Profile } from "./types";
import { AccountMenu } from "./AccountMenu";
import { tip } from "./tip";

const count = (n?: number) => (n === undefined ? "" : n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k installs` : `${n} installs`);

/**
 * One Claude account's plugins: search its marketplaces (installed ones first), install, switch on or off, uninstall.
 * Plugins belong to an account like its MCP servers; a repo's run settings still choose which ones its agents load.
 */
export function PluginStore({ profiles, initialProfile, onAccounts }: { profiles: Profile[]; initialProfile: string | null; onAccounts: () => void }) {
  const [profile, setProfile] = useState<string | null>(initialProfile);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PluginFound[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const accountName = profiles.find((p) => p.id === profile)?.name ?? "Default";

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    transport.pluginSearch(profile, query).then(
      (f) => (setFound(f), setLoading(false)),
      (e) => (setFound(null), setError((e as Error).message), setLoading(false)),
    );
  }, [profile, query]);
  useEffect(() => load(), [load]);

  const act = async (p: PluginFound, action: "install" | "uninstall" | "enable" | "disable") => {
    setBusy(p.id);
    setError("");
    try {
      await transport.pluginAction({ profile, action, id: p.id });
      setConfirm("");
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="mcp-panel">
      <p className="dialog-intro">
        Plugins add skills, agents, hooks and MCP servers to Claude Code. <strong>Each Claude account has its own</strong>, from the marketplaces it has added.
        Which ones a repo&apos;s agents load is set in its run settings.
      </p>
      <div className="mcp-toolbar">
        <div className="field" title={tip("Account", "Whose plugins to show and change: each Claude account (profile) keeps its own.")}>
          <span className="field-label">Account</span>
          <AccountMenu value={profile} profiles={profiles} title="Claude account" onPick={setProfile} onManage={onAccounts} />
        </div>
        <form
          className="search-row grow"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q.trim());
          }}
        >
          <Search size={15} aria-hidden className="muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="figma, testing, security…" aria-label="Search plugins" spellCheck={false} />
          <button type="submit" disabled={loading}>
            Search
          </button>
        </form>
      </div>
      {error && <p className="error">{error}</p>}
      {loading && !found && <p className="muted">Reading {accountName}&apos;s marketplaces…</p>}
      {found && !found.length && (
        <p className="muted">
          No plugin matches “{query}” in {accountName}&apos;s marketplaces.
        </p>
      )}
      {found && found.length > 0 && (
        <section className="dialog-section mcp-group">
          <h3>{query ? `Matching “${query}”` : "Installed, then the most installed"}</h3>
          {found.map((p) => (
            <div className="mcp-row" key={p.id}>
              <div className="mcp-main">
                <div className="row">
                  <strong className="mcp-name">{p.name}</strong>
                  {p.installed && <span className={`badge ${p.enabled ? "done" : ""}`}>{p.enabled ? "on" : "off"}</span>}
                  <span className="muted mcp-transport">{p.marketplace}</span>
                  {p.installs !== undefined && <span className="muted mcp-transport">{count(p.installs)}</span>}
                </div>
                {p.description && <span className="mcp-desc">{p.description}</span>}
              </div>
              <div className="mcp-actions">
                {p.installed ? (
                  <>
                    <label title={tip(p.enabled ? "On" : "Off", `Switch ${p.name} ${p.enabled ? "off" : "on"} for every session of ${accountName}.`)}>
                      <input
                        type="checkbox"
                        role="switch"
                        checked={!!p.enabled}
                        disabled={busy === p.id}
                        aria-label={`${p.name} on`}
                        onChange={(e) => void act(p, e.target.checked ? "enable" : "disable")}
                      />
                    </label>
                    {confirm === `rm:${p.id}` ? (
                      <>
                        <button className="danger" disabled={busy === p.id} onClick={() => void act(p, "uninstall")}>
                          Uninstall
                        </button>
                        <button className="ghost" onClick={() => setConfirm("")}>
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        className="ghost icon-button"
                        aria-label={`Uninstall ${p.name}`}
                        title={tip("Uninstall", `Remove ${p.name} from ${accountName}.`)}
                        onClick={() => setConfirm(`rm:${p.id}`)}
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                    )}
                  </>
                ) : confirm === `in:${p.id}` ? (
                  <div className="plugin-confirm">
                    <span className="muted">Runs its hooks and servers in every {accountName} session.</span>
                    <button className="primary" disabled={busy === p.id} onClick={() => void act(p, "install")}>
                      {busy === p.id ? "Installing…" : "Install"}
                    </button>
                    <button className="ghost" disabled={busy === p.id} onClick={() => setConfirm("")}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setConfirm(`in:${p.id}`)} title={tip("Install", `Install ${p.name} from ${p.marketplace} for ${accountName}.`)}>
                    <Download size={14} aria-hidden /> Install
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
