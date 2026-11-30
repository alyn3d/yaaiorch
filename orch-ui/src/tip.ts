// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * A tooltip with a heading: TooltipLayer shows a first line followed by a line break in bold above the rest. Every
 * tooltip that explains something uses this shape; a bare label ("Close (Esc)") or data (a path) stays one line.
 * A description that already has its own heading line, or none, is returned as it is.
 */
export function tip(heading: string, description?: string | null): string {
  if (!description || description === heading) return heading;
  if (description.includes("\n")) return description;
  return `${heading}\n${description}`;
}
