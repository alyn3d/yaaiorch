// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Trash2, LogIn, ExternalLink, X, Search } from "lucide-react";
import { transport } from "./transport";
import type { McpAdd, McpFound, McpList, McpServer, Profile } from "./types";
import { AccountMenu } from "./AccountMenu";
import { PickMenu } from "./PickMenu";
import { Field } from "./Dialog";
import { baseName } from "./repoStatus";
import { openExternal } from "./links";
import { tip } from "./tip";

const CONNECTORS_URL = "https://claude.ai/settings/connectors";

const STATUS: Record<McpServer["status"], { label: string; tone: string }> = {
  connected: { label: "connected", tone: "done" },
  auth: { label: "needs sign-in", tone: "warn" },
  failed: { label: "failed", tone: "failed" },
  pending: { label: "pending approval", tone: "warn" },
  unconfigured: { label: "not configured", tone: "" },
  unknown: { label: "not checked", tone: "" },
};

/** Where a server comes from, in the order the panel lists them. */
const GROUPS: { title: string; hint: string; sources: McpServer["source"][] }[] = [
  { title: "Added on this account", hint: "Every repo on this Claude account gets these (user scope).", sources: ["user"] },
  { title: "This repo", hint: "Local: only you, in this repo. Project: shared through the repo's .mcp.json.", sources: ["local", "project"] },
  { title: "From plugins", hint: "Installed plugins bring these; they go with the plugin.", sources: ["plugin"] },
  { title: "claude.ai connectors", hint: "Connected to this account on claude.ai; managed there.", sources: ["claude.ai"] },
];

/**
 * The MCP servers of one Claude account, as seen from a repo (its project and local servers) or from none. Each account
 * has its own: its claude.ai connectors, its plugins' servers and the ones added to it. Add, remove and sign in run
 * `orch mcp` with that account's folder (the server's /api/mcp).
 */
