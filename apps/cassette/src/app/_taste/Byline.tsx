/**
 * The one byline (P6, P7), in a file of its own so a page that credits one line (a profile's lead, its source's
 * mark and the way out) carries the byline's rules and not every quote's: Byline, its grade (GradeChip) and the
 * credit's type. Quote.tsx sets the words above it and offers these to its callers. What each shows: Quote.tsx.
 */

import { OutletMark, type MarkSize } from "./OutletMark";
import { ReviewLink } from "./ReviewLink";
import q from "./byline.module.css";
import { AsWritten, Glyph } from "@discovery/cassette-kit";

/** The grade the outlet printed, plain, beside the outlet. */
export function GradeChip({ glyph, title }: { glyph: string; title: string }) {
  return (
    <span className={q.chip} title={title}>
      {glyph}
    </span>
  );
}

/** Who said it: what the one byline shows. */
export type By = {
  outlet: string;
  url: string | null;
  icon: string | null;
  /** The year, or "Looking back · 2012". */
  meta?: string | null;
  /** The grade as printed, and what its chip says when pointed at. */
  glyph?: string | null;
  gradeTitle?: string;
  /** A speaker's own words: they lead, the outlet is where it ran. */
  speaker?: string | null;
  /** The fan archive a link reprints the piece on. */
  carrier?: string | null;
  /** The piece's own writer, as printed (the card's source.author): before the year in the small line, as written.
   *  Left out when a speaker leads, so the interviewer never reads as the one quoted. */
  writer?: string | null;
  /** On the outlet's own page (/press/<slug>): its mark and name are the page's, so the byline is the meta, the link out
   *  to the piece and the grade, never the outlet's name again under every quote (the founder, 2026-12-19). */
  home?: boolean;
  /** The quote's source isn't a review (the artist page's opening quote, from Wikipedia or the artist), so a click
   *  on its link isn't counted as one (lib/reviews/click.ts). */
  source?: boolean;
};


/** The one byline: under every quote, and alone in the album's row of grades. Its link out to the piece is the link
 *  that counts its clicks (./ReviewLink.tsx, lib/reviews/click.ts), so every click out to read a review is counted,
 *  wherever a byline is drawn; a quote whose source isn't a review says so (`source`) and is a plain link. */
export function Byline({ by, mark }: { by: By; mark: MarkSize }) {
  const title = by.carrier ? `${by.outlet}, reprinted at ${by.carrier}` : undefined;
  const out = <Glyph name="out" size={12} />;
  // a review's link out counts its clicks; a quote's other source (by.source) counts none
  const counted = by.source ? null : by.outlet;
  // the small line: the writer, as written, then the meta. The dot keeps to the writer's last word; a year alone keeps
  // to it too ("Christopher Thelen · 2026"), and a longer meta may take the next line whole, its own words held
  // ("Stephen M. Deusner ·" over "Looking back · 2011"), never a word of it alone
  const writer = by.speaker ? null : by.writer?.trim() || null;
  const meta = writer && by.meta ? by.meta.replace(/ /g, "\u00a0") : by.meta;
  const small =
    writer || by.meta ? (
      <>
        {writer ? <AsWritten>{writer}</AsWritten> : null}
        {writer && by.meta ? (by.meta.includes(" ") ? "\u00a0· " : "\u00a0·\u00a0") : null}
        {meta}
      </>
    ) : null;
  if (by.home) {
    return (
      <span className={q.by}>
        <span className={q.byText}>
          {by.url ? (
            <span className={q.byName}>
              <ReviewLink outlet={counted} href={by.url} title={title} label={`Read it at ${by.carrier ?? by.outlet}`}>
                Read it{out}
              </ReviewLink>
            </span>
          ) : null}
          {/* a speaker's own words name them to the outlet, the album page's words, so they never read as the
              writer ("Sam Rosenthal, to Phoenix New Times · 2004": the founder, 2026-12-19) */}
          {by.speaker ? (
            <span className={q.byMeta}>
              {/* the whole phrase in its own case, "to" lowercase among the meta's capitals, as the album page's name
                  line reads it (the founder, 2026-12-19: "Lowercase "to"") */}
              <AsWritten>
                {by.speaker}, to {by.outlet}
              </AsWritten>
              {by.meta ? (by.meta.includes(" ") ? "\u00a0· " : "\u00a0·\u00a0") : null}
              {by.meta}
            </span>
          ) : small ? (
            <span className={q.byMeta}>{small}</span>
          ) : null}
        </span>
        {by.glyph && <GradeChip glyph={by.glyph} title={by.gradeTitle ?? `${by.outlet} gave it ${by.glyph}`} />}
      </span>
    );
  }
  // the name and its arrow are one link, out to the piece itself (the founder, 2026-12-19)
  const outlet = by.url ? (
    <ReviewLink outlet={counted} href={by.url} title={title}>
      <AsWritten>{by.outlet}</AsWritten>
      {out}
    </ReviewLink>
  ) : (
    <AsWritten>{by.outlet}</AsWritten>
  );
  return (
    <span className={q.by}>
      <OutletMark icon={by.icon} name={by.outlet} size={mark} />
      <span className={q.byText}>
        <span className={q.byName}>
          {by.speaker ? (
            <>
              <AsWritten>{by.speaker}</AsWritten>, to {outlet}
            </>
          ) : (
            outlet
          )}
        </span>
        {small && <span className={q.byMeta}>{small}</span>}
      </span>
      {by.glyph && <GradeChip glyph={by.glyph} title={by.gradeTitle ?? `${by.outlet} gave it ${by.glyph}`} />}
    </span>
  );
}
