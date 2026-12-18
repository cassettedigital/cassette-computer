/**
 * A name inside a line of our words (C-names-as-written, the founder, 2026-12-16, card 1267). Lines like "bdrmm · 2019"
 * or "dublab · Los Angeles · Live" are built as text and drawn in capitals, our words' look; the name in one keeps its
 * artist's spelling. Where the line is built, named() marks the name with Unicode's first-strong isolate and its pop
 * (U+2068, U+2069): invisible, and what they are for, a name of its own direction set inside other words, so a
 * right-to-left name can't turn the line around either. The part that draws the line (the kit's WithNames) sets each
 * marked name as written. A line nobody marked draws as it always did.
 */

export const NAME_OPEN = "⁨";
export const NAME_CLOSE = "⁩";

/** A name to put in a line of our words, marked. An empty string for no name: a line's .filter(Boolean) drops it, and
    a template never reads "null". */
export function named(name: string | null | undefined): string {
  return name ? `${NAME_OPEN}${name}${NAME_CLOSE}` : "";
}

/** A line split into its own words and its marked names: [{ text, name }], in order. */
export function namesIn(line: string): { text: string; name: boolean }[] {
  return line
    .split(/(⁨[^⁩]*⁩)/)
    .filter(Boolean)
    .map((text) => ({ text, name: text.startsWith(NAME_OPEN) }));
}

/** A line with its names' marks taken off: for code that reads or compares a line rather than drawing it. */
export function unmarked(line: string): string {
  return line.replace(/[\u2068\u2069]/g, "");
}
