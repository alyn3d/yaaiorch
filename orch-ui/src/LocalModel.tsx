// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// The repo header's "Local: <model>" button (next to the Claude account): whether Ollama is there and which model the
// hybrid and local tiers use in this repo. The model list and its actions (check tool calls, make a 32k copy, use it)
// open in a popup.
import { useCallback, useEffect, useState } from "react";
import { Cpu, RefreshCw } from "lucide-react";
import { DialogShell } from "./Dialog";
import { transport, type LocalModelInfo, type LocalStatus } from "./transport";
import { tip } from "./tip";

/** Claude Code's own instructions need about 12k tokens; below this an agent cannot work (MIN_CTX in orch-local.ts). */
const MIN_CTX = 16_384;

const gb = (bytes?: number) => (bytes ? `${(bytes / 1e9).toFixed(1)} GB` : "");
const tooSmall = (m: LocalModelInfo) => (m.ctx ?? 0) < MIN_CTX;

/** One badge for a model's readiness: context first (nothing works without it), then tool calls. */
function Readiness({ m }: { m: LocalModelInfo }) {
  if (tooSmall(m))
    return (
      <span className="badge failed" title={tip("Context too small", `Loads with ${m.ctx ?? "?"} tokens; agents need at least 16k. Make a 32k copy.`)}>
        {Math.round((m.ctx ?? 4096) / 1024)}k context
      </span>
    );
  if (m.tools === false)
    return (
      <span className="badge failed" title={tip("No tool calls", m.toolsDetail ?? "It writes tool calls as text, so agents cannot use it.")}>
        no tools
      </span>
    );
  if (m.tools === undefined)
    return (
      <span className="badge warn" title={tip("Not checked", "Check tools makes one short test call to see that it really calls tools.")}>
        unchecked
      </span>
    );
  return <span className="badge pass">ready</span>;
}

/** How the repo's local model stands, for the header button's dot and tooltip. */
function stateOf(status: LocalStatus | null, error: string): { level: "ready" | "warn" | "off"; label: string; detail: string } {
  if (error) return { level: "off", label: "error", detail: error };
  if (!status) return { level: "off", label: "…", detail: "Looking for Ollama…" };
  if (!status.reachable) return { level: "off", label: "no Ollama", detail: `Ollama not found at ${status.baseUrl}. Install it from ollama.com and start it.` };
  if (!status.model) return { level: "off", label: "not set", detail: `Ollama ${status.version} is running; no model is chosen for this repo yet.` };
  const m = status.models.find((x) => x.name === status.model || x.name === `${status.model}:latest`);
  const short = status.model.replace(/:latest$/, "");
  if (!m) return { level: "warn", label: short, detail: `${status.model} is not in Ollama any more: pick another.` };
  if (tooSmall(m))
    return { level: "warn", label: short, detail: `${status.model} loads with ${m.ctx ?? "?"} tokens of context; agents need at least 16k. Make a 32k copy.` };
  if (m.tools === false) return { level: "warn", label: short, detail: `${status.model} writes tool calls as text, so agents cannot use it.` };
  if (m.tools === undefined) return { level: "warn", label: short, detail: `${status.model} is not checked yet: Check tools makes one short test call.` };
  return { level: "ready", label: short, detail: `${status.model} is ready (Ollama ${status.version}).` };
}

/**
 * The repo header's "Local: <model>" button, next to the Claude account: whether Ollama is there and which model the
 * hybrid and local power tiers use in this repo. It opens the Local model popup (the model list and its actions).
 */
export function LocalModelButton({ repo, busy }: { repo: string; busy: boolean }) {
  const [status, setStatus] = useState<LocalStatus | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setStatus(await transport.localStatus(repo));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [repo]);
  useEffect(() => {
    setStatus(null);
    void refresh();
  }, [refresh]);

  const s = stateOf(status, error);
  return (
    <>
      <button
        className={`local-pick is-${s.level}`}
        disabled={busy}
        title={tip(
          "Local model (Ollama)",
          `${s.detail}\nThe hybrid and local power tiers run agents on this model: no Claude tokens, no cost, but slower. hybrid builds locally while Claude plans and checks; local runs every role there.${busy ? "\nStop this repo's run to change it." : ""}`,
        )}
        onClick={() => {
          setOpen(true);
          void refresh();
        }}
      >
        <span className="local-dot" aria-hidden />
        <span className="muted">Local:</span> {s.label}
      </button>
      {open && (
        <LocalModelDialog
          repo={repo}
          status={status}
          error={error}
          onRefresh={refresh}
          onClose={() => {
            setOpen(false);
            void refresh();
          }}
        />
      )}
    </>
  );
}

/** The model a repo would start from: its own, else the first that loads with enough context, else the first. */
const defaultPick = (status: LocalStatus | null) =>
  status ? (status.model ?? status.models.find((m) => !tooSmall(m))?.name ?? status.models[0]?.name ?? "") : "";

/**
 * The Local model popup: Ollama's models with their readiness, and check tools / make a 32k copy / use for this repo.
 * Also shown while Ollama is still being looked for or is not running, with how to get it going.
 */
