"use client";

/**
 * Marks: small marks that say what a thing is at a glance (a record's formats: vinyl, a CD, a cassette; and a copy that
 * is special: an exclusive, signed or limited one), each naming itself plainly in a chip when the pointer rests on it.
 * Buy's store rows are the first to wear them (card 1718).
 *
 * The founder, 2026-12-18, on Rough Trade's rows in Buy: details as "simple iconography, so it's visually much cheaper and
 * quicker for users to glance through", with "a hover experience that says the word plainly for what it is - in a way
 * that is clear, quick, and obvious but also not in the way", and "a convention we use everywhere, if we move forward".
 *
 * The chip is the bar's own (bar.css: a key down to its glyph names itself while pointed at): the raised paper, the
 * hairline ring, the label type. It waits a breath before the first one shows, then the next mark names itself at once
 * while the pointer moves along; it never takes the pointer and leaves the moment the pointer does. It sits in the top
 * layer (a popover), so a menu's scrolling list never cuts it off. A mouse only: on a touch screen the words are read
 * from the marks' label, and a phone reads them in MarksLegend under the "?" beside them (the founder: "Can we just add
 * a legend under the help button").
 *
 * A mark may be with others (`with`): it leads, they sit beside it as one group, and pointing at it puts a faint ground
 * under the group, lights it and quiets the rest, so the special mark shows which formats the special copies come in
 * (the founder: "LEAD with exclusive where we have it ... so it's clear they're 'linked'"). Pointing at a format lights
 * that format alone ("Users should be able to hover over 'vinyl' without exclusive lighting up").
 *
 * No stylesheet of its own: its looks are the kit's global bar.css, read off its data attributes (data-marks and the
 * rest), so a page that shows a Buy never takes a new sheet and webpack's grouping of the others holds.
 */

import { useEffect, useRef, useState } from "react";
import { Glyph, ICON } from "./Glyph";

export type MarkName = "vinyl" | "cd" | "cassette" | "special";
export type Mark = { name: MarkName; say: string; with?: MarkName[] };

const WAIT = 320; // a breath before the first chip, so a pointer passing over a row is never shown one
const WARM = 600; // after a chip, the next mark names itself at once for this long
let warmUntil = 0;

/** A mark's group: the one with others leads, they follow it, then the rest in their own order. */
export function markOrder(marks: ReadonlyArray<Mark>): { linked: number[]; rest: number[]; lead: number } {
  const lead = marks.findIndex((m) => m.with?.length);
  const linked = lead < 0 ? [] : [lead, ...marks.flatMap((m, i) => (i !== lead && marks[lead]!.with!.includes(m.name) ? [i] : []))];
  const rest = marks.flatMap((_, i) => (linked.includes(i) ? [] : [i]));
  return { linked, rest, lead };
}

/** What a row's words and marks say aloud, in their drawn order ("New, Exclusive vinyl, Vinyl, Cassette"). */
export function markedWords({ words, marks }: { words?: string; marks: ReadonlyArray<Mark> }): string {
  const { linked, rest } = markOrder(marks);
  return [words, ...[...linked, ...rest].map((i) => marks[i]!.say)].filter(Boolean).join(", ");
}

export function Marks({ marks, label }: { marks: ReadonlyArray<Mark>; label?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const place = (el: HTMLElement, say: string) => {
    const c = chip.current;
    if (!c || typeof c.showPopover !== "function") return;
    c.textContent = say;
    if (!c.matches(":popover-open")) c.showPopover();
    const r = el.getBoundingClientRect();
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    const room = document.documentElement.clientWidth;
    const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), room - w - 8);
    const above = r.top - h - 6;
    c.style.left = `${Math.round(left)}px`;
    c.style.top = `${Math.round(above >= 8 ? above : r.bottom + 6)}px`;
  };

  const enter = (i: number, el: HTMLElement) => {
    window.clearTimeout(timer.current);
    setAt(i);
    const say = marks[i]!.say;
    if (Date.now() < warmUntil) place(el, say);
    else timer.current = window.setTimeout(() => place(el, say), WAIT);
  };
  const leave = () => {
    window.clearTimeout(timer.current);
    setAt(null);
    const c = chip.current;
    if (c?.matches(":popover-open")) {
      c.hidePopover();
      warmUntil = Date.now() + WARM;
    }
  };

  const { linked, rest, lead } = markOrder(marks);
  // only the lead lights the group: vinyl pointed at is still just vinyl
  const groupOn = at != null && at === lead;
  const lit = (i: number) => i === at || (groupOn && linked.includes(i));
  const quiet = (i: number) => groupOn && !linked.includes(i);

  const mark = (i: number) => {
    const m = marks[i]!;
    return (
      <span
        key={m.name}
        data-mark={m.name}
        data-lit={lit(i) || undefined}
        data-quiet={quiet(i) || undefined}
        onPointerEnter={(e) => e.pointerType === "mouse" && enter(i, e.currentTarget)}
        onPointerLeave={leave}
      >
        <Glyph name={m.name} size={ICON.small} />
      </span>
    );
  };

  return (
    <span data-marks="" role="img" aria-label={label ?? [...linked, ...rest].map((i) => marks[i]!.say).join(", ")} onPointerLeave={leave}>
      {linked.length ? (
        <span data-marks-linked="" data-on={groupOn || undefined}>
          {linked.map(mark)}
        </span>
      ) : null}
      {rest.map(mark)}
      <span ref={chip} data-marks-chip="" popover="manual" aria-hidden="true" />
    </span>
  );
}

/** What each mark means, a line apiece, for a Tip's legend: a phone has no pointer, so the words live here too. */
export function MarksLegend({ marks }: { marks: ReadonlyArray<Mark> }) {
  return (
    <span data-marks-legend="">
      {marks.map((m) => (
        <span key={m.name} data-marks-legend-line="">
          <Glyph name={m.name} size={ICON.small} />
          <span>{m.say}</span>
        </span>
      ))}
    </span>
  );
}

/** A row's few words with its marks after them: "New", then vinyl and a CD. The words take the marks' own type (the
    mono the store's name and price are in), so the words and the marks read as one line (the founder, 2026-12-18: every
    store's second line in Buy is in that mono, "Every line", marks or not). */
export function Marked({ words, marks, label }: { words?: string; marks: ReadonlyArray<Mark>; label?: string }) {
  return (
    <span data-marked="">
      {words ? <span data-marked-words="">{words}</span> : null}
      {marks.length ? <Marks marks={marks} label={label} /> : null}
    </span>
  );
}
