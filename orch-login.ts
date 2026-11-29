// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * Logging a Claude profile in (`orch account --login`) and reading who it is logged in as (`orch account --json`).
 *
 * `claude auth login` needs a real terminal (it may ask questions and prints a link to open), so it runs in a terminal
 * window of its own: Windows through `cmd /c start`, macOS through Terminal (osascript), Linux through the first
 * terminal emulator found. The profile's folder goes in the environment (CLAUDE_CONFIG_DIR), never through a shell on
 * Windows; macOS and Linux name it in the command, since a terminal there may not pass the caller's environment on.
 * Pure helpers, bundled into orch.mjs and unit-tested.
 */
import type { ClaudeCmd } from "./claude-bin";

/** Who a Claude folder is logged in as. `loggedIn` null: the CLI's answer could not be read (an older CLI). */
export type AccountStatus = { loggedIn: boolean | null; email?: string; org?: string; plan?: string; method?: string };

/** `claude auth status --json` as the UI needs it; unknown fields are dropped, nothing else is passed on. */
export function parseAuthStatus(stdout: string): AccountStatus {
  const text = stdout.trim();
  let j: Record<string, unknown> | undefined;
  for (const candidate of [text, text.split(/\r?\n/).pop() ?? ""]) {
    try {
      const v = JSON.parse(candidate);
      if (v && typeof v === "object") j = v;
      break;
    } catch {
      /* try the last line: some versions print a notice first */
    }
  }
  if (!j || typeof j.loggedIn !== "boolean") return { loggedIn: null };
  const str = (k: string) => (typeof j![k] === "string" && (j![k] as string).trim() ? (j![k] as string).trim().slice(0, 200) : undefined);
  const out: AccountStatus = { loggedIn: j.loggedIn };
  const email = str("email"),
    org = str("orgName"),
    plan = str("subscriptionType"),
    method = str("authMethod");
  if (email) out.email = email;
  if (org) out.org = org;
  if (plan) out.plan = plan;
  if (method) out.method = method;
  return out;
}

/** How to open the login terminal. `wait`: the launcher returns only once the login window closes (Windows). */
export type Launch = { file: string; args: string[]; verbatim?: boolean; wait: boolean; cwd?: string };

/** Linux terminal emulators, in the order tried, with the flag after which the command's own argv follows. */
export const LINUX_TERMINALS: [string, string[]][] = [
  ["x-terminal-emulator", ["-e"]],
  ["gnome-terminal", ["--"]],
  ["konsole", ["-e"]],
  ["xfce4-terminal", ["-x"]],
  ["alacritty", ["-e"]],
  ["kitty", []],
  ["xterm", ["-e"]],
];

/** POSIX shell single quotes. */
export const shQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** The command a person can type to log a profile in themselves, when no terminal could be opened. */
export function manualLogin(platform: NodeJS.Platform, configDir?: string): string {
  return manualCommand(platform, ["auth", "login"], configDir);
}

/** What to type when no terminal could be opened: `claude <args>` for `configDir`, in `cwd` when given. */
export function manualCommand(platform: NodeJS.Platform, args: string[], configDir?: string, cwd?: string): string {
  const cmd = `claude ${args.join(" ")}`;
  if (platform === "win32") return [cwd && `cd "${cwd}"`, configDir && `$env:CLAUDE_CONFIG_DIR = "${configDir}"`, cmd].filter(Boolean).join("; ");
  return [cwd && `cd ${shQuote(cwd)} &&`, configDir && `CLAUDE_CONFIG_DIR=${shQuote(configDir)}`, cmd].filter(Boolean).join(" ");
}

/**
 * The process that opens a terminal window running `claude <args>` for `configDir` (undefined: the default folder).
 * `cwd`: the folder the window starts in (Claude finds a session to resume by it); on Windows the launcher is spawned
 * there, on macOS and Linux the command changes to it. `wait`: Windows only, the launcher returns once the window
 * closes. `find` looks a name up on PATH (POSIX). Throws when this machine has no way to open one.
 */
export function claudeTerminal(
  claude: ClaudeCmd,
  configDir: string | undefined,
  platform: NodeJS.Platform,
  find: (name: string) => string | null,
  o: { args: string[]; title: string; cwd?: string; wait?: boolean },
): Launch {
  const manual = () => manualCommand(platform, o.args, configDir, o.cwd);
  if (platform === "win32") {
    // cmd.exe: inside quotes & | < > ^ are plain text, but % still expands and a " would end the quoting. Neither
    // occurs in a normal install path; refuse rather than guess. The folder travels in the environment.
    const parts = [claude.file.replace(/^"(.*)"$/, "$1"), ...claude.pre];
    const bad = [...parts, ...o.args, o.title].find((p) => /["%\r\n]/.test(p));
    if (bad) throw new Error(`cannot open a terminal for ${bad}; run this in a terminal: ${manual()}`);
    const line = `start "${o.title}"${o.wait ? " /wait" : ""} ${parts.map((p) => `"${p}"`).join(" ")} ${o.args.join(" ")}`;
    return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", `"${line}"`], verbatim: true, wait: !!o.wait, ...(o.cwd ? { cwd: o.cwd } : {}) };
  }
  const file = claude.file.includes("/") ? claude.file : (find(claude.file) ?? claude.file);
  const argv = [...(configDir ? ["env", `CLAUDE_CONFIG_DIR=${configDir}`] : []), file, ...claude.pre, ...o.args];
  if (platform === "darwin") {
    const sh = `${o.cwd ? `cd ${shQuote(o.cwd)} && ` : ""}exec ${argv.map(shQuote).join(" ")}`;
    const script = `tell application "Terminal" to do script "${sh.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    return { file: "osascript", args: ["-e", script, "-e", 'tell application "Terminal" to activate'], wait: false };
  }
  // Some terminals (gnome-terminal's server) ignore the launcher's folder: a shell changes to it first.
  const command = o.cwd ? ["sh", "-c", `cd ${shQuote(o.cwd)} && exec ${argv.map(shQuote).join(" ")}`] : argv;
  for (const [name, flag] of LINUX_TERMINALS) {
    const term = find(name);
    if (term) return { file: term, args: [...flag, ...command], wait: false };
  }
  throw new Error(`no terminal emulator found; run this in a terminal: ${manual()}`);
}

/**
 * The process that opens a terminal running `claude auth login` for `configDir` (undefined: the default folder).
 * `find` looks a name up on PATH (POSIX). Throws when this machine has no way to open one.
 */
export function loginTerminal(claude: ClaudeCmd, configDir: string | undefined, platform: NodeJS.Platform, find: (name: string) => string | null): Launch {
  return claudeTerminal(claude, configDir, platform, find, { args: ["auth", "login"], title: "Claude login", wait: true });
}

/** A terminal that continues an agent's Claude Code session (`claude --resume ID`) in the folder it ran in. */
export function resumeTerminal(
  claude: ClaudeCmd,
  configDir: string | undefined,
  platform: NodeJS.Platform,
  find: (name: string) => string | null,
  session: string,
  cwd: string,
): Launch {
  if (!/^[\w-]{1,100}$/.test(session)) throw new Error("invalid session ID");
  return claudeTerminal(claude, configDir, platform, find, { args: ["--resume", session], title: "YAAIORCH: continue in Claude Code", cwd });
}
