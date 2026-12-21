/**
 * A word too long for its line breaks with a hyphen, where its lines come out even, never leaving a letter alone (the
 * founder, 2026-12-19: "let's hyphenate and break it with enough letters at the end that it doesn't feel like a random
 * dangling letter"; at a phone's width "Supercalifragilisticexpialidocious" broke as "...expialidociou" / "s").
 *
 * A word of more than LONG_WORD letters is set in its own box ([data-long-word], the kit's system.css: an inline-block
 * whose lines are balanced, `text-wrap: balance`), holding a soft hyphen (U+00AD) after each letter from the KEEP-th
 * to the KEEP-th from its end. A soft hyphen draws nothing while the word fits its line, and a hyphen where a line
 * breaks at it; of all those places, balance takes the ones that even the word's lines: its middle on a phone
 * ("Supercalifragilis-" / "ticexpialidocious"), thirds on a narrower line. A browser without balance still breaks only
 * where KEEP letters stay either side. The box holds the word alone, so every other word of the title wraps as it did.
 *
 * Not CSS's alone: `hyphens: auto` breaks where each browser's own dictionary says (Chrome for Testing has none), in
 * every word of every title, and `text-wrap: balance` on the whole title would even out every title's lines. Every text
 * without a long word comes back as it was, the same string.
 */

import { createElement, Fragment, type ReactNode } from "react";

/** A word of more letters than this is set in its own box and may break inside it. */
export const LONG_WORD = 16;

/** The fewest letters a break leaves on either side of it. */
export const KEEP = 4;

/** The soft hyphen: drawn as a hyphen only where a line breaks at it. */
export const SOFT_HYPHEN = "­";

/** A name's marks (names.ts's isolates), combining accents and a soft hyphen: in the text, but no letter of their own. */
const NO_LETTER = /[̀-ͯ⁨⁩­]/;
const ACCENT = /[̀-ͯ]/;

/** A long word with a soft hyphen after each letter from the KEEP-th to the KEEP-th from its end (an accent kept with
    its letter); as it was where it holds a soft hyphen of its own. */
export function softened(word: string): string {
  if (word.includes(SOFT_HYPHEN)) return word;
  const chars = Array.from(word);
  const letters = chars.filter((c) => !NO_LETTER.test(c)).length;
  let seen = 0;
  let out = "";
  chars.forEach((c, i) => {
    out += c;
    if (NO_LETTER.test(c)) return;
    seen++;
    if (seen >= KEEP && seen <= letters - KEEP && !ACCENT.test(chars[i + 1] ?? "")) out += SOFT_HYPHEN;
  });
  return out;
}

/** The text, each word longer than LONG_WORD letters softened and set in its own box; as it was where it has none. */
export function breakLong(text: string): ReactNode {
  if (!new RegExp(`\\S{${LONG_WORD + 1},}`, "u").test(text)) return text;
  const parts = text.split(/(\s+)/).map((part, i) =>
    Array.from(part).filter((c) => !NO_LETTER.test(c)).length > LONG_WORD ? createElement("span", { key: i, "data-long-word": "" }, softened(part)) : part,
  );
  return createElement(Fragment, null, ...parts);
}
