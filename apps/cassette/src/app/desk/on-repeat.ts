/**
 * Lately's records in the Mac and Windows window, after Resume (the founder, 2026-12-18, board card #1822: one Lately row,
 * Resume first; "Yeah, that sounds great."). Before that, of On repeat: "Yeah, we should keep 'on repeat' hidden. And, if
 * there's only ONE thing to show, and it's already showing in resume, then we still shouldn't show it. So IMO it needs at
 * least two things to be able to show up. But at two, I think we should loosen our criteria for what we show past that,
 * trying to fill one row.":
 *
 *   - it shows only with two records on repeat that no other row of Home draws, so a record Resume shows never counts,
 *     and with fewer the records are hidden (the cloud's Lately row holds that rule for every device: lib/home/compose.ts);
 *   - its row fills past them with records that clear a lower bar (twice in 30 days), the most played lately first, and
 *     where those can't fill it, a lower bar again (once in 60 days: "Fill the row");
 *   - it is one row, or two where the page is two across, so Lately always holds Resume and at least three more (the
 *     founder, 2026-12-18, the design round's A: "Go with your picks"), never a part-filled second row;
 *   - Resume leads the grid as its first card (`lead`, the kit QuickCard's lead form), the same size as the rest, and
 *     takes one of the row's places;
 *   - no record another row of Home draws is drawn here, so nothing on Home is drawn twice.
 *
 * The bars are lib/home-shelves/listening's onRepeatFill. The row is the grid's at each of its widths (QuickGrid: two
 * across, three from a pane of 864, four from 1134), so how many it draws is worked out for each and handed to it. Only
 * a person who has played nothing more than their two or three on repeat draws a short row: one short row says that's
 * all there is (R-whole-rows).
 *
 * Pure, so its test (on-repeat.test.ts) and the state plan (scripts/ci/states/on-repeat.states.tsx) run what the
 * window runs.
 */

/** The grid's columns at its widths, narrowest first (desk.module.css .quickGrid). */
export const ON_REPEAT_COLUMNS = [2, 3, 4] as const;
export type OnRepeatColumns = (typeof ON_REPEAT_COLUMNS)[number];

/** Records on repeat, drawn nowhere else on Home, before the row shows. */
export const ON_REPEAT_LEAST = 2;

/** The grid: its records in order, and how many of them it draws at each column count (one row, whole where it can be). */
export type OnRepeatGrid<T> = { records: T[]; drawn: Record<OnRepeatColumns, number> };

/** What On repeat draws, or null when it is hidden. */
export function fillOnRepeat<T extends { key: string }>(p: {
  /** Home's On repeat row (Lately's records), best first */
  repeat: readonly T[];
  /** the first row's bar, best first */
  firstRow: readonly T[];
  /** the second row's bar, best first */
  secondRow: readonly T[];
  /** the records Home's other rows draw, Resume's included */
  elsewhere: ReadonlySet<string>;
  /** Resume leads the grid (its first card, drawn by Home): it takes a place, and the counts handed back include it */
  lead?: boolean;
}): OnRepeatGrid<T> | null {
  const seen = new Set(p.elsewhere);
  const fresh = (xs: readonly T[]) => xs.filter((a) => !seen.has(a.key) && !!seen.add(a.key));
  const repeat = fresh(p.repeat);
  // On its own, On repeat shows from two records on repeat; led by Resume, Lately always shows, and with fewer than two
  // on repeat it fills the row from the looser bars (the founder, 2026-12-18, card #1822: "I want to take your
  // recommendations on shelves")
  if (!p.lead && repeat.length < ON_REPEAT_LEAST) return null;
  const all = [...repeat, ...fresh(p.firstRow), ...fresh(p.secondRow)];
  const led = p.lead ? 1 : 0;
  const drawn = {} as Record<OnRepeatColumns, number>;
  // one row (two at two across): the second bar fills what the first leaves ("Fill the row"), only a person with nothing
  // more played draws the first row short, and a second row is drawn whole or not at all (R-whole-rows)
  for (const n of ON_REPEAT_COLUMNS) {
    const most = Math.min(ON_REPEAT_ROWS[n] * n, led + all.length);
    drawn[n] = most > n ? most - (most % n) : most;
  }
  return { records: all.slice(0, Math.max(...ON_REPEAT_COLUMNS.map((n) => drawn[n])) - led), drawn };
}

/** Lately's rows at each column count: two where the page is two across, else one (the design round's A, card #1822). */
export const ON_REPEAT_ROWS: Record<OnRepeatColumns, number> = { 2: 2, 3: 1, 4: 1 };
