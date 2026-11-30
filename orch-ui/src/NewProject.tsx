// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useState } from "react";
import { PickMenu } from "./PickMenu";
import { POWER_OPTIONS } from "./Settings";
import type { Power } from "./types";
import { transport } from "./transport";
import { DialogShell, Field } from "./Dialog";
import { FolderOpen, FolderPlus, Sparkles } from "lucide-react";

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const PARENT_KEY = "yaaiorch.newProjectParent";

/**
 * Start a project from a spec: a new folder in `parent`, opened as a repo tab, where `orch new` creates git, SPEC.md
 * and a queue of goals (the scaffold first) with suggested checks. With "Start building", the loop runs right away.
 */
export function NewProjectDialog({ onCreated, onClose }: { onCreated: (repo: string) => void; onClose: () => void }) {
  const [parent, setParent] = useState(() => {
    try {
      return localStorage.getItem(PARENT_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [name, setName] = useState("");
  const [spec, setSpec] = useState("");
  const [setup, setSetup] = useState("");
  const [remote, setRemote] = useState("");
  const [power, setPower] = useState<Power>("heavy");
  const [maxCost, setMaxCost] = useState("");
  const [total, setTotal] = useState("");
  const [start, setStart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const nameOk = NAME.test(name.trim());
  const ready = !!parent.trim() && nameOk && !!spec.trim();
  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const cap = Number(maxCost);
      const all = Number(total);
      const repo = await transport.newProject({
        parent: parent.trim(),
        name: name.trim(),
        spec,
        setup: setup.trim() || undefined,
        remote: remote.trim() || undefined,
        start,
        power,
        maxCost: cap > 0 ? cap : undefined,
        maxCostTotal: start && all > 0 ? all : undefined,
      });
      try {
        localStorage.setItem(PARENT_KEY, parent.trim());
      } catch {
        /* storage blocked */
      }
      onCreated(repo);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Where it will land, as the user's own path separator writes it.
  const sep = parent.includes("\\") ? "\\" : "/";
  const target = parent.trim() && nameOk ? `${parent.trim().replace(/[\\/]+$/, "")}${sep}${name.trim()}` : "";
  const words = spec.trim() ? spec.trim().split(/\s+/).length : 0;

  return (
    <DialogShell
      id="new-project"
      icon={<FolderPlus size={20} />}
      title="New project"
      subtitle="From a spec to a repo with a queue of goals"
      className="new-project"
      onClose={onClose}
      footer={
        <>
          {error ? (
            <span className="dialog-error">{error}</span>
          ) : (
            <span className="dialog-note">{target ? `Creates ${target}` : "Choose a folder, a name and a spec"}</span>
          )}
          <span className="spacer" />
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy || !ready} onClick={create}>
            <Sparkles size={15} aria-hidden /> {busy ? "Creating…" : "Create project"}
          </button>
        </>
      }
    >
      <p className="dialog-intro">
        A new folder with git, your spec as <code>SPEC.md</code>, and the spec split by the architect into queued goals (the scaffold first) with suggested
        checks. It opens as a tab; review the queue there, or let it start building right away.
      </p>

      <section className="dialog-section">
        <h3>Where</h3>
        <div className="field-row">
          <Field label="Create in" grow>
            <span className="input-with-button">
              <input autoFocus placeholder="Parent folder, e.g. D:\Projects" value={parent} onChange={(e) => setParent(e.target.value)} />
              {transport.canPickRepo && (
                <button
                  type="button"
                  onClick={async () => {
                    const p = await transport.pickFolder();
                    if (p) setParent(p);
                  }}
                >
                  <FolderOpen size={15} aria-hidden /> Browse
                </button>
              )}
            </span>
          </Field>
          <Field label="Name" error={!!name && !nameOk && "Letters, digits, dots, dashes, underscores"}>
            <input placeholder="my-app" value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} />
          </Field>
        </div>
      </section>

      <section className="dialog-section">
        <h3>What to build</h3>
        <Field
          label="Spec"
          hint={
            words
              ? `${words} words. The more detail, the better the plan.`
              : "What to build, the stack if you have a preference, the features, anything that matters."
          }
        >
          <textarea
            rows={7}
            placeholder="An inventory app for a small shop: products, stock levels, low-stock alerts…"
            value={spec}
            onChange={(e) => setSpec(e.target.value)}
          />
        </Field>
      </section>

      <section className="dialog-section">
        <h3>How to run it</h3>
        <div className="field-row">
          <Field label="Power" menu hint="Models for each role">
            <PickMenu label="Power" value={power} options={POWER_OPTIONS} onPick={(v) => setPower(v as Power)} />
          </Field>
          <Field label="Max $ per goal" hint="And for the split; empty: none" title="Budget per goal, and for splitting the spec (USD). Empty: no limit.">
            <input type="number" min={0} step={0.5} placeholder="none" value={maxCost} onChange={(e) => setMaxCost(e.target.value)} />
          </Field>
          <Field
            label="Total $"
            hint={start ? "For all goals together" : "With Start building"}
            title="A budget for all the goals together, with Start building; the queue stops before the next goal once it is spent (USD). Empty: no limit."
          >
            <input type="number" min={0} step={1} placeholder="none" value={total} disabled={!start} onChange={(e) => setTotal(e.target.value)} />
          </Field>
        </div>
        <label className="switch-row" title={"Start building right away\nRun the queue until it is empty as soon as the goals are queued"}>
          <span className="setting-text">
            <span className="setting-name">Start building right away</span>
            <span className="setting-hint">Run the queue until it is empty as soon as the goals are queued. Otherwise review the queue first.</span>
          </span>
          <input type="checkbox" role="switch" checked={start} onChange={(e) => setStart(e.target.checked)} />
        </label>
      </section>

      <details className="dialog-more" open={!!(setup || remote) || undefined}>
        <summary>More options</summary>
        <div className="field-row">
          <Field
            label="Setup"
            grow
            hint="Installs dependencies when a manifest changes; agents never install"
            title="Run by orch before the checks when a manifest changed. It runs packages' install scripts with your rights; --ignore-scripts is safer. Empty: no dependencies are installed."
          >
            <input placeholder="e.g. npm install" value={setup} onChange={(e) => setSetup(e.target.value)} />
          </Field>
          <Field
            label="Remote"
            grow
            hint="An empty repo on any git host; pull requests go there"
            title="It becomes origin and gets the first commit. Empty: local only (add one later with git remote add origin URL)."
          >
            <input placeholder="e.g. git@codeberg.org:me/app.git" value={remote} onChange={(e) => setRemote(e.target.value)} spellCheck={false} />
          </Field>
        </div>
      </details>
    </DialogShell>
  );
}
