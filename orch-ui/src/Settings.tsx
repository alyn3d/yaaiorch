// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState } from "react";
import { tip } from "./tip";
import { PickMenu, type PickOption } from "./PickMenu";
import type { Power } from "./types";
import { DEFAULT_PLUGINS, PluginsPanel, type PluginSettings } from "./Plugins";
import { BrowserSetup } from "./BrowserSetup";
import { AllowedCommands } from "./AllowedCommands";

/** Roles that call a model; mirrors ROLES in orch.ts. */
export const ROLES = ["architect", "impl", "heavy", "qa", "dev"] as const;
export type Role = (typeof ROLES)[number];

/** The power tiers' models per role (mirrors POWER in orch.ts; dev uses the tier's heavy model). */
const TIER_MODELS: Record<Power, Record<Role, string>> = {
  max: { architect: "opus", impl: "opus", heavy: "opus", qa: "opus", dev: "opus" },
  heavy: { architect: "opus", impl: "sonnet", heavy: "opus", qa: "opus", dev: "opus" },
  balanced: { architect: "sonnet", impl: "sonnet", heavy: "opus", qa: "opus", dev: "opus" },
  economy: { architect: "sonnet", impl: "haiku", heavy: "sonnet", qa: "sonnet", dev: "sonnet" },
  // "local": the repo's config local.model on Ollama (orch local).
  hybrid: { architect: "sonnet", impl: "local", heavy: "sonnet", qa: "sonnet", dev: "local" },
  local: { architect: "local", impl: "local", heavy: "local", qa: "local", dev: "local" },
};

/** The power tiers as PickMenu options, best first, each with the models it uses. */
export const POWER_OPTIONS: PickOption[] = (["max", "heavy", "balanced", "economy", "hybrid", "local"] as Power[]).map((p) => {
  const t = TIER_MODELS[p];
  const note =
    p === "max"
      ? "opus everywhere"
      : p === "hybrid"
        ? `plans ${t.architect} · builds on your Ollama model, free · QA ${t.qa}`
        : p === "local"
          ? "your Ollama model for every role · free, nothing sent to Claude"
          : `plans ${t.architect} · builds ${t.impl} · QA ${t.qa}`;
  return { value: p, label: p, note };
});
/** What a run does at the usage limit. */
export const LIMIT_OPTIONS: PickOption[] = [
  { value: "wait", label: "Wait and continue", note: "resumes after the reset" },
  { value: "stop", label: "Stop", note: "the goal stays pending" },
];

const ROLE_LABELS: Record<Role, string> = {
  architect: "Architect (plans)",
  impl: "Implementers",
  heavy: "Heavy tasks",
  qa: "QA",
  dev: "Fast-path agent",
};

export type RunSettings = {
  power: Power;
  maxRounds: number;
  maxCost: string;
  queueBudget: string;
  /** Goals the queue takes from the task list each time it runs dry (--refill); 0: off. Needs a budget. */
  refill: number;
  /** Empty string: use the tier's model. */
  models: Record<Role, string>;
  /** "be=opus, fe=claude-sonnet-5-5" */
  agentModels: string;
  onLimit: "wait" | "stop";
  fast: boolean;
  /** A read-only critic reviews each plan before building (--critic). */
  critic: boolean;
  /** The critic also reviews each round's change against the goal (--diff-critic). */
  diffCritic: boolean;
  /** A reviewer checks each round's change for bugs and security problems (--review). */
  review: boolean;
  /** Your own reviewer agents instead of the built-in one, comma-separated (--reviewers). */
  reviewers: string;
  /** Each goal on its own orch/<id>-<slug> branch (--branch). */
  branch: boolean;
  /** Parallel build tasks get isolated Git worktrees (--worktrees). */
  worktrees: boolean;
  /** Push a passed goal's branch and open a pull request: with gh on GitHub, else a link to open it (--pr). */
  pr: boolean;
  /** Wait for you to approve, edit or reject each plan before building (--approve-plan). */
  approvePlan: boolean;
  ask: boolean;
  /** Agent M: implementers may run shell commands once you allow each one (--commands). */
  commands: boolean;
  /** Agent M allows low-risk commands by itself (--auto-commands). */
  autoCommands: boolean;
  plugins: PluginSettings;
};

