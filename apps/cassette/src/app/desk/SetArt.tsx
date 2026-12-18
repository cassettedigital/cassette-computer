"use client";

/**
 * A set of records' picture (D45: a mix, a shelf of records, a label's bundle): four of its covers, two by two, unless it
 * has a drawn cover of its own (the caller draws that). Fewer than four records wear the first one's cover. Each record is
 * its covers best first (albumCovers, trackCovers), so a cover that fails falls to the next as everywhere else. `quarter`
 * is each cover's size in the two by two (a quarter of the box: half its width), so a big set (a page's head) asks the
 * ladder for covers as sharp as its box; left out, a tile's 120px.
 */

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Art } from "./Art";
import d from "./desk.module.css";
import s from "./SetArt.module.css";

export function SetArt({
  records,
  sizes,
  one,
  quarter = "120px",
  priority,
  depth,
}: {
  records: string[][];
  sizes: string;
  one?: string[];
  quarter?: string;
  priority?: boolean;
  /** The set as records you can pick up (the founder, 12-15, a label's bundle: "z-depth and parallax", then "even
      gentler and more subtle ... a liiiiittttle bit of steady movement"): pointed at, it leans a little toward the
      pointer and its covers come apart in height, each in the cover's own corner and shadow, so they slide past each
      other as the pointer moves, and drift slowly while it stays. Its host draws no frame of its own around it (a
      Tile's `loose` shape). */
  depth?: boolean;
}) {
  if (records.length < 4) return <Art src={one ?? records[0] ?? null} sizes={sizes} priority={priority} />;
  if (depth) {
    return (
      <Depth>
        {records.slice(0, 4).map((covers, i) => (
          <span key={covers[0] ?? i} className={s.cover} style={{ "--rank": i } as CSSProperties}>
            <Art src={covers} sizes={quarter} priority={priority} />
          </span>
        ))}
      </Depth>
    );
  }
  return (
    <span className={d.mixQuad}>
      {records.slice(0, 4).map((covers, i) => (
        <Art key={covers[0] ?? i} src={covers} sizes={quarter} priority={priority} />
      ))}
    </span>
  );
}

/** How long the set's lean takes to come most of the way to the pointer (a time constant, in ms): it trails the pointer
 *  softly rather than snapping to it (the founder, 12-15: "even gentler"). */
const LEAN_EASE = 220;

/**
 * The set's stage for `depth`: while the pointer is anywhere on the set's link (its name too), it writes where the pointer
 * is over the set (--px, --py, each -0.5 to 0.5), eased after it frame by frame, so the stage can lean toward it
 * (SetArt.module.css); off the link it eases back to level and stops. Only for a fine pointer with motion allowed; a
 * touch, a keyboard or reduced motion leaves it level.
 */
function Depth({ children }: { children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    const host: HTMLElement = el.closest("a") ?? el;
    let frame = 0;
    let last = 0;
    const aim = { x: 0, y: 0 };
    const at = { x: 0, y: 0 };
    const step = (now: number) => {
      const k = 1 - Math.exp(-Math.min(64, now - (last || now - 16)) / LEAN_EASE);
      last = now;
      at.x += (aim.x - at.x) * k;
      at.y += (aim.y - at.y) * k;
      const settled = Math.abs(aim.x - at.x) < 0.002 && Math.abs(aim.y - at.y) < 0.002;
      if (settled) Object.assign(at, aim);
      el.style.setProperty("--px", at.x.toFixed(3));
      el.style.setProperty("--py", at.y.toFixed(3));
      frame = settled ? 0 : requestAnimationFrame(step);
      if (settled) last = 0;
    };
    const toward = (x: number, y: number) => {
      aim.x = x;
      aim.y = y;
      if (!frame) frame = requestAnimationFrame(step);
    };
    const clamp = (v: number) => Math.max(-0.5, Math.min(0.5, v));
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      toward(clamp((e.clientX - r.left) / r.width - 0.5), clamp((e.clientY - r.top) / r.height - 0.5));
    };
    const leave = () => toward(0, 0);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <span ref={box} className={s.depth}>
      <span className={s.stage}>{children}</span>
    </span>
  );
}
