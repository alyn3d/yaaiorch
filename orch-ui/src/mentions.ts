// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// @-mentions in the goal box: which `@word` the caret is in, which repo files match it, and the text after picking one.
// Pure, so it can be unit-tested.

/** The `@query` the caret sits right after (`start`: the index of the @), or null. An @ inside a word (an email) is not one. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const m = /(^|[\s(["'`])@([^\s@]*)$/.exec(text.slice(0, caret));
  return m ? { start: caret - m[2].length - 1, query: m[2] } : null;
}

/**
 * Up to `limit` repo paths for a query: the file name starting with it first, then the name containing it, then the
 * path containing it; shorter paths first within each. Case and slash direction do not matter. An empty query lists
 * the shortest paths.
 */
export function matchFiles(files: string[], query: string, limit = 8): string[] {
  const q = query.toLowerCase().replace(/\\/g, "/");
  const rank = (f: string) => {
    const p = f.toLowerCase();
    // A group's files carry their repo's role ("frontend:src/App.tsx"): the name starts after it too.
    const name = p.slice(Math.max(p.lastIndexOf("/"), p.lastIndexOf(":")) + 1);
    if (!q) return 3;
    if (name.startsWith(q)) return 0;
    if (name.includes(q)) return 1;
    if (p.includes(q)) return 2;
    return -1;
  };
  return files
    .map((f) => ({ f, r: rank(f) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.f.length - b.f.length || a.f.localeCompare(b.f))
    .slice(0, limit)
    .map((x) => x.f);
}

/** The text with the `@query` at `start` replaced by `@path ` and where the caret goes after it. */
export function insertMention(text: string, start: number, caret: number, path: string): { text: string; caret: number } {
  const inserted = `@${path} `;
  return { text: text.slice(0, start) + inserted + text.slice(caret).replace(/^ /, ""), caret: start + inserted.length };
}

/** A safe file name for an attachment (letters, digits, dot, dash, underscore), keeping an image extension. */
export function attachmentName(name: string, type: string): string | null {
  const ext = /^image\/(png|jpe?g|gif|webp)$/.exec(type)?.[1]?.replace("jpeg", "jpg");
  if (!ext) return null;
  const base =
    name
      .replace(/\.[^.]*$/, "")
      .replace(/[^\w.-]+/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "")
      .slice(0, 40) || "image";
  return `${base}.${ext}`;
}
