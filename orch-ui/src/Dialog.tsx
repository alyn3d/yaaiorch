// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, type ReactNode } from "react";
import { tip } from "./tip";
import { X } from "lucide-react";

/**
 * A modal form: a header with an icon tile, title, subtitle and ✕; a scrolling body; a footer bar for the actions.
 * Escape or a click on the blurred backdrop closes it. Used by New project, the repo group form and Settings.
 */
export function DialogShell({
  id,
  icon,
  title,
  subtitle,
  className = "",
  footer,
  onClose,
  children,
}: {
  /** Prefix for the title's id (aria-labelledby). */
  id: string;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  className?: string;
  footer: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Escape with the focus outside the dialog too: a focused button that turns disabled (Search → Searching…) drops the
  // focus to the page, where the dialog's own key handler never hears it.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const at = document.activeElement;
      if (at && at !== document.body && box.current?.contains(at)) return; // the dialog's handler has it
      if (at && at !== document.body) return; // something else (a menu, another layer) has the focus
      close.current();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return (
    <div
      className="modal-backdrop dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={box}
        className={`card modal dialog ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <header className="dialog-head">
          <span className="dialog-icon" aria-hidden>
            {icon}
          </span>
          <div className="dialog-titles">
            <h2 id={`${id}-title`}>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="ghost icon-button" aria-label="Close" title="Close (Esc)" onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        <footer className="dialog-foot">{footer}</footer>
      </section>
    </div>
  );
}

/**
 * A labelled field: the label above, a hint (or an error, in red) below. `menu`: it holds a menu button (PickMenu),
 * so it is a <div>, since a <label> would send every click inside it to that button and reopen the menu.
 */
export function Field({
  label,
  hint,
  error,
  grow,
  title,
  menu,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | false;
  grow?: boolean;
  title?: string;
  menu?: boolean;
  children: ReactNode;
}) {
  const Tag = menu ? "div" : "label";
  return (
    <Tag className={`field${grow ? " grow" : ""}${error ? " has-error" : ""}`} title={title ? tip(label, title) : undefined}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-hint error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </Tag>
  );
}
