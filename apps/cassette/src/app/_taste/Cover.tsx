/**
 * A cover wherever one sits as an object on the page (P8): the one shadow, the one hover (it lifts 3px
 * when its link is pointed at), 2px corners; the one caption under it (the title in the serif, then
 * "ARTIST · YEAR" or the year in the meta type at ink-3); and the one marker for the record you are on,
 * a short bar in its colour under the cover, never on it. A page puts its own art inside (the kit's
 * AlbumCover, a Sleeve, a plain image) and sizes the box.
 */

import type { ReactNode } from "react";
import c from "./cover.module.css";
import { WithNames } from "@discovery/cassette-kit";

/** The cover's box: the art goes inside. Its hover answers to the nearest link or button around it. */
export function CoverArt({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={className ? `${c.art} ${className}` : c.art}>{children}</span>;
}

/** The record you are on, marked under its cover in its colour. Takes no room when it is not. */
export function CoverMark({ on }: { on: boolean }) {
  return <span className={c.mark} data-on={on || undefined} aria-hidden="true" />;
}

/** The one caption under a cover: in a grid by default; `shelf` for a sideways shelf, where the name takes one line. */
/** `beside`: the caption sits beside its cover, not under it (an outlet page's record): no room above the name, whose
 *  letters start at the cover's top edge. */
/**
 * A caption's meta line with each " · " held to the words on both sides, so a line never starts or ends with the dot
 * and what follows it (the year, a label) stays with the last word before it: "Belle and" / "Sebastian · 1996", never
 * "Belle and Sebastian" / "· 1996" (the founder's no hanging words, 2026-12-16; the navigator, 2026-12-19).
 */
export const holdDots = (meta: string): string => meta.replace(/ · /g, "\u00a0·\u00a0");

export function CoverCaption({ title, meta, shelf, beside }: { title: ReactNode; meta?: ReactNode; shelf?: boolean; beside?: boolean }) {
  return (
    <>
      <span className={c.title} data-shelf={shelf || undefined} data-beside={beside || undefined}>{title}</span>
      {meta ? <span className={c.meta}>{typeof meta === "string" ? <WithNames text={holdDots(meta)} /> : meta}</span> : null}
    </>
  );
}

/** The class a page gives any other cover box it draws itself (the header's stack, the records panel). */
export const coverClass = c.art;