export const DEFAULT_SETTINGS: RunSettings = {
  power: "heavy",
  maxRounds: 5,
  maxCost: "",
  queueBudget: "",
  refill: 0,
  models: { architect: "", impl: "", heavy: "", qa: "", dev: "" },
  agentModels: "",
  onLimit: "wait",
  fast: true,
  critic: false,
  diffCritic: false,
  review: false,
  reviewers: "",
  branch: false,
  worktrees: false,
  pr: false,
  approvePlan: false,
  ask: false,
  commands: false,
  autoCommands: false,
  plugins: DEFAULT_PLUGINS,
};

const NAME = /^[\w-]+$/;
const MODEL = /^[\w.:/[\]-]+$/;

/** Turn the settings into orch's --model spec, or report what is wrong with them. */
export function modelSpec(s: RunSettings): { spec?: string; error?: string } {
  const pairs: string[] = [];
  for (const role of ROLES) {
    const m = s.models[role].trim();
    if (!m) continue;
    if (!MODEL.test(m)) return { error: `${ROLE_LABELS[role]}: "${m}" is not a model name` };
    pairs.push(`${role}=${m}`);
  }
  for (const part of s.agentModels
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)) {
    const [agent, model, ...rest] = part.split("=").map((x) => x.trim());
    if (!agent || !model || rest.length || !NAME.test(agent) || !MODEL.test(model)) return { error: `agent override "${part}": use agent=model` };
    pairs.push(`${agent}=${model}`);
  }
  return { spec: pairs.join(",") || undefined };
}

const settingsKey = (repo: string) => `yaaiorch.settings:${repo}`;
const POWERS: readonly unknown[] = ["max", "heavy", "balanced", "economy", "hybrid", "local"];
const isPower = (value: unknown): value is Power => POWERS.includes(value);
const isRefill = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10;
const isBudget = (value: unknown): value is string => typeof value === "string" && (value === "" || Number.isFinite(Number(value)));

/** A saved settings object over `base`; `invalid` when a known field had to be reset. */
function parseSettings(s: unknown, base: RunSettings): { settings: RunSettings; invalid: boolean } {
  if (!s || typeof s !== "object" || Array.isArray(s)) throw new Error("Invalid settings");
  const o = s as Partial<RunSettings>;
  const invalid =
    (o.power !== undefined && !isPower(o.power)) ||
    (o.maxRounds !== undefined && (typeof o.maxRounds !== "number" || !Number.isFinite(o.maxRounds))) ||
    (o.maxCost !== undefined && !isBudget(o.maxCost)) ||
    (o.queueBudget !== undefined && !isBudget(o.queueBudget)) ||
    (o.refill !== undefined && !isRefill(o.refill)) ||
    (o.onLimit !== undefined && o.onLimit !== "wait" && o.onLimit !== "stop");
  return {
    settings: {
      ...base,
      ...o,
      power: isPower(o.power) ? o.power : base.power,
      maxRounds: typeof o.maxRounds === "number" && Number.isFinite(o.maxRounds) ? o.maxRounds : base.maxRounds,
      maxCost: isBudget(o.maxCost) ? o.maxCost : base.maxCost,
      queueBudget: isBudget(o.queueBudget) ? o.queueBudget : base.queueBudget,
      refill: isRefill(o.refill) ? o.refill : base.refill,
      onLimit: o.onLimit === "wait" || o.onLimit === "stop" ? o.onLimit : base.onLimit,
      models: { ...base.models, ...o.models },
      plugins: { ...base.plugins, ...o.plugins },
    },
    invalid,
  };
}

