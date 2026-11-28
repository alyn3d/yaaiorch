// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastKind = "success" | "error" | "info";
type Toast = { id: number; kind: ToastKind; text: string; leaving?: boolean };

// A tiny store: anything can call toast.success(…) and the one Toaster on the page shows it.
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<(t: Toast[]) => void>();
const emit = () => listeners.forEach((l) => l(toasts));
const LIFETIME: Record<ToastKind, number> = { success: 3200, info: 4200, error: 8000 };

function dismiss(id: number) {
  // Fade out first, then go.
  toasts = toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t));
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, 220);
}
function show(kind: ToastKind, text: string) {
  // The same message again (a repeated error) does not stack up.
  if (toasts.some((t) => t.text === text && !t.leaving)) return;
  const id = nextId++;
  toasts = [...toasts.slice(-3), { id, kind, text }];
  emit();
  setTimeout(() => dismiss(id), LIFETIME[kind]);
}
export const toast = {
  success: (text: string) => show("success", text),
  error: (text: string) => show("error", text),
  info: (text: string) => show("info", text),
};

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };

/** The stack in the bottom-right corner (bottom, full width, on phones). Errors stay longer and can be closed. */
export function Toaster() {
  const [list, setList] = useState<Toast[]>(toasts);
  useEffect(() => {
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);
  return (
    <div className="toaster" aria-live="polite">
      {list.map((t) => {
        const Icon = ICONS[t.kind];
        return (
          <div key={t.id} className={`toast ${t.kind}${t.leaving ? " is-leaving" : ""}`} role={t.kind === "error" ? "alert" : "status"}>
            <Icon size={17} aria-hidden />
            <span className="toast-text">{t.text}</span>
            <button className="ghost icon-button" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              <X size={14} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
