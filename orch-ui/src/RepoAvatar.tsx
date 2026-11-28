// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { hueOf, monogram } from "./avatar";

/**
 * A repo's coloured monogram (see avatar.ts). `status`: the repo's status tone, shown as a dot on its corner
 * (running, done, failed, warn; "" for none); `flash`: a pulse when a run just ended.
 */
export function RepoAvatar({ name, size = 22, status, flash, group }: { name: string; size?: number; status?: string; flash?: string; group?: boolean }) {
  const hue = hueOf(name);
  return (
    <span
      className={`repo-avatar${group ? " is-group" : ""}`}
      style={{ "--hue": hue, width: size, height: size, fontSize: Math.round(size * 0.42) } as React.CSSProperties}
      aria-hidden
    >
      {monogram(name)}
      {status !== undefined && <span className={`status ${status}${flash ? ` flash-${flash}` : ""}`} />}
    </span>
  );
}
