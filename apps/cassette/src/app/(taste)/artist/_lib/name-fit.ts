/**
 * The artist's name, measured where the page is built, so it is fitted to its column from the first frame (board card
 * 1451: the name used to draw at an estimate, then jump to its fitted size once the page's code had measured it). The
 * server knows the name's width in the display face (display-widths.ts, the face's own widths and kerning); the column's
 * width is the browser's, so the stylesheet does fitName's sums against it (_taste/profile-head.module.css .name[data-fit]): as big as
 * the column allows up to --cap, and on two lines, split where the server says, when one line would fall under --floor.
 * A name with a character the face hasn't got (a stand-in face draws it, and no one here knows how wide) gets no fit
 * here, and the page's code measures it as before (useFitName).
 */

import { ADVANCE, KERN } from "./display-widths";
import { fitName } from "./rules";

/** The name's letter-spacing, -0.012em, at the 100px everything here is measured at (_taste/profile-head.module.css .name, .measure). */
const TRACK = -1.2;

export type NameFit = {
  /** The name's width at 100px in the display face, whole, as the page's measure span lays it out. */
  one: number;
  /** Its two lines, split where the wider is narrowest (fitName's split), and the wider one's width at 100px; absent for
   *  a name of one word, which never splits. */
  two?: { lines: [string, string]; width: number };
};

/** The name as the page draws it: spaces collapse (the heading doesn't wrap, so runs of space draw as one), none at the ends. */
export const nameText = (name: string) => name.trim().replace(/\s+/g, " ");

/** A text's width at 100px in the display face, in its own spelling as the name is drawn (C-names-as-written); null when
 *  the face hasn't a character of it. */
export function displayWidth(text: string): number | null {
  const chars = Array.from(text);
  let w = 0;
  for (let i = 0; i < chars.length; i++) {
    const a = ADVANCE[chars[i]];
    if (a === undefined) return null;
    w += a + TRACK;
    if (i > 0) w += KERN[chars[i - 1] + chars[i]] ?? 0;
  }
  return w;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** What the stylesheet needs to fit the name, or null when the page's code must measure it. */
export function nameFitOf(raw: string): NameFit | null {
  const name = nameText(raw);
  const one = displayWidth(name);
  if (one === null || one <= 0) return null;
  const words = name.split(" ");
  if (words.length < 2) return { one: round(one) };
  // fitName's own split, on these widths: a floor no line reaches makes it split, wherever the column is
  const width = (t: string) => displayWidth(t) ?? 0;
  const { lines } = fitName({ name, fitW: 1, cap: Infinity, floor: Infinity, width });
  const [a, b] = lines;
  return { one: round(one), two: { lines: [a, b], width: round(Math.max(width(a), width(b))) } };
}
