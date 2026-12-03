// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Desktop notifications: the Tauri notification plugin in the desktop app, the browser's Notification API in
// browser mode. Off until the user turns them on (the browser asks for permission then).
import { invoke, type PluginListener } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isPermissionGranted, onAction, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { isTauri } from "./transport";
import { installKind } from "./installKind";

const KEY = "yaaiorch.notify";

export function notifyOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

async function permitted(ask: boolean): Promise<boolean> {
  if (isTauri) return (await isPermissionGranted()) || (ask && (await requestPermission()) === "granted");
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") return true;
  return ask && Notification.permission !== "denied" && (await Notification.requestPermission()) === "granted";
}

/** Turn notifications on or off; returns whether they are on (permission can be refused). */
export async function setNotifyOn(on: boolean): Promise<boolean> {
  const ok = on && (await permitted(true));
  try {
    localStorage.setItem(KEY, ok ? "1" : "0");
  } catch {
    /* storage blocked: on for this page only */
  }
  return ok;
}

/** What a click on a notification opens: the repo (or group) it is about, and the event that raised it. */
export type NotifyTarget = { repo: string; event: string };

let onClick: ((t: NotifyTarget) => void) | null = null;

const isTarget = (x: unknown): x is NotifyTarget => !!x && typeof (x as NotifyTarget).repo === "string" && typeof (x as NotifyTarget).event === "string";

/** The window to the front, also out of the tray (desktop) or from another tab (browser). */
async function bringToFront() {
  if (!isTauri) return window.focus();
  const win = getCurrentWindow();
  await win.show();
  await win.unminimize();
  await win.setFocus();
}

/**
 * A click on a notification brings the window to the front and calls `cb` with what it is about. Desktop: the plugin
 * reports a click only while a listener exists, and on Windows only while the toast is on screen (not from the Action
 * Center). Returns the function that removes it.
 */
export function onNotificationClick(cb: (t: NotifyTarget) => void): () => void {
  onClick = cb;
  let listener: PluginListener | undefined;
  let storeListener: UnlistenFn | undefined;
  let gone = false;
  const clicked = (extra: unknown) => {
    void bringToFront().catch(() => {});
    if (isTarget(extra)) onClick?.(extra);
  };
  if (isTauri) {
    void onAction((e) => clicked(e.notification?.extra)).then(
      (l) => (gone ? void l.unregister() : (listener = l)),
      () => {},
    );
    // A Store install's toasts come from the shell (store_notify), which reports a click as this event.
    void listen("store-notification-action", (e) => clicked(e.payload)).then(
      (u) => (gone ? u() : (storeListener = u)),
      () => {},
    );
  }
  return () => {
    gone = true;
    if (onClick === cb) onClick = null;
    void listener?.unregister();
    storeListener?.();
  };
}

/** Show one, if they are on and the window is not what the user is looking at; a click opens `target`. */
export async function notify(n: { title: string; body: string }, target?: NotifyTarget) {
  if (!notifyOn() || (!document.hidden && document.hasFocus())) return;
  try {
    if (!(await permitted(false))) return;
    // Windows drops a Store install's toasts sent under the plugin's app ID, so the shell sends those under the package's.
    if (isTauri && (await installKind()) === "store") await invoke("store_notify", { title: n.title, body: n.body, extra: target ?? null });
    else if (isTauri) sendNotification({ ...n, ...(target ? { extra: target } : {}) });
    else {
      const shown = new Notification(n.title, { body: n.body, icon: "/logo-64.png" });
      shown.onclick = () => {
        void bringToFront();
        shown.close();
        if (target) onClick?.(target);
      };
    }
  } catch {
    /* a notification is never worth an error */
  }
}
