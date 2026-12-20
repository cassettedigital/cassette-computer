"use client";

/**
 * Lifting a thing and carrying it to a new place among its neighbours: the kit's one way to put things in order by
 * dragging (the founder, 2026-12-19: the rail's library keys, "I'd just love to be able to reorder them"; Edit Home,
 * "an apple style 'grab and drag'"). Segmented's choices go along a line (x), a Settings list's rows down a column (y).
 *
 * Pressed and moved a few pixels, the thing dims where it was and its word rides with the pointer; a line opens in the
 * gap where it would land, and nothing else moves until the drop. A drop where it already is changes nothing. Escape,
 * or the pointer taken away, puts it back. The click that ends a drag is the drop, never a press of what was lifted.
 *
 * Every caller has a keyboard way too, the same moves without the pointer (the director, 2026-12-19: "Drag needs a
 * keyboard way too"): Settings' grips move with the arrow keys, Segmented's choices with Option and the arrows. After
 * any move, drag or key, a screen reader hears the thing's new place (`said`, drawn by the caller as a status line,
 * placeSaid's words). lift.test.ts fails a caller that takes useLift without both.
 */

import { useRef, useState, type PointerEvent, type RefObject } from "react";

/**
 * Whether a thing can land in the gap in front of `before`, in a list where some things hold their place (`movable`
 * false: Edit Home's Lately and Radio): in front of a thing that can move, or just after the last one that can. Nothing
 * lands above a first thing that holds its place, or below a last one.
 */
export function canLand(movable: readonly boolean[], before: number): boolean {
  if (before < 0 || before > movable.length) return false;
  if (before < movable.length && movable[before]) return true;
  return before > 0 && movable[before - 1] && !movable.slice(before).some(Boolean);
}

/** What a screen reader hears after a thing moves: its name and its new place. */
export const placeSaid = (word: string, at: number, of: number) => `${word}, ${at} of ${of}`;

/** How far a press moves before it is a drag, not a click. */
export const DRAG_FROM = 4;

export type Held<T> = { v: T; word: string; x: number; y: number };

export function useLift<T extends string>(
  box: RefObject<HTMLElement | null>,
  {
    order,
    items,
    axis,
    onMove,
    allowed = () => true,
  }: {
    /** the things as they stand, in their order (or how to read them when a drag starts) */
    order: readonly T[] | (() => readonly T[]);
    /** the things' own elements inside the box, in the same order */
    items: string;
    axis: "x" | "y";
    /** a thing dropped in a new place: `before` is the index, among the things as they stand, it lands in front of */
    onMove?: (v: T, before: number) => void;
    /** whether the gap in front of this index is a place a thing can land (a row that holds its place has none) */
    allowed?: (before: number, v: T) => boolean;
  },
) {
  const [held, setHeld] = useState<Held<T> | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const dragged = useRef(false);
  /** say a thing's new place once it is drawn there: `place` reads it from the page after the move */
  const tell = (place: () => string | null) =>
    requestAnimationFrame(() => {
      const text = place();
      if (!text) return;
      // the same words again (moved back and forth) are said again: the line empties first
      setSaid("");
      requestAnimationFrame(() => setSaid(text));
    });
  const lo = axis === "x" ? "left" : "top";
  const hi = axis === "x" ? "right" : "bottom";
  const size = axis === "x" ? "width" : "height";
  /** where a lifted thing would land, by the pointer: the gap nearest it, or null where it is or can't go */
  const landing = (v: T, at: number): { before: number | null; line: number | null } => {
    const els = Array.from(box.current?.querySelectorAll<HTMLElement>(items) ?? []);
    if (!els.length) return { before: null, line: null };
    let before = els.length;
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (at < r[lo] + r[size] / 2) {
        before = i;
        break;
      }
    }
    const from = (typeof order === "function" ? order() : order).indexOf(v);
    if (before === from || before === from + 1 || !allowed(before, v)) return { before: null, line: null };
    const start = box.current!.getBoundingClientRect()[lo];
    // the middle of the gap: between the thing above and the one below (or at the last one's far edge)
    const prev = before > 0 ? els[before - 1].getBoundingClientRect()[hi] : null;
    const next = before < els.length ? els[before].getBoundingClientRect()[lo] : null;
    const edge = prev !== null && next !== null ? (prev + next) / 2 : (next ?? prev!);
    return { before, line: Math.round(edge - start) - 1 };
  };
  const press = (e: PointerEvent, v: T, word: string) => {
    if (e.button !== 0 || !onMove) return;
    const from = { x: e.clientX, y: e.clientY };
    let going: { before: number | null } | null = null;
    dragged.current = false;
    const move = (m: globalThis.PointerEvent) => {
      if (!going && Math.hypot(m.clientX - from.x, m.clientY - from.y) < DRAG_FROM) return;
      const at = landing(v, axis === "x" ? m.clientX : m.clientY);
      going = { before: at.before };
      dragged.current = true;
      setHeld({ v, word, x: m.clientX, y: m.clientY });
      setLine(at.line);
    };
    const done = (drop: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      setHeld(null);
      setLine(null);
      if (drop && going?.before != null) onMove(v, going.before);
    };
    const up = () => done(true);
    const cancel = () => done(false);
    const key = (k: KeyboardEvent) => k.key === "Escape" && done(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
  };
  /** a click right after a drag is the drop, not a press */
  const wasDrag = () => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  };
  return { held, line, press, wasDrag, said, tell };
}