/** What a repo without saved settings starts with: Settings → New repos, else the built-in defaults. */
const DEFAULTS_KEY = "yaaiorch.settings-defaults";
export function loadDefaultSettings(): RunSettings {
  try {
    const saved = localStorage.getItem(DEFAULTS_KEY);
    return saved ? parseSettings(JSON.parse(saved), DEFAULT_SETTINGS).settings : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}
export function saveDefaultSettings(settings: RunSettings | null): string | undefined {
  try {
    if (settings) localStorage.setItem(DEFAULTS_KEY, JSON.stringify(settings));
    else localStorage.removeItem(DEFAULTS_KEY);
    return undefined;
  } catch {
    return "Could not save the defaults for new repos.";
  }
}

export function loadRepoSettings(repo: string): { settings: RunSettings; error?: string } {
  try {
    const saved = localStorage.getItem(settingsKey(repo));
    if (!saved) return { settings: loadDefaultSettings() };
    const { settings, invalid } = parseSettings(JSON.parse(saved), DEFAULT_SETTINGS);
    return { settings, error: invalid ? "Some saved repo settings were invalid and were reset to defaults." : undefined };
  } catch {
    return { settings: DEFAULT_SETTINGS, error: "Could not read saved repo settings. Defaults are in use." };
  }
}

export function saveRepoSettings(repo: string, settings: RunSettings): string | undefined {
  try {
    localStorage.setItem(settingsKey(repo), JSON.stringify(settings));
    return undefined;
  } catch {
    return "Could not save repo settings. Changes will be lost when this repo is closed or reloaded.";
  }
}

/** Settings remembered per repo in the browser or desktop webview. */
export function useRepoSettings(repo: string) {
  const [saved, setSaved] = useState(() => loadRepoSettings(repo));
  useEffect(() => setSaved(loadRepoSettings(repo)), [repo]);
  const update = (settings: RunSettings) => setSaved({ settings, error: saveRepoSettings(repo, settings) });
  return [saved.settings, update, saved.error] as const;
}

const ALIASES = ["haiku", "sonnet", "opus"];

/**
 * One role's model: the tier's (empty), an alias, or a full model ID typed in under "Custom model ID…". A custom ID
 * keeps its text box open; emptying it goes back to the tier.
 */
function ModelPick({
  label,
  tierModel,
  power,
  value,
  onChange,
}: {
  label: string;
  tierModel: string;
  power: Power;
  value: string;
  onChange: (v: string) => void;
}) {
  const v = value.trim();
  const isCustom = !!v && !ALIASES.includes(v);
  const [editing, setEditing] = useState(isCustom);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  const custom = editing || isCustom;
  return (
    <div className="model-field">
      <span className="model-label">{label}</span>
      <PickMenu
        label={`${label} model`}
        value={custom ? "*custom" : v}
        options={[
          { value: "", label: "Tier default", note: `${tierModel} · ${power}` },
          ...ALIASES.map((a) => ({ value: a, label: a })),
          ...(custom ? [{ value: "*custom", label: "Custom model ID" }] : []),
        ]}
        actions={custom ? [] : [{ label: "Custom model ID…", onClick: () => setEditing(true) }]}
        display={
          custom ? (
            <span className="mono">{v || "custom ID"}</span>
          ) : v ? (
            v
          ) : (
            <>
              {tierModel} <span className="muted">· tier</span>
            </>
          )
        }
        onPick={(next) => {
          if (next === "*custom") return setEditing(true);
          setEditing(false);
          onChange(next);
        }}
      />
      {custom && (
        <input
          ref={input}
          className="mono"
          aria-label={`${label}: model ID`}
          placeholder="e.g. claude-opus-5-5"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => !value.trim() && setEditing(false)}
        />
      )}
    </div>
  );
}

/** One run setting: a switch, its name and a one-line hint (the full explanation is the tooltip). */
function Option({
  name,
  hint,
  title,
  checked,
  disabled,
  onChange,
}: {
  name: string;
  hint: string;
  title: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className={`option${disabled ? " is-disabled" : ""}`} title={tip(name, title)}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="option-text">
        <span className="option-name">{name}</span>
        <span className="option-hint">{hint}</span>
      </span>
    </label>
  );
}

