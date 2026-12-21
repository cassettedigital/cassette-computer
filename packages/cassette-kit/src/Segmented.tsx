"use client";

/**
 * Segmented: the one switch between a few choices: a sort, a view, a side view's tabs, a list's filter. A thumb
 * slides to the lit choice. `clearable` lets the lit one be pressed again to light none (a filter that can show
 * everything). `fill` stretches it to its column; given `narrow` glyphs, it swaps its words for them when the words
 * won't fit. The desk's rail (Album and Up next) and the website's Tabs in their switch look both draw it. A file and
 * a sheet of its own (it lived in Desktop.tsx), so a website page that draws it carries none of the windows' parts.
 *
 * Given `onMenu`, a right-click on a choice opens what the caller offers for it. Choices put in order by hand (the
 * rail's library keys) are SegmentedMove's (SegmentedMove.tsx): it hands this switch a `mover`, so the drag, its keys and
 * their looks ride only onto the pages that reorder (the speed budgets: Discover draws this switch and never drags).
 *
 * `marks`: a small mark after a choice's word, in its line (the merch maker's Info tab carries a Light when something
 * needs a look); the mark brings its own sheet, so the switch's stays as it is.
 */

import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode, type RefObject } from "react";
import g from "./segmented.module.css";

/** What a switch whose choices go in order by hand (SegmentedMove.tsx) gives it: its box, each choice's handlers and
 *  marks, whether the last press was a drag (not a pick), and what it draws after the choices (the line, the ghost, the
 *  spoken place). */
export type SegmentedMover<T extends string> = {
  box: RefObject<HTMLDivElement | null>;
  choice: (v: T, text: string) => ButtonHTMLAttributes<HTMLButtonElement> & { [mark: `data-${string}`]: string | undefined };
  wasDrag: () => boolean;
  end: ReactNode;
};

export type SegmentedProps<T extends string> = {
  value: T | null;
  /** [value, word] or [value, word, glyph]: with a glyph the word is the spoken name and the tooltip */
  options: Array<[T, string] | [T, string, ReactNode]>;
  onChange: (v: T | null) => void;
  label: string;
  size?: "regular" | "small";
  /** pressing the lit choice lights none */
  clearable?: boolean;
  /** stretch to the column's width, the choices sharing it */
  fill?: boolean;
  /** glyphs to show in place of the words when the column is too narrow for them */
  narrow?: Partial<Record<T, ReactNode>>;
  /** a right-click on a choice: what to offer for it */
  onMenu?: (v: T, e: MouseEvent) => void;
  /** a small mark after a choice's word, in its line (a Light) */
  marks?: Partial<Record<T, ReactNode>>;
  /** SegmentedMove's: the drag into order */
  mover?: SegmentedMover<T>;
};

export function Segmented<T extends string>({ value, options, onChange, label, size = "regular", clearable, fill, narrow, onMenu, mover, marks }: SegmentedProps<T>) {
  const own = useRef<HTMLDivElement>(null);
  const box = mover?.box ?? own;

  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const keys = options.map((o) => o[0]).join("|");
  const [tight, setTight] = useState(false);
  const hasNarrow = !!narrow;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      // too narrow for the words: each choice's word wider than its share of the switch
      if (hasNarrow) {
        const words = Array.from(el.querySelectorAll<HTMLElement>("[data-word]"));
        const need = words.reduce((n, w) => n + w.scrollWidth + 18, 6);
        setTight(need > el.clientWidth + 1);
      }
      const on = el.querySelector<HTMLElement>('[aria-checked="true"]');
      const next = on ? { x: on.offsetLeft, w: on.offsetWidth } : null;
      setThumb((t) => (t?.x === next?.x && t?.w === next?.w ? t : next));
    };
    measure();
    // the switch and each choice: a choice's width settles late (its font arrives, the window was
    // out of sight while it was laid out), and the thumb follows it
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.querySelectorAll("button").forEach((b) => ro.observe(b));
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [value, keys, hasNarrow, tight]);
  return (
    <div ref={box} className={g.seg} data-size={size} data-fill={fill || undefined} data-tight={tight || undefined} role="radiogroup" aria-label={label}>
      {/* drawn once it's measured (no fade in: a window out of sight runs no transitions, and a thumb
          fading in from nothing stayed invisible until it was looked at) */}
      {thumb && <i className={g.segThumb} style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} aria-hidden="true" />}
      {options.map(([v, text, glyph]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          aria-label={glyph || tight ? text : undefined}
          title={glyph || tight ? text : undefined}
          data-glyph={glyph ? "" : undefined}
          data-choice={v}
          {...mover?.choice(v, text)}
          onClick={() => (mover?.wasDrag() ? undefined : onChange(clearable && value === v ? null : v))}
          onContextMenu={onMenu ? (e) => onMenu(v, e) : undefined}
        >
          {glyph ?? (
            <>
              <span data-word="">
                {text}
                {marks?.[v] ? <> {marks[v]}</> : null}
              </span>
              {narrow?.[v] && <span data-narrow="">{narrow[v]}</span>}
            </>
          )}
        </button>
      ))}
      {mover?.end}
    </div>
  );
}
