// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// The desktop app's window outside the page: its title, taskbar progress and attention flash, the tray tooltip, what
// closing it does while runs are active, and no browser context menu or reload in a release build. No-ops elsewhere.
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { TrayIcon } from "@tauri-apps/api/tray";
import { getCurrentWindow, ProgressBarStatus, UserAttentionType } from "@tauri-apps/api/window";
import { exit } from "@tauri-apps/plugin-process";
import { isTauri } from "./transport";
import { wouldStopWork, type DesktopStatus } from "./desktopStatus";

const STATUS = {
  none: ProgressBarStatus.None,
  normal: ProgressBarStatus.Normal,
  indeterminate: ProgressBarStatus.Indeterminate,
  paused: ProgressBarStatus.Paused,
} as const;

/** The tray icon `main.rs` creates. */
const TRAY_ID = "main";

const quiet = (p: Promise<unknown>) => p.catch(() => {});

/** Show the window, title, taskbar and tray for `status`; flash the taskbar when a run starts waiting for the user. */
export function useDesktopStatus(status: DesktopStatus) {
  const lastNeeds = useRef(0);
  const { title, progress, needs } = status;
  useEffect(() => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    void quiet(win.setTitle(title));
    void quiet(win.setProgressBar({ status: STATUS[progress.state], progress: progress.value }));
    void quiet(TrayIcon.getById(TRAY_ID).then((t) => t?.setTooltip(title)));
  }, [title, progress.state, progress.value]);
  useEffect(() => {
    if (!isTauri) return;
    if (needs > lastNeeds.current) void quiet(getCurrentWindow().requestUserAttention(UserAttentionType.Informational));
    lastNeeds.current = needs;
  }, [needs]);
}

/**
 * Closing the window (or Quit in the tray) while work is active asks first: keep it running in the tray, or stop it and
 * quit. With nothing active the window closes and the app quits as before. Returns the question while it is open.
 */
export function useQuitGuard(status: DesktopStatus) {
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);
  busy.current = wouldStopWork(status);
  useEffect(() => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    const offClose = win.onCloseRequested((e) => {
      if (!busy.current) return;
      e.preventDefault();
      setAsking(true);
    });
    // Quit in the tray menu: main.rs has shown the window already.
    const offQuit = listen("quit-requested", () => (busy.current ? setAsking(true) : void exit(0)));
    return () => {
      void offClose.then((f) => f());
      void offQuit.then((f) => f());
    };
  }, []);
  return {
    asking,
    cancel: () => setAsking(false),
    /** Hide to the tray; the runs go on and the tray icon brings the window back. */
    keepRunning: () => {
      setAsking(false);
      void quiet(getCurrentWindow().hide());
    },
    /** Quit: the app's exit stops the server and every run it started. */
    quit: () => void exit(0),
  };
}

/** Text fields, and text the user selected, keep their context menu (copy, paste). */
const wantsMenu = (t: EventTarget | null) =>
  (t instanceof HTMLElement && (t.isContentEditable || !!t.closest("input, textarea, [contenteditable]"))) || !!window.getSelection()?.toString();

/** A release build: no browser context menu (Back, Reload, Inspect) and no reload keys, which would reset the UI mid-run. */
export function lockWebview() {
  // `tauri dev` loads the page from Vite (devUrl), where the inspector stays handy.
  if (!isTauri || location.origin === "http://localhost:5173") return;
  window.addEventListener("contextmenu", (e) => {
    if (!wantsMenu(e.target)) e.preventDefault();
  });
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "f5" || ((e.ctrlKey || e.metaKey) && k === "r")) e.preventDefault();
  });
}
