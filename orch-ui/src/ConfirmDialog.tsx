// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { ReactNode } from "react";

/** A small modal asking to confirm one action. Escape or a click outside cancels; focus starts on the confirm button. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
  secondary,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** A third choice between Cancel and the confirm button. */
  secondary?: { label: string; onClick: () => void };
}) {
  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <section
        className="card modal confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
      >
        <h2 id="confirm-title">{title}</h2>
        <div className="confirm-body">{children}</div>
        <div className="row confirm-actions">
          <span className="spacer" />
          <button onClick={onCancel}>Cancel</button>
          {secondary && <button onClick={secondary.onClick}>{secondary.label}</button>}
          <button className={danger ? "danger" : "primary"} autoFocus onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
