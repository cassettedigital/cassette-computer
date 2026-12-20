/**
 * A writer's words and their credit (P6, P7), the same family wherever a review line shows.
 *
 *   Quote, in three sizes:
 *     "feature" the homepage press room's one line set large, the room's big mark behind it (so no
 *       marks in the text), short lines a size up and long ones a size down, sized to the viewport; a label
 *       page's lead record (TopPick) sets its line this size too, its words passed curled, with no mark behind;
 *     "inline" the artist page's records panel, curly quotes in the text, sized the same way to the
 *       page's container;
 *     "card" (QuoteCard) the album page's press card: the mark at the top in the record's colour (big on
 *       the lead), an optional headline in display caps, the words. `emphasis` lead / card / more is the
 *       press section's own order of prominence; `length` s / m / l sets short words big and long ones
 *       smaller, so a grid of cards has a rhythm; `stroke` lays the highlighter (the record's colour)
 *       behind the headline, for the strongest verdict only; `voice` marks a speaker's own words.
 *   Byline, the one byline under every one of them (and alone in the album's row of grades): the
 *     outlet's mark, the outlet's name in the label type (a link with its up-and-out arrow when there is
 *     a link). Every click on a byline opens the piece itself (the founder, 2026-12-19: "every click we
 *     currently have designed should go to the actual article"), never the outlet's page on Cassette. On the outlet's own page,
 *     `home`, it has no mark and no name: Read it, the meta and the grade. Then the meta (the year, or "Looking back · year") in the meta type at ink-3, and the grade
 *     chip. A speaker's own words name them first, to the outlet, as the album page does ("Sam Rosenthal, to Phoenix New
 *     Times · 2004"), so they never read as its writer.
 *   OutletMark (./OutletMark.tsx, a file of its own so the reading kit can draw it without the counted review
 *     link): the outlet's favicon or its first letter. GradeChip: the grade the outlet printed, in one size, as plain mono type in full ink: no
 *     box and no line around it (the founder, 2026-10-21), wherever it shows (the album's critics strip,
 *     its press cards and row of grades, the artist page's records panel).
 */

import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from "react";
import { OutletMark, type MarkSize } from "./OutletMark";
import { ReviewLink } from "./ReviewLink";
import q from "./quote.module.css";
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

const MARK: Record<"feature" | "inline" | "card", MarkSize> = { feature: 20, inline: 24, card: 32 };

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

/** A line's length for Quote's `length`: up to 90 characters short, up to 160 middling, past that long. */
export const quoteLength = (quote: string): "s" | "m" | "l" => (quote.length <= 90 ? "s" : quote.length <= 160 ? "m" : "l");

/** A quote set in a figure: the homepage's feature line or the artist page's inline one. */
export function Quote({
  size,
  quote,
  length = "m",
  by,
  className,
  ...rest
}: {
  size: "feature" | "inline";
  quote: ReactNode;
  /** Short lines a size up, long ones a size down. */
  length?: "s" | "m" | "l";
  by: By;
  className?: string;
} & Omit<ComponentPropsWithoutRef<"figure">, "children" | "className">) {
  const cls = size === "feature" ? q.feature : q.inline;
  return (
    <figure className={className ? `${cls} ${className}` : cls} {...rest}>
      <blockquote data-length={length}>{size === "inline" ? <>“{quote}”</> : quote}</blockquote>
      <figcaption>
        <Byline by={by} mark={MARK[size]} />
      </figcaption>
    </figure>
  );
}

/** A card headline's key line, set in emphasis: the italic condensed capitals (C-emphasis). */
export function Accent({ children }: { children: ReactNode }) {
  return <em className={q.accent}>{children}</em>;
}

/** The press card. Its words are passed already curled; the card adds only its mark. */
export function QuoteCard({
  emphasis,
  voice,
  length = "m",
  stroke,
  solo,
  headline,
  quote,
  by,
  style,
}: {
  emphasis: "lead" | "card" | "more";
  voice?: boolean;
  /** Short words set big, long ones smaller. */
  length?: "s" | "m" | "l";
  /** The highlighter behind the headline: the strongest verdict only. */
  stroke?: boolean;
  solo?: boolean;
  headline?: ReactNode;
  quote: ReactNode;
  by: By;
  style?: CSSProperties;
}) {
  return (
    <article
      className={q.card}
      data-emphasis={emphasis}
      data-length={length}
      data-voice={voice || undefined}
      data-head={headline ? "" : undefined}
      data-solo={solo || undefined}
      style={style}
    >
      <span className={q.cardMark} aria-hidden="true">
        {"“"}
      </span>
      {headline && <h3 className={q.cardHead}>{stroke ? <span className={q.stroke}>{headline}</span> : headline}</h3>}
      <blockquote className={q.cardQuote}>
        <p>{quote}</p>
      </blockquote>
      <footer className={q.cardBy}>
        <Byline by={by} mark={MARK.card} />
      </footer>
    </article>
  );
}