function LocalModelDialog({
  repo,
  status,
  error: statusError,
  onRefresh,
  onClose,
}: {
  repo: string;
  status: LocalStatus | null;
  error: string;
  onRefresh: () => Promise<void>;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(() => defaultPick(status));
  const [working, setWorking] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  // Ollama answered after the popup opened (or came up on "Check again"): start from the repo's model.
  useEffect(() => {
    if (!selected && status?.models.length) setSelected(defaultPick(status));
  }, [status, selected]);
  const ready = status?.reachable ? status : null;
  const pick = ready?.models.find((m) => m.name === selected);

  const act = async (action: "use" | "check" | "fit") => {
    if (!pick) return;
    setWorking(
      action === "fit"
        ? `Making a 32k copy of ${pick.name}; Ollama loads it to see it fits your GPU, which can take a few minutes…`
        : action === "check"
          ? `One test call to ${pick.name} (it loads first, which can take a minute)…`
          : "Saving…",
    );
    setError("");
    setNote("");
    try {
      const r = await transport.localAction(repo, action, pick.name);
      await onRefresh();
      if (action === "use") {
        if (r.warning) setNote(r.warning);
        else onClose();
      } else if (action === "check") setNote(r.ok ? `${pick.name} calls tools: agents can use it.` : (r.detail ?? "It does not call tools."));
      else if (r.name) {
        setSelected(r.name);
        setNote(`Made ${r.name}${r.numGpu !== undefined ? ` (${r.numGpu} layers on the GPU)` : ""}. Check its tools, then use it.`);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking("");
    }
  };

  return (
    <DialogShell
      id="local-model"
      icon={<Cpu size={20} />}
      title="Local model"
      subtitle={ready ? `Ollama ${ready.version} at ${ready.baseUrl}` : "Ollama"}
      className="local-dialog"
      onClose={onClose}
      footer={
        <>
          {error || statusError ? (
            <span className="dialog-error">{error || statusError}</span>
          ) : (
            <span className="dialog-note">{working || note || (ready?.model ? `This repo uses ${ready.model}` : ready ? "No model chosen yet" : "")}</span>
          )}
          <span className="spacer" />
          {!ready && (
            <button className="ghost" disabled={!!working} onClick={() => void onRefresh()}>
              <RefreshCw size={14} aria-hidden /> Check again
            </button>
          )}
          <button onClick={onClose}>Close</button>
          {ready && (
            <button className="primary" disabled={!!working || !pick || tooSmall(pick) || pick.name === ready.model} onClick={() => void act("use")}>
              Use for this repo
            </button>
          )}
        </>
      }
    >
      <p className="dialog-intro">
        The <b>hybrid</b> power tier builds with this model while Claude plans and checks the work; <b>local</b> runs every role on it. It must call tools for
        real and load with at least 16k of context (Ollama's default is 4k). On a small GPU, a mixture-of-experts coding model such as{" "}
        <code>qwen3-coder:30b</code> works best.
      </p>
      {!status ? (
        <p className="muted">Looking for Ollama…</p>
      ) : !ready ? (
        <p className="muted">
          Ollama is not running at <code>{status.baseUrl}</code>. Install it from <b>ollama.com</b>, start it, download a model (for example{" "}
          <code>ollama pull qwen3-coder:30b</code>), then check again.
        </p>
      ) : ready.models.length === 0 ? (
        <p className="muted">
          Ollama has no models. Download one in a terminal, for example <code>ollama pull qwen3-coder:30b</code>, then reopen this window.
        </p>
      ) : (
        <div className="local-models" role="radiogroup" aria-label="Ollama models">
          {ready.models.map((m) => (
            <label key={m.name} className={`local-model${m.name === selected ? " selected" : ""}`}>
              <input type="radio" name="local-model" checked={m.name === selected} onChange={() => setSelected(m.name)} />
              <span className="local-model-name">
                <code>{m.name}</code>
                {m.name === ready.model && <span className="badge running">in use</span>}
              </span>
              <span className="muted">
                {[m.params, m.quant, gb(m.size), m.ctx ? `${Math.round(m.ctx / 1024)}k context${m.ctxSet ? "" : " (default)"}` : ""]
                  .filter(Boolean)
                  .join(" · ")}
                {m.gpu !== undefined ? ` · ${Math.round(m.gpu * 100)}% on GPU` : ""}
              </span>
              <Readiness m={m} />
            </label>
          ))}
        </div>
      )}
      {pick && (
        <div className="row">
          <button
            disabled={!!working}
            onClick={() => void act("check")}
            title={tip(
              "Check tools",
              "One short test call: agents work only with a model that answers with real tool calls, not with the call written as text.",
            )}
          >
            Check tools
          </button>
          <button
            disabled={!!working || (pick.ctxSet === true && !tooSmall(pick))}
            onClick={() => void act("fit")}
            title={tip(
              "Make a 32k copy",
              "A copy of this model that loads with 32k tokens of context. If it does not fit in GPU memory, fewer layers go on the GPU (slower, but it runs). The copy shares the model's files.",
            )}
          >
            Make a 32k copy
          </button>
        </div>
      )}
    </DialogShell>
  );
}