export function McpServers({
  profiles,
  repos,
  initialRepo,
  profileOfRepo,
  onAccounts,
}: {
  profiles: Profile[];
  /** Open repos, to see one's project and local servers. */
  repos: string[];
  initialRepo: string | null;
  /** The Claude account a repo runs on (null: the default). */
  profileOfRepo: (repo: string) => string | null;
  onAccounts: () => void;
}) {
  const [repo, setRepo] = useState<string | null>(initialRepo);
  const [profile, setProfile] = useState<string | null>(() => (initialRepo ? profileOfRepo(initialRepo) : null));
  const [list, setList] = useState<McpList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  /** The Add form, open with what it starts from (empty, or a registry server). */
  const [adding, setAdding] = useState<{ key: number; from?: McpFound } | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(
    (fresh = false) => {
      setLoading(true);
      setError("");
      transport.mcp(repo, profile, fresh).then(
        (l) => (setList(l), setLoading(false)),
        (e) => (setList(null), setError((e as Error).message), setLoading(false)),
      );
    },
    [repo, profile],
  );
  useEffect(() => load(), [load]);

  const act = async (key: string, run: () => Promise<void>, reload = true) => {
    setBusy(key);
    setError("");
    try {
      await run();
      if (reload) load(true);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  };
  const accountName = profiles.find((p) => p.id === profile)?.name ?? "Default";
  const repoProfile = repo ? profileOfRepo(repo) : null;

  return (
    <div className="mcp-panel">
      <p className="dialog-intro">
        MCP servers give Claude tools: a browser, a tracker, a design file. <strong>Each Claude account has its own</strong>: its claude.ai connectors, its
        plugins&apos; servers and the ones added here. A repo&apos;s agents get the servers of the account the repo runs on.
      </p>
      <div className="mcp-toolbar">
        <div className="field" title={tip("Account", "Whose servers to show and change: each Claude account (profile) keeps its own.")}>
          <span className="field-label">Account</span>
          <AccountMenu value={profile} profiles={profiles} title="Claude account" onPick={setProfile} onManage={onAccounts} />
        </div>
        <div className="field" title={tip("Seen from", "A repo adds its project servers (.mcp.json) and the ones added for it only.")}>
          <span className="field-label">Seen from</span>
          <PickMenu
            label="Seen from"
            value={repo ?? ""}
            options={[{ value: "", label: "No repo" }, ...repos.map((r) => ({ value: r, label: baseName(r), note: r }))]}
            onPick={(v) => setRepo(v || null)}
          />
        </div>
        <span className="spacer" />
        <button className="ghost" disabled={loading} onClick={() => load(true)} title={tip("Check again", "Ask Claude Code for every server's status now.")}>
          <RefreshCw size={14} aria-hidden className={loading ? "spin" : undefined} /> Check again
        </button>
        <button className="primary" onClick={() => setAdding((a) => (a ? null : { key: Date.now() }))} aria-expanded={!!adding}>
          <Plus size={14} aria-hidden /> Add server
        </button>
      </div>
      {repo && repoProfile !== profile && (
        <p className="note">
          {baseName(repo)} runs on {profiles.find((p) => p.id === repoProfile)?.name ?? "Default"}, so its agents get that account&apos;s servers, not{" "}
          {accountName}&apos;s.
        </p>
      )}
      <McpSearch onUse={(from) => setAdding({ key: Date.now(), from })} />
      {adding && (
        <McpAddForm
          key={adding.key}
          from={adding.from}
          repo={repo}
          accountName={accountName}
          onCancel={() => setAdding(null)}
          onAdd={(server) => act("add", () => transport.mcpAction({ action: "add", profile, repo, server })).then((ok) => ok && setAdding(null))}
          busy={busy === "add"}
        />
      )}
      {error && <p className="error">{error}</p>}
      {loading && !list && <p className="muted">Checking {accountName}&apos;s servers… Claude Code asks each one, which can take up to a minute.</p>}
      {list &&
        GROUPS.map((g) => {
          const servers = list.servers.filter((s) => g.sources.includes(s.source));
          if (!servers.length && (g.sources[0] !== "user" || loading)) return null;
          return (
            <section key={g.title} className="dialog-section mcp-group">
              <h3 title={tip(g.title, g.hint)}>{g.title}</h3>
              {!servers.length && <p className="muted">None yet. Add one, and every repo on {accountName} gets it.</p>}
              {servers.map((s) => (
                <McpRow
                  key={`${s.source}:${s.name}`}
                  server={s}
                  busy={busy === s.name}
                  confirming={confirm === s.name}
                  onConfirm={(on) => setConfirm(on ? s.name : "")}
                  onRemove={() =>
                    act(s.name, () =>
                      transport.mcpAction({ action: "remove", profile, repo, name: s.name, scope: s.source === "user" ? "user" : s.source }),
                    ).then(() => setConfirm(""))
                  }
                  onLogin={() => act(s.name, () => transport.mcpAction({ action: "login", profile, repo, name: s.name }), false)}
                />
              ))}
            </section>
          );
        })}
    </div>
  );
}

function McpRow({
  server: s,
  busy,
  confirming,
  onConfirm,
  onRemove,
  onLogin,
}: {
  server: McpServer;
  busy: boolean;
  confirming: boolean;
  onConfirm: (on: boolean) => void;
  onRemove: () => void;
  onLogin: () => void;
}) {
  const status = STATUS[s.status] ?? STATUS.unknown;
  const removable = s.source === "user" || s.source === "local" || s.source === "project";
  const keys = [s.envKeys.length ? `env ${s.envKeys.join(", ")}` : "", s.headerKeys.length ? `headers ${s.headerKeys.join(", ")}` : ""].filter(Boolean);
  return (
    <div className="mcp-row">
      <div className="mcp-main">
        <div className="row">
          <strong className="mcp-name">{s.source === "plugin" ? s.name.replace(/^plugin:[^:]+:/, "") : s.name.replace(/^claude\.ai /, "")}</strong>
          <span className={`badge ${status.tone}`} title={tip("Status", s.statusText)}>
            {status.label}
          </span>
          {s.source === "local" && <span className="badge">local</span>}
          {s.source === "project" && <span className="badge">.mcp.json</span>}
          {s.plugin && <span className="badge">{s.plugin} plugin</span>}
          {s.transport !== "unknown" && <span className="muted mcp-transport">{s.transport}</span>}
        </div>
        {s.target && <code className="mcp-target">{s.target}</code>}
        {keys.length > 0 && <span className="muted mcp-keys">{keys.join(" · ")} (values hidden)</span>}
      </div>
      <div className="mcp-actions">
        {s.status === "auth" && s.source !== "claude.ai" && (
          <button disabled={busy} onClick={onLogin} title={tip("Sign in", "Opens a terminal that signs this account in to the server (claude mcp login).")}>
            <LogIn size={14} aria-hidden /> Sign in
          </button>
        )}
        {s.source === "claude.ai" && (
          <a className="button ghost" href={CONNECTORS_URL} target="_blank" rel="noreferrer" onClick={(e) => openExternal(e, CONNECTORS_URL)}>
            <ExternalLink size={14} aria-hidden /> claude.ai
          </a>
        )}
        {removable &&
          (confirming ? (
            <>
              <button className="danger" disabled={busy} onClick={onRemove}>
                Remove
              </button>
              <button className="ghost" disabled={busy} onClick={() => onConfirm(false)}>
                Keep
              </button>
            </>
          ) : (
            <button
              className="ghost icon-button"
              aria-label={`Remove ${s.name}`}
              title={tip("Remove", "Take this server off the account.")}
              onClick={() => onConfirm(true)}
            >
              <Trash2 size={15} aria-hidden />
            </button>
          ))}
      </div>
    </div>
  );
}

/**
 * Search the official MCP registry. A result fills the Add form (address or command, and the names of the headers or
 * variables it needs); nothing is added until the person adds it there. claude.ai connectors are connected on claude.ai.
 */
function McpSearch({ onUse }: { onUse: (s: McpFound) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<McpFound[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const search = () => {
    const words = q.trim();
    if (!words) return;
    setBusy(true);
    setError("");
    transport.mcpSearch(words).then(
      (f) => (setFound(f), setBusy(false)),
      (e) => (setFound(null), setError((e as Error).message), setBusy(false)),
    );
  };
  return (
    <section className="dialog-section mcp-search">
      <h3 title={tip("Find a server", "Searches the official MCP registry. Anyone can publish there: check who publishes a server before you add it.")}>
        Find a server
      </h3>
      <form
        className="search-row"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <Search size={15} aria-hidden className="muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="sentry, linear, postgres…" aria-label="Search MCP servers" spellCheck={false} />
        <button type="submit" disabled={busy || !q.trim()}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>
      <p className="muted mcp-search-note">
        Gmail, Google Drive, Slack and other claude.ai connectors are connected to the account on{" "}
        <a href={CONNECTORS_URL} target="_blank" rel="noreferrer" onClick={(e) => openExternal(e, CONNECTORS_URL)}>
          claude.ai
        </a>{" "}
        and show up here once they are. The rest come from the community MCP registry, where anyone can publish: check the publisher.
      </p>
      {error && <p className="error">{error}</p>}
      {found && !found.length && <p className="muted">Nothing found for “{q.trim()}”.</p>}
      {found && found.length > 0 && (
        <div className="mcp-found">
          {found.map((f) => (
            <div className="mcp-row" key={f.id}>
              <div className="mcp-main">
                <div className="row">
                  <strong className="mcp-name">{f.title}</strong>
                  {f.kind && <span className="badge">{f.kind === "remote" ? "hosted" : f.kind}</span>}
                  {f.publisher && (
                    <span
                      className="muted mcp-transport"
                      title={tip("Publisher", "The domain the registry checked for this publisher, written backwards (io.github.<user> is a GitHub account).")}
                    >
                      {f.publisher}
                    </span>
                  )}
                </div>
                {f.description && <span className="mcp-desc">{f.description}</span>}
                <code className="mcp-target">{f.add?.url ?? (f.add ? [f.add.command, ...(f.add.args ?? [])].join(" ") : f.id)}</code>
              </div>
              <div className="mcp-actions">
                <button
                  disabled={!f.add}
                  onClick={() => onUse(f)}
                  title={f.add ? tip("Use", "Fill the Add form with this server; review it, then add it.") : "No address or package this app can start"}
                >
                  <Plus size={14} aria-hidden /> Use
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type Pair = { key: string; value: string };

/** The form for a new server: a command (stdio) or an address (http, sse), with environment variables or headers. */
function McpAddForm({
  from,
  repo,
  accountName,
  busy,
  onAdd,
  onCancel,
}: {
  /** A registry server to start from. */
  from?: McpFound;
  repo: string | null;
  accountName: string;
  busy: boolean;
  onAdd: (s: McpAdd) => void;
  onCancel: () => void;
}) {
  const a = from?.add;
  const [name, setName] = useState(a?.name ?? "");
  const [scope, setScope] = useState<McpAdd["scope"]>("user");
  const [kind, setKind] = useState<McpAdd["transport"]>(a?.transport ?? "http");
  const [command, setCommand] = useState(a?.command ?? "");
  const [args, setArgs] = useState((a?.args ?? []).join("\n"));
  const [url, setUrl] = useState(a?.url ?? "");
  const [pairs, setPairs] = useState<Pair[]>((a?.keys ?? []).map((key) => ({ key, value: "" })));
  const nameOk = /^[A-Za-z0-9][\w.-]{0,63}$/.test(name.trim());
  const ready = nameOk && (kind === "stdio" ? !!command.trim() : /^https?:\/\/\S+$/.test(url.trim()));
  const what = kind === "stdio" ? "Environment variables" : "Headers";
  const submit = () => {
    const values = Object.fromEntries(pairs.filter((p) => p.key.trim()).map((p) => [p.key.trim(), p.value]));
    onAdd({
      name: name.trim(),
      scope,
      transport: kind,
      ...(kind === "stdio"
        ? {
            command: command.trim(),
            args: args
              .split(/\r?\n/)
              .map((a) => a.trim())
              .filter(Boolean),
            env: values,
          }
        : { url: url.trim(), headers: values }),
    });
  };
  return (
    <form
      className="mcp-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) submit();
      }}
    >
      {from && (
        <p className="note">
          From the MCP registry: <strong>{from.title}</strong> by {from.publisher || "an unknown publisher"}. Check the address or command before you add it;
          fill in the values it asks for{a?.secrets.length ? ` (${a.secrets.join(", ")} are secrets)` : ""}.
        </p>
      )}
      <div className="row">
        <Field label="Name" error={name && !nameOk ? "Letters, digits, dot, dash or underscore" : false} grow>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="sentry" autoFocus spellCheck={false} />
        </Field>
        <Field label="For" menu>
          <PickMenu
            label="For"
            value={scope}
            options={[
              { value: "user", label: `Every repo on ${accountName}` },
              ...(repo
                ? [
                    { value: "local", label: `${baseName(repo)}, only you` },
                    { value: "project", label: `${baseName(repo)}, shared (.mcp.json)` },
                  ]
                : []),
            ]}
            onPick={(v) => setScope(v as McpAdd["scope"])}
          />
        </Field>
        <Field label="Kind" menu>
          <PickMenu
            label="Kind"
            value={kind}
            options={[
              { value: "http", label: "HTTP address" },
              { value: "sse", label: "SSE address" },
              { value: "stdio", label: "Command (stdio)" },
            ]}
            onPick={(v) => (setKind(v as McpAdd["transport"]), setPairs([]))}
          />
        </Field>
      </div>
      {kind === "stdio" ? (
        <div className="row">
          <Field label="Command" hint="The program to start, e.g. npx or uvx" grow>
            <input value={command} onChange={(e) => setCommand(e.target.value)} placeholder="npx" spellCheck={false} />
          </Field>
          <Field label="Arguments" hint="One per line" grow>
            <textarea
              rows={3}
              value={args}
              onChange={(e) => setArgs(e.target.value)}
              placeholder={"-y\n@modelcontextprotocol/server-github"}
              spellCheck={false}
            />
          </Field>
        </div>
      ) : (
        <Field label="Address" hint="The server's MCP URL; sign in afterwards if it asks">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" spellCheck={false} />
        </Field>
      )}
      <div className="mcp-pairs">
        <span className="field-label">{what}</span>
        {pairs.map((p, i) => (
          <div className="row" key={i}>
            <input
              aria-label={`${what} name`}
              value={p.key}
              placeholder={kind === "stdio" ? "API_KEY" : "Authorization"}
              spellCheck={false}
              onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))}
            />
            <input
              aria-label={`${what} value`}
              type="password"
              autoComplete="off"
              value={p.value}
              onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
            />
            <button type="button" className="ghost icon-button" aria-label="Remove" onClick={() => setPairs(pairs.filter((_, j) => j !== i))}>
              <X size={14} aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="ghost" onClick={() => setPairs([...pairs, { key: "", value: "" }])}>
          <Plus size={14} aria-hidden /> {kind === "stdio" ? "Variable" : "Header"}
        </button>
        <span className="field-hint">
          {scope === "project"
            ? "Goes into the repo's .mcp.json, which is committed: write a key or token as ${YOUR_VARIABLE} and keep the value in your environment."
            : `Stored in Claude Code's settings for ${scope === "user" ? accountName : "this repo on this account"}; values are never shown here again.`}
        </span>
      </div>
      <div className="row">
        <button className="primary" type="submit" disabled={!ready || busy}>
          {busy ? "Adding…" : "Add"}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