export function SettingsPanel({
  repo,
  power,
  settings,
  onChange,
  busy,
}: {
  /** null: the defaults for new repos (Settings → New repos), without the parts that belong to one repo. */
  repo: string | null;
  power: Power;
  settings: RunSettings;
  onChange: (s: RunSettings) => void;
  busy: boolean;
}) {
  const tier = TIER_MODELS[power];
  const custom = ROLES.filter((r) => settings.models[r].trim()).length + (settings.agentModels.trim() ? 1 : 0);
  const { error } = modelSpec(settings);
  return (
    <>
      <div className="pick-field limit-choice" title={"When the usage limit is hit\nWhat to do when the Claude subscription's usage limit is reached"}>
        When the usage limit is hit
        <PickMenu
          label="When the usage limit is hit"
          value={settings.onLimit}
          options={LIMIT_OPTIONS}
          onPick={(v) => onChange({ ...settings, onLimit: v as RunSettings["onLimit"] })}
        />
      </div>
      <div className="option-groups">
        <fieldset className="option-group">
          <legend>Speed</legend>
          <Option
            name="Fast path"
            hint="One strong agent tries first; the full loop only if the checks fail."
            title="In round 1 one agent does the whole goal, judged by the repo's checks; the full loop runs only if that fails. On by default (as good as the full loop in the evals, at about half the cost); Approve plans and the plan critic still get the full loop."
            checked={settings.fast}
            onChange={(v) => onChange({ ...settings, fast: v })}
          />
          <Option
            name="Isolate build tasks"
            hint="Each parallel task builds in its own git worktree."
            title="Each parallel build task runs in its own Git worktree. Orch applies its changes back after the task finishes. Requires a clean Git repo."
            checked={settings.worktrees}
            onChange={(v) => onChange({ ...settings, worktrees: v })}
          />
        </fieldset>
        <fieldset className="option-group">
          <legend>Extra reviews</legend>
          <Option
            name="Plan critic"
            hint="A critic reviews each plan before anything is built."
            title="A read-only critic agent reviews each plan before anything is built; a rejected plan goes back to the architect once. One extra call per round (QA's model)."
            checked={settings.critic}
            onChange={(v) => onChange({ ...settings, critic: v })}
          />
          <Option
            name="Diff critic"
            hint="The critic checks each round's change against the goal."
            title="The critic also reviews each round's change against the goal, next to QA; a rejection fails the round. One extra call per round (QA's model), skipped when the checks already failed."
            checked={settings.diffCritic}
            onChange={(v) => onChange({ ...settings, diffCritic: v })}
          />
          <Option
            name="Review lens"
            hint="A reviewer checks each change for bugs and security problems."
            title="A read-only reviewer checks each round's change for bugs and security problems; a rejection fails the round. One extra call per reviewer per round (QA's model)."
            checked={settings.review}
            onChange={(v) => onChange({ ...settings, review: v })}
          />
          {settings.review && (
            <label className="option-field" title={"Reviewers\nYour own reviewer agents (from .claude/agents), comma-separated. Empty: the built-in reviewer."}>
              Reviewers
              <input
                placeholder="built-in"
                value={settings.reviewers}
                onChange={(e) => onChange({ ...settings, reviewers: e.target.value.replace(/\s+/g, "") })}
              />
            </label>
          )}
        </fieldset>
        <fieldset className="option-group">
          <legend>You decide</legend>
          <Option
            name="Approve plans"
            hint="Nothing is built until you approve the plan."
            title="After planning, the run waits for you: build the plan, edit it, or send it back to the architect with a reason. Nothing is built until you answer."
            checked={settings.approvePlan}
            onChange={(v) => onChange({ ...settings, approvePlan: v })}
          />
          <Option
            name="Agent questions"
            hint="Agents may pause to ask you for a decision."
            title="Allow agents to pause and ask you to make a decision. Runs can wait indefinitely for your answer."
            checked={settings.ask}
            onChange={(v) => onChange({ ...settings, ask: v })}
          />
          <Option
            name="Commands via Agent M"
            hint="Agents may run shell commands that you allow."
            title="Implementers may run shell commands (install a dependency, a generator, a test). Agent M asks you to allow or deny each one; unanswered after 10 minutes it is denied."
            checked={settings.commands}
            onChange={(v) => onChange({ ...settings, commands: v })}
          />
          <Option
            name="Agent M allows safe commands"
            hint={settings.commands ? "Low-risk commands run without asking you." : "Needs Commands via Agent M."}
            title="Agent M (Haiku) checks each command. One it rates low risk runs without asking, if it is a single command of the project's own tools (tests, linters, build) that stays in the repo. Shells, interpreters, installs, downloads, deletions and system changes always wait for you."
            checked={settings.commands && !!settings.autoCommands}
            disabled={!settings.commands}
            onChange={(v) => onChange({ ...settings, autoCommands: v })}
          />
        </fieldset>
        <fieldset className="option-group">
          <legend>Git</legend>
          <Option
            name="Branch per goal"
            hint={settings.pr ? "On, because pull requests need a branch." : "Each goal works on its own branch; yours never moves."}
            title="Each goal runs on its own branch (orch/<id>-<slug>) and orch switches back afterwards, so your branch never changes; the goal's work waits on its branch for you."
            checked={settings.branch || settings.pr}
            disabled={settings.pr}
            onChange={(v) => onChange({ ...settings, branch: v })}
          />
          <Option
            name="Open pull request"
            hint="Push a passed goal and open a pull request."
            title="When a goal passes, push its branch to origin (any git host) and open a pull request against your branch. On GitHub orch opens it with gh (GitHub CLI, logged in); on GitLab, Bitbucket, Codeberg and others you get a link to open it in one click. Needs Branch per goal."
            checked={settings.pr}
            onChange={(v) => onChange({ ...settings, pr: v })}
          />
        </fieldset>
      </div>
      <details className="models">
        <summary>Models {custom ? <span className="badge warn">{custom} custom</span> : <span className="muted">(from the {power} tier)</span>}</summary>
        <div className="model-grid">
          {ROLES.map((role) => (
            <ModelPick
              key={role}
              label={ROLE_LABELS[role]}
              tierModel={tier[role]}
              power={power}
              value={settings.models[role]}
              onChange={(v) => onChange({ ...settings, models: { ...settings.models, [role]: v } })}
            />
          ))}
          <label className="wide">
            Per agent
            <input placeholder="be=opus, fe=sonnet" value={settings.agentModels} onChange={(e) => onChange({ ...settings, agentModels: e.target.value })} />
          </label>
        </div>
        <p className="muted">
          Empty fields use the tier. Aliases (haiku, sonnet, opus) move up with the tier when a round gets stuck; full model IDs stay as set.
        </p>
        {error && <p className="error">{error}</p>}
      </details>
      {repo !== null && (
        <>
          <BrowserSetup repo={repo} busy={busy} />
          <AllowedCommands repo={repo} busy={busy} />
          <PluginsPanel repo={repo} value={settings.plugins} onChange={(plugins) => onChange({ ...settings, plugins })} />
        </>
      )}
    </>
  );
}

