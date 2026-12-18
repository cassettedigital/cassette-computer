/**
 * AsWritten: a name among words set in capitals (a heading, a label, a line), drawn the way its artist writes it
 * (C-names-as-written: the founder, 2026-12-16, card 1267). "MORE BY Wir sind Helden", never "MORE BY WIR SIND
 * HELDEN": capitals change a German word's meaning and misspell names like dEUS and bdrmm. A part that draws a name on
 * its own (a record's head, the player's title, a row's name) sets no capitals at all; this is only for a name that
 * shares its line with our own capitals.
 *
 * It has no stylesheet of its own. Its one rule, [data-as-written] { text-transform: none }, is in the kit's
 * system.css (generate.mjs), which the root layout loads on every page, so a tile, a row or a station line that
 * marks a name brings no heading sheet onto its page (a sheet more would hold the first paint: pnpm speed).
 */

import type { ReactNode } from "react";
import { NAME_OPEN, namesIn } from "./names";

export function AsWritten({ children }: { children: ReactNode }) {
  return <span data-as-written="">{children}</span>;
}

/** A line of our words built as text ("bdrmm · 2019"), each name named() marked in it drawn as written. */
export function WithNames({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  if (!text.includes(NAME_OPEN)) return <>{text}</>;
  return (
    <>
      {namesIn(text).map((p, i) => (p.name ? <AsWritten key={i}>{p.text}</AsWritten> : p.text))}
    </>
  );
}
