// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Release notes for a tag: the version's section of CHANGELOG.md plus a short footer (requirements, unsigned installers).
// The release workflow uses them as the GitHub release body, and tauri-action copies that body into latest.json, which is
// what the app shows under Release notes. Usage: node scripts/release-notes.mjs v0.7.4 [--out FILE]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const FOOTER = [
  "---",
  "",
  "**Requirements:** [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) installed and logged in, and git. " +
    "The desktop app brings its own Node.js; the CLI bundle (`yaaiorch-cli-*.mjs`) needs Node.js 20+.",
  "",
  "**Install without warnings:** Windows from the [Microsoft Store](https://apps.microsoft.com/detail/9PLGJTF4M7D4) " +
    "(or `irm https://yaaiorch.dev/install.ps1 | iex` in PowerShell); macOS and Linux with " +
    "`curl -fsSL https://yaaiorch.dev/install.sh | sh`. " +
    "The installers below are not code-signed, so opened from a browser download, Windows SmartScreen and macOS Gatekeeper warn on first launch. " +
    "Installed apps update themselves.",
].join("\n");

/**
 * The body of `## [version]` in a Keep a Changelog file (up to the next `## ` heading or the link references), trimmed.
 * Throws when the version has no section or the section is empty, so a release never goes out with blank notes.
 */
export function notesFor(changelog, version) {
  const v = version.replace(/^v/, "");
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`## [${v}]`));
  if (start < 0) throw new Error(`CHANGELOG.md has no "## [${v}]" section: move [Unreleased] under it before tagging`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith("## ") || /^\[[^\]]+\]: https?:\/\//.test(l));
  const body = (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
  if (!body) throw new Error(`the CHANGELOG.md section for ${v} is empty`);
  return body;
}

/** The whole release body: the notes, then the footer. */
export const releaseBody = (changelog, version) => `${notesFor(changelog, version)}\n\n${FOOTER}\n`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [version, flag, out] = process.argv.slice(2);
  if (!version) throw new Error("usage: node scripts/release-notes.mjs VERSION [--out FILE]");
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const body = releaseBody(readFileSync(join(root, "CHANGELOG.md"), "utf8"), version);
  if (flag === "--out" && out) writeFileSync(out, body);
  else process.stdout.write(body);
}
