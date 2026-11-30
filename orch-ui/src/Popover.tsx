// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState, type ReactNode } from "react";
import { tip } from "./tip";

/**
 * A small button that opens a panel above it (the sidebar footer's settings). A click outside or Escape closes it and
 * gives focus back to the button. `className` styles the wrapper; the panel is `.popover-panel`.
 */
export function Popover({
  label,
  icon,
  title,
  className = "",
  children,
}: {
  /** The panel's name, for screen readers. */
  label: string;
  /** The button's content (an icon). */
  icon: ReactNode;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className={`popover ${className}`} ref={wrap}>
      <button
        ref={toggle}
        type="button"
        className={`ghost icon-button${open ? " is-open" : ""}`}
        aria-label={label}
        title={tip(label, title)}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        {icon}
      </button>
      {open && (
        <div className="popover-panel" role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}
