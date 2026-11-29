// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** `top` / `bottom`: the element's edges; `below`: the side the tooltip goes on, settled once it is measured. */
type Tip = { text: string; x: number; top: number; bottom: number; below: boolean };
const GAP = 8;
const EDGE = 8;
const DELAY = 450;

/**
 * Styled tooltips for every `title` in the app, without touching the markup: while the pointer rests on an element
 * with a title, its text moves to `data-tip` (so the browser's own tooltip does not also show) and this layer draws it
 * above the element, or below it when it does not fit above (measured before it paints). The title comes back when the pointer leaves. A first line
 * followed by a line break is the tooltip's heading. Touch screens (no hover) keep the default behaviour.
 */
export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (typeof matchMedia === "function" && matchMedia("(hover: none)").matches) return;
    let el: HTMLElement | null = null;
    let timer = 0;
    const restore = () => {
      clearTimeout(timer);
      if (el && el.dataset.tip !== undefined) {
        // React may have set a new title meanwhile; that one wins.
        if (!el.hasAttribute("title")) el.setAttribute("title", el.dataset.tip);
        delete el.dataset.tip;
      }
      el = null;
      setTip(null);
    };
    const over = (e: MouseEvent) => {
      const target = e.target instanceof Element ? (e.target.closest("[title]") as HTMLElement | null) : null;
      if (!target || target === el) return;
      restore();
      const text = target.getAttribute("title");
      if (!text?.trim()) return;
      el = target;
      target.dataset.tip = text;
      target.removeAttribute("title");
      timer = window.setTimeout(() => {
        if (!el?.isConnected) return;
        const r = el.getBoundingClientRect();
        setTip({ text, x: r.left + r.width / 2, top: r.top, bottom: r.bottom, below: false });
      }, DELAY);
    };
    const out = (e: MouseEvent) => {
      if (!el) return;
      const to = e.relatedTarget as Node | null;
      if (to && el.contains(to)) return;
      restore();
    };
    document.addEventListener("mouseover", over);
    document.addEventListener("mouseout", out);
    document.addEventListener("mousedown", restore, true);
    document.addEventListener("keydown", restore, true);
    window.addEventListener("scroll", restore, true);
    window.addEventListener("blur", restore);
    return () => {
      restore();
      document.removeEventListener("mouseover", over);
      document.removeEventListener("mouseout", out);
      document.removeEventListener("mousedown", restore, true);
      document.removeEventListener("keydown", restore, true);
      window.removeEventListener("scroll", restore, true);
      window.removeEventListener("blur", restore);
    };
  }, []);

  // Above when it fits, else below when that fits, else on the side with more room.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!tip || !box.current) return;
    const h = box.current.offsetHeight;
    const fitsAbove = tip.top - GAP - h >= EDGE;
    const fitsBelow = tip.bottom + GAP + h <= window.innerHeight - EDGE;
    const below = !fitsAbove && (fitsBelow || window.innerHeight - tip.bottom > tip.top);
    if (below !== tip.below) setTip({ ...tip, below });
  }, [tip]);

  if (!tip) return null;
  // Kept on screen: centred on the element, but never closer than 12 px to a window edge.
  const half = Math.min(170, (window.innerWidth - 24) / 2);
  const x = Math.min(Math.max(tip.x, 12 + half), window.innerWidth - 12 - half);
  const [head, ...rest] = tip.text.split("\n");
  return (
    <div ref={box} className={`tooltip${tip.below ? " is-below" : ""}`} style={{ left: x, top: tip.below ? tip.bottom + GAP : tip.top - GAP }} role="tooltip">
      {rest.length ? (
        <>
          <strong>{head}</strong>
          {rest.join("\n")}
        </>
      ) : (
        head
      )}
    </div>
  );
}
