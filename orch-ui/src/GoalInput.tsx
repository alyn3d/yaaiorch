// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { insertMention, matchFiles, mentionAt } from "./mentions";
import { isRemotePage, transport } from "./transport";
import { toast } from "./Toaster";

/** How an attached image is named in the goal text: the agents open the path. */
const imageTag = (path: string) => `[image: ${path}]`;

/** The repo's file list for @-mentions, kept a minute so typing never waits on Git. */
const fileCache = new Map<string, { at: number; files: Promise<string[]> }>();
function filesOf(repo: string): Promise<string[]> {
  const hit = fileCache.get(repo);
  if (hit && Date.now() - hit.at < 60_000) return hit.files;
  const files = transport.files(repo).catch(() => []);
  fileCache.set(repo, { at: Date.now(), files });
  return files;
}

/**
 * The goal box: a textarea where `@` suggests repo files (arrows, Enter or Tab to pick, Escape to close) and a pasted or
 * dropped image is saved to the repo's .orchestrator/attachments and named in the goal, so the agents can open it.
 * Every other key goes to `onKeyDown` (Ctrl+Enter runs the goal).
 */
export function GoalInput({
  repo,
  value,
  onChange,
  onKeyDown,
  placeholder,
  rows = 3,
  label = "Goal",
}: {
  repo: string;
  value: string;
  onChange: (v: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
  /** The textarea's accessible name. */
  label?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [menu, setMenu] = useState<{ start: number; items: string[]; pick: number } | null>(null);
  const [uploading, setUploading] = useState(0);
  /** Images attached here, with a local preview; one shows while its `[image: …]` is still in the goal. */
  const [shots, setShots] = useState<{ path: string; url: string; name: string }[]>([]);
  const visible = shots.filter((s) => value.includes(imageTag(s.path)));
  // The previews are local object URLs: freed when the goal box goes away.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const removeShot = (path: string) => {
    const tag = imageTag(path);
    onChange(value.replace(` ${tag}`, "").replace(tag, "").replace(/ {2,}/g, " "));
  };

  const suggest = (text: string, caret: number) => {
    const m = mentionAt(text, caret);
    if (!m) return setMenu(null);
    void filesOf(repo).then((files) => {
      // Still the same mention once the list arrives?
      const now = ref.current && mentionAt(ref.current.value, ref.current.selectionStart);
      if (!now || now.start !== m.start) return;
      const items = matchFiles(files, now.query);
      setMenu(items.length ? { start: now.start, items, pick: 0 } : null);
    });
  };

  const choose = (path: string) => {
    const el = ref.current;
    if (!el || !menu) return;
    const next = insertMention(el.value, menu.start, el.selectionStart, path);
    onChange(next.text);
    setMenu(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  };

  /** Put text in at the caret (or the end), with a space on either side when needed. */
  const insertAtCaret = (text: string) => {
    // The live text, not `value`: several images arrive one after another, each after a render.
    const el = ref.current;
    const cur = el ? el.value : value;
    const at = el ? el.selectionStart : cur.length;
    const before = cur.slice(0, at);
    const after = cur.slice(at);
    const piece = `${before && !/\s$/.test(before) ? " " : ""}${text}${after && !/^\s/.test(after) ? " " : ""}`;
    onChange(before + piece + after);
  };

  const attach = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return false;
    if (isRemotePage) {
      toast.error("Attach images on the PC");
      return true;
    }
    setUploading((n) => n + images.length);
    for (const f of images) {
      try {
        const path = await transport.attach(repo, f);
        insertAtCaret(imageTag(path));
        const url = URL.createObjectURL(f);
        urls.current.push(url);
        setShots((all) => [...all, { path, url, name: f.name || "screenshot" }]);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    return true;
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...e.clipboardData.files];
    if (files.some((f) => f.type.startsWith("image/"))) {
      e.preventDefault();
      void attach(files);
    }
  };
  const onDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    e.preventDefault();
    void attach(files);
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menu && !e.ctrlKey && !e.metaKey) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setMenu({ ...menu, pick: (menu.pick + step + menu.items.length) % menu.items.length });
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        choose(menu.items[menu.pick]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMenu(null);
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className="goal-input">
      <textarea
        ref={ref}
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={!!menu}
        placeholder={placeholder}
        value={value}
        rows={rows}
        onChange={(e) => {
          onChange(e.target.value);
          suggest(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={keyDown}
        onClick={(e) => suggest(e.currentTarget.value, e.currentTarget.selectionStart)}
        onBlur={() => setTimeout(() => setMenu(null), 150)}
        onPaste={onPaste}
        onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
        onDrop={onDrop}
      />
      {(visible.length > 0 || uploading > 0) && (
        <div className="goal-shots">
          {visible.map((s) => (
            <figure key={s.path} className="goal-shot" title={`${s.name}\nThe agents get it as ${s.path}`}>
              <img src={s.url} alt={s.name} />
              <button type="button" className="goal-shot-remove" aria-label={`Remove ${s.name}`} onClick={() => removeShot(s.path)}>
                <X size={12} aria-hidden />
              </button>
            </figure>
          ))}
          {uploading > 0 && <span className="goal-input-status muted">Attaching image…</span>}
        </div>
      )}
      {menu && (
        <ul className="mention-menu" role="listbox" aria-label="Files">
          {menu.items.map((f, i) => {
            const cut = f.lastIndexOf("/") + 1;
            return (
              <li
                key={f}
                role="option"
                aria-selected={i === menu.pick}
                className={i === menu.pick ? "is-active" : ""}
                // mousedown, not click: the textarea would lose focus (and close the menu) first.
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(f);
                }}
              >
                <span className="mention-name">{f.slice(cut)}</span>
                {cut > 0 && <span className="mention-dir muted">{f.slice(0, cut - 1)}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
