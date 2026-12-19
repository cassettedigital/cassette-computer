/**
 * Home's On repeat in the Mac and Windows window (the founder, 2026-12-18: "Yeah, we should keep 'on repeat' hidden.
 * And, if there's only ONE thing to show, and it's already showing in resume, then we still shouldn't show it. So IMO
 * it needs at least two things to be able to show up. But at two, I think we should loosen our criteria for what we
 * show past that, trying to fill one row. And if we make it to a second row, we should loosen our criteria for what it
 * takes to fill that second row."):
 *
 *   - it shows only with two records on repeat (Home's On repeat row: played three times in 14 days) that no other row
 *     of Home draws, so a record Resume shows never counts, and with fewer the row is hidden;
 *   - its first row fills past them with records that clear a lower bar (twice in 30 days), the most played lately
 *     first, and where those can't fill it, with records that clear the lower bar again (once in 60 days: the founder,
 *     2026-12-18, of two on repeat and nothing more played twice, three and four across: "Fill the row");
 *   - only when those run past the first row does it go to a second, filled with records that clear a lower bar again
 *     (once in 60 days), and only when the second row fills; else it stays one row;
 *   - no record another row of Home draws is drawn here, so nothing on Home is drawn twice.
 *
 * The bars are lib/home-shelves/listening's onRepeatFill. The rows are the grid's at each of its widths (QuickGrid: two
 * across, three from a pane of 864, four from 1134), so how many it draws is worked out for each and handed to it.
 * Only a person who has played nothing more than their two or three on repeat draws a short row: one short row says
 * that's all there is (R-whole-rows).
 *
 * Pure, so its test (on-repeat.test.ts) and the state plan (scripts/ci/states/on-repeat.states.tsx) run what the
 * window runs.
 */

/** The grid's columns at its widths, narrowest first (desk.module.css .quickGrid). */
export const ON_REPEAT_COLUMNS = [2, 3, 4] as const;
export type OnRepeatColumns = (typeof ON_REPEAT_COLUMNS)[number];

/** Records on repeat, drawn nowhere else on Home, before the row shows. */
export const ON_REPEAT_LEAST = 2;

/** The grid: its records in order, and how many of them it draws at each column count (a whole first row, or two). */
export type OnRepeatGrid<T> = { records: T[]; drawn: Record<OnRepeatColumns, number> };

/** What On repeat draws, or null when it is hidden. */
export function fillOnRepeat<T extends { key: string }>(p: {
  /** Home's On repeat row, best first */
  repeat: readonly T[];
  /** the first row's bar, best first */
  firstRow: readonly T[];
  /** the second row's bar, best first */
  secondRow: readonly T[];
  /** the records Home's other rows draw, Resume's included */
  elsewhere: ReadonlySet<string>;
}): OnRepeatGrid<T> | null {
  const seen = new Set(p.elsewhere);
  const fresh = (xs: readonly T[]) => xs.filter((a) => !seen.has(a.key) && !!seen.add(a.key));
  const repeat = fresh(p.repeat);
  if (repeat.length < ON_REPEAT_LEAST) return null;
  const first = [...repeat, ...fresh(p.firstRow)];
  const all = [...first, ...fresh(p.secondRow)];
  const drawn = {} as Record<OnRepeatColumns, number>;
  for (const n of ON_REPEAT_COLUMNS) {
    // past the first row, a second only when the second row's bar fills it; short of it, the second row's bar fills
    // the first ("Fill the row"), and only a person with nothing more played draws it short
    drawn[n] = first.length > n ? (all.length >= 2 * n ? 2 * n : n) : Math.min(n, all.length);
  }
  return { records: all.slice(0, Math.max(...ON_REPEAT_COLUMNS.map((n) => drawn[n]))), drawn };
}