/**
 * Settings → New repos: the run settings a repo starts with until it changes its own (kept in this browser or app, like
 * each repo's). Repos that already have their own keep them.
 */
export function DefaultSettings() {
  const [settings, setSettings] = useState(loadDefaultSettings);
  const [error, setError] = useState<string | undefined>();
  const [custom, setCustom] = useState(() => {
    try {
      return localStorage.getItem(DEFAULTS_KEY) !== null;
    } catch {
      return false;
    }
  });
  const change = (next: RunSettings | null) => {
    setSettings(next ?? DEFAULT_SETTINGS);
    setError(saveDefaultSettings(next));
    setCustom(next !== null);
  };
  return (
    <div className="mcp-panel defaults-panel">
      <p className="dialog-intro">
        The run settings a repo <strong>starts with</strong>: one you open for the first time, or one whose settings you never changed. A repo that has its own
        keeps them; change those on its page under Run settings.
      </p>
      <div className="composer-bar defaults-bar">
        <div className="pick-field" title={tip("Power", "How strong (and costly) the models are. A stuck goal moves up a tier by itself.")}>
          Power
          <PickMenu label="Power" value={settings.power} options={POWER_OPTIONS} onPick={(v) => change({ ...settings, power: v as Power })} />
        </div>
        <label title={tip("Rounds", "The goal stops as failed after this many rounds; most goals pass in one or two.")}>
          Rounds
          <input
            type="number"
            min={1}
            max={20}
            value={settings.maxRounds}
            onChange={(e) => change({ ...settings, maxRounds: Math.min(20, Math.max(1, Math.round(Number(e.target.value)) || 1)) })}
          />
        </label>
        <label title={tip("Max $", "A spending limit per goal (USD). Empty: no limit, only the daily budget and usage caps apply.")}>
          Max $
          <input
            type="number"
            min={0}
            step={0.5}
            placeholder="none"
            value={settings.maxCost}
            onChange={(e) => change({ ...settings, maxCost: e.target.value })}
          />
        </label>
        <span className="spacer" />
        <button
          className="ghost"
          disabled={!custom}
          onClick={() => change(null)}
          title={tip("Built-in defaults", "Forget these defaults and start new repos with YAAIORCH's own.")}
        >
          Use built-in defaults
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <SettingsPanel repo={null} power={settings.power} settings={settings} onChange={change} busy={false} />
    </div>
  );
}
