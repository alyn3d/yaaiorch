// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState, type ReactNode } from "react";

export type PickOption = { value: string; label: string; note?: string };
export type PickAction = { label: string; onClick: () => void };

/**
 * A button showing the current choice, with a menu of options (the current one checked) and optional actions under a
 * divider. Looks and behaves like OpenIn's and the Claude account menu: arrow keys, Escape, a click outside closes it.
 */
export function PickMenu({
  label,
  value,
  options,
  actions = [],
  display,
  disabled,
  title,
  align = "left",
  onPick,
}: {
  /** What is being picked, for screen readers. */
  label: string;
  value: string;
  options: PickOption[];
  actions?: PickAction[];
  /** The button's text; defaults to the current option's label. */
  display?: ReactNode;
  disabled?: boolean;
  title?: string;
  /** "right": the menu opens leftwards from the button's right edge (for a button at the right of the page). */
  align?: "left" | "right";
  onPick: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    (menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ?? menu.current?.querySelector<HTMLButtonElement>("button"))?.focus();
    const away = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const keys = (e: React.KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
    }
  };

  return (
    <div className={`pick-menu${align === "right" ? " is-right" : ""}`} ref={wrap}>
      <button
        ref={toggle}
        type="button"
        disabled={disabled}
        title={title}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="pick-value">{display ?? current?.label ?? value}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <div className="menu" role="menu" aria-label={label} ref={menu} onKeyDown={keys}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="menuitemradio"
              aria-checked={o.value === value}
              onClick={() => {
                close();
                if (o.value !== value) onPick(o.value);
              }}
            >
              <span className="check" aria-hidden>
                {o.value === value ? "✓" : ""}
              </span>
              {o.label}
              {o.note && <span className="pick-note">{o.note}</span>}
            </button>
          ))}
          {actions.length > 0 && <hr />}
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                a.onClick();
              }}
            >
              <span className="check" aria-hidden />
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
