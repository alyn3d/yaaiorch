// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// How the desktop app was installed: "store" (the Microsoft Store's MSIX package) or "direct" (the setup, the .msi, an
// install script, a build). A Store install must not update itself, since the Store does that: the updater asks here
// first. Anything uncertain (the browser UI, an older shell without the command, an error) counts as direct, so updates
// stay on.

export type InstallKind = "store" | "direct";

export const isStoreKind = (answer: unknown): boolean => answer === "store";

const inDesktopApp = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

// Imported only when asked, so this module loads without Tauri (the browser UI, unit tests).
const askShell = async (): Promise<string> => {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("install_kind");
};

let cached: Promise<InstallKind> | null = null;

/** The install kind; `load` replaces the question to the desktop shell (tests). Only the shell's answer is cached. */
export function installKind(load?: () => Promise<unknown>): Promise<InstallKind> {
  const ask = (q: () => Promise<unknown>): Promise<InstallKind> =>
    q().then(
      (a) => (isStoreKind(a) ? "store" : "direct"),
      () => "direct" as const,
    );
  if (load) return ask(load);
  if (!inDesktopApp()) return Promise.resolve("direct");
  cached ??= ask(askShell);
  return cached;
}
