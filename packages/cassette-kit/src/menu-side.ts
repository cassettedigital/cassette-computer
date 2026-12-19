/**
 * Which side of its key a panel hung off the page (Menu.tsx: a split key's, a cover key's) sits on, under or over, as
 * the page scrolls under it (the founder, 2026-12-18: "If I scroll the page up or down while 'buy' is in the center, it
 * is VERY quick to pick a different side, which just feels chaotic ... make it a bit less eager").
 *
 * As it opens it takes the side the old rule gave it: under its key, unless it only fits over it (or, with a list to
 * shorten, under has hardly any room at all). From then on it keeps that side while it stays open. Shortening its list
 * beats moving: it changes side only once the side it is on can't hold it even with its list at its floor (`least`,
 * the panel with its list at two rows), so its last row would be out of reach, and only to a side that holds it (with
 * no side that does, one with at least two rows' more room, so it never trades sides for a few pixels).
 * So an ordinary scroll, or the chips changing what it holds, never moves it; and once moved it has no reason to come
 * straight back, since the side it left had less room.
 *
 * No stylesheet here on purpose: a module that pulls none moves no page's CSS (memory css-split-chunk-order-hazards).
 */

/** under its key short of room, a panel still opens there, shorter, while it has this much; less, it takes the roomier side */
export const ROOM_MIN = 200;
/** a list shortened to fit the window keeps at least this much, two rows; past that the page itself has to scroll */
export const LIST_MIN = 96;

export type SideRoom = {
  /** the side it is on: true over its key, false under it, null as it opens */
  was: boolean | null;
  /** its height now (as it opens: whole) */
  h: number;
  /** its height with its list at the floor (LIST_MIN), or `h` when it has no list to shorten */
  least: number;
  /** the window's room under and over the key, its margins taken off */
  below: number;
  above: number;
  /** it holds a list that can give up height (Buy's stores) */
  list: boolean;
};

/** Whether the panel sits over its key (true) or under it (false). */
export function panelUp({ was, h, least, below, above, list }: SideRoom): boolean {
  if (was === null) return h > below && (h <= above || (list && below < ROOM_MIN && above > below));
  const room = was ? above : below;
  const other = was ? below : above;
  if (least <= room) return was;
  // short there: to a side that holds it, or, with no side that does, one with at least two rows' more room
  return least <= other || other - room >= LIST_MIN ? !was : was;
}
