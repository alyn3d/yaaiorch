// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// A repo's avatar: a monogram and a hue, both from its name, so the same repo looks the same everywhere and on every
// start. Pure, unit-tested.

/** Up to two letters: the first of the first two words ("shop-api" → "SA", "myApp" → "MA"), else the first two ("notes" → "NO"). */
export function monogram(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (!words.length) return "?";
  const letters = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return letters.toUpperCase();
}

/** A hue (0–359) from the name: a small string hash, so similar names still land on different colours. */
export function hueOf(name: string): number {
  let h = 2166136261;
  for (const ch of name.toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 360;
}
