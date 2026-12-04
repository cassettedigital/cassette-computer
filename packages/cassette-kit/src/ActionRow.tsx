"use client";

/**
 * The one row of keys (design wave 4: ActionRow moves into the kit), on the website, in the account panes and in the
 * Mac and Windows windows. The founder, 2026-11-19: "we need to componentize our action rows and standardize the way
 * they work across our entire ecosystem"; 2026-11-17: "buttons that grid down the page look AWFUL".
 *
 * Always one line, never a second row of whatever didn't fit. When the row can't hold every key at its whole name, the
 * keys give way in a fixed order (row-fit.ts): the play key to its short word, a word beside a glyph to its glyph, a
 * name to its short form, the play key to its glyph; last, the named keys shrink. The row is measured, not guessed,
 * and right from the first frame: it carries a one-line script that fits it as the page is read (a streamed page is
 * put in place after it is read); once the page's code runs, it fits again whenever it or one of its keys changes
 * size. A menu in the row (Buy) hangs from the row.
 *
 * Every key says how it gives way (the Button's `give`): "play", "name", "word", or "keep" for one that never changes.
 * One "keep" per row, except in `halves`. The row says so in development when a key doesn't; the design check's `rows`
 * section holds the same rule in the code and refuses a row of keys built anywhere else.
 *
 * Its density is the frame's (data-density): the website's 48 keys 12 apart, the compact 34 keys 8 apart in the panes
 * and windows. Its forms (D44: the player's transport, filter chips and the editors' toolbars all go through it):
 *   keys       (the default) a page's actions, giving way as above
 *   head       a record head's row (album, playlist, mix, artist, the CD rip screen, a lead record): a page-scale job,
 *              so its keys are the website's head keys in every frame, 48 with the page's letters, never the compact 34
 *              (C-play-sizes: one set of play sizes, the website's rows the model); it gives way as keys does
 *   transport  the player's keys, centred and spread, never giving way (its sizes provisional: never seen playing)
 *   chips      choices and filters (Chip), a set that wraps onto more lines rather than giving way
 *   toolbar    an editor's small keys, close together from the start, never giving way
 *
 * `halves`: two keys as an equal pair, each half the row, nothing giving way (an account card's Cancel and Sign in,
 * a record head's Play and Shuffle). `apart`: the first key at the row's start and the rest at its end (the note box's
 * Add a screenshot, then Cancel and Send: the founder, 2026-11-27, "'add a screenshot' aligned with 'cancel' and
 * 'send'"). `more`: the ··· key, drawn last and kept. `centred`: under a page top that is
 * centred on a phone (the album's, the artist's), the keys keep their own widths in the middle. A lone key always takes
 * its own width (BUG-1147). Where the row sits is its parent's business: it takes no class and no style.
 */

import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { rowGiveProblems } from "./row-give";
import { fitRow, ROW_FIT_NOW, ROW_WATCH } from "./row-fit";
import r from "./actionrow.module.css";

const never = () => () => {};

export type RowForm = "keys" | "head" | "transport" | "chips" | "toolbar";

type Watched = HTMLDivElement & { [ROW_WATCH]?: ResizeObserver };

export function ActionRow({
  children,
  form = "keys",
  centred,
  end,
  nameLast,
  halves,
  apart,
  more,
  label,
}: {
  children: ReactNode;
  form?: RowForm;
  centred?: boolean;
  /** The keys sit at the row's end (the radio night's corner), by an auto margin, so a row too long for a phone still
      runs out at its end, where the fit sees it. */
  end?: boolean;
  /** The named key (data-give "name") holds its words longest: the play key and the words beside glyphs are circles
      before it shortens, and stay circles (D17: a station's Support, Tune in and Save). */
  nameLast?: boolean;
  halves?: boolean;
  /** The first key at the row's start, the rest at its end; the fit still sees the row run out at its end. */
  apart?: boolean;
  /** The ··· key (a menu of the rest), drawn last; it never gives way. */
  more?: ReactNode;
  /** The row's name for a screen reader, for a toolbar or a set of chips. */
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fits = form === "keys" || form === "head";
  // the script only while the server's page is being read and taken over: a row drawn later fits in its effect
  const read = useSyncExternalStore(never, () => false, () => true);
  // every render: the row's keys may have changed
  useLayoutEffect(() => {
    const row = ref.current as Watched | null;
    if (!row || !fits) return;
    // the first-frame script's watcher (row-fit.ts) hands over to this one
    const first = row[ROW_WATCH];
    if (first) {
      first.disconnect();
      delete row[ROW_WATCH];
    }
    fitRow(row);
    if (process.env.NODE_ENV !== "production") {
      for (const problem of rowGiveProblems(row, !!halves)) console.error(`ActionRow: ${problem}.`);
    }
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => fitRow(row));
    ro.observe(row);
    for (const kid of Array.from(row.children)) ro.observe(kid);
    return () => ro.disconnect();
  });
  return (
    // the step attributes are the script's to set (before the page's code runs), never React's
    <div
      ref={ref}
      className={r.row}
      data-form={form}
      data-centred={centred || undefined}
      data-end={end || undefined}
      data-name-last={nameLast || undefined}
      data-halves={halves || undefined}
      data-apart={apart || undefined}
      role={form === "toolbar" ? "toolbar" : label ? "group" : undefined}
      aria-label={label}
      suppressHydrationWarning
    >
      {children}
      {more && (
        <span className={r.more} data-more="">
          {more}
        </span>
      )}
      {fits && read && <script dangerouslySetInnerHTML={{ __html: ROW_FIT_NOW }} />}
    </div>
  );
}
