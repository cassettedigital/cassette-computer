/**
 * The top pick on the taste paper, shared by the Discover feed and every Discover station: the cover, and
 * beside it (under it on a phone) why it is here in the label type, the title in the head role linking to
 * the record, the artist and the year, a verified critic's line (the kit's Quote) when there is one and
 * nothing in its place when there isn't (never words of ours, 2026-11-10), at the inline size, or at the press room's
 * large size where the caller asks for it (`lineSize`), and the keys the page passes in
 * (the record's page, the Buy menu, a play key) on the shared one-line ActionRow, in its head form (a lead record). No
 * card around it.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { CoverArt } from "@/app/_taste/Cover";
import { Quote, quoteLength } from "@/app/_taste/Quote";
import { Sleeve } from "@/app/_taste/Sleeve";
import { albumHref } from "@/app/_taste/links";
import type { ReviewLine } from "@/lib/discovery/review-line-pick";
import p from "./toppick.module.css";
import { ActionRow, Bone, WithNames } from "@discovery/cassette-kit";

/** The cover as it draws (toppick.module.css): the frame's width on a phone, up to 440px, and at most 440px beside
 *  the words, so a 2x screen gets a rung as sharp as the box (it asked for 400 and drew at 440: soft). */
const TOP_PICK_COVER = "(max-width: 479px) calc(100vw - 40px), 440px";

type TopPickProps = {
  /** the title's id, for the section's label */
  id: string;
  slug: string;
  title: string;
  cover: string | null;
  /** why it is here ("Top of the rotation", the feed's reason) */
  kicker: string;
  /** the artist, and their page when the caller knows it (a label's newest record may be by an artist off its roster) */
  artist: { name: string; href?: string };
  /** what follows the artist: the year, the genre */
  meta?: string;
  /** a verified critic's line about the record, when we have one */
  line: ReviewLine | null;
  /** the line's size: "inline" (Discover's), or "feature", the press room's large line, so the words fill the frame
   *  beside the cover (a label's pitch page, the founder 12-15: "fill the entire frame with it") */
  lineSize?: "inline" | "feature";
  actions: ReactNode;
};

/**
 * A top pick, or with `waiting` (inside the kit's Waiting) its waiting form: the same section, cover column and words,
 * each slot a bone in its own type, and the keys its caller gives in its own ActionRow, as their bones: each caller's
 * keys in their waiting form (Discover's PickKeysWaiting, the station's SpotlightKeys), so the pick arrives where its
 * shape stood at every width (round skeletons, 2026-12-09).
 */
// bones: own slots (with `waiting`, the pick's cover and words each a bone in its slot)
export function TopPick(props: TopPickProps | { waiting: true; actions: ReactNode }) {
  const t = "waiting" in props ? null : props;
  return (
    <section className={p.pick} aria-labelledby={t?.id} aria-label={t ? undefined : "Today's record"}>
      {t ? (
        <Link className={p.cover} href={albumHref(t.slug)} tabIndex={-1} aria-hidden="true">
          <CoverArt>
            <Sleeve src={t.cover} title={t.title} sizes={TOP_PICK_COVER} loading="eager" />
          </CoverArt>
        </Link>
      ) : (
        <span className={p.cover}>
          <Bone shape="cover" />
        </span>
      )}
      <div className={p.text}>
        <p className={p.why}>{t ? <WithNames text={t.kicker} /> : <Bone shape="text" w="9em" />}</p>
        <h2 id={t?.id} className={p.title}>
          {t ? <Link href={albumHref(t.slug)}>{t.title}</Link> : <Bone shape="text" w="7em" />}
        </h2>
        <p className={p.by}>
          {t ? (
            <>
              {t.artist.href ? <Link href={t.artist.href}>{t.artist.name}</Link> : t.artist.name}
              {t.meta ? <span> · {t.meta}</span> : null}
            </>
          ) : (
            <Bone shape="text" w="11em" />
          )}
        </p>
        {t?.line ? (
          t.lineSize === "feature" ? (
            <Quote size="feature" quote={<>“{t.line.quote}”</>} length={quoteLength(t.line.quote)} by={{ outlet: t.line.publication, url: t.line.url, icon: null }} />
          ) : (
            <Quote size="inline" quote={t.line.quote} by={{ outlet: t.line.publication, url: t.line.url, icon: null }} />
          )
        ) : null}
        {/* a lead record's row: the head form, the website's head keys in every frame (ActionRow; C-play-sizes), so in the
            Mac and Windows windows Today's record keeps its page-scale keys as the album head does */}
        <div className={p.actions} data-anchor="keys"><ActionRow form="head">{props.actions}</ActionRow></div>
      </div>
    </section>
  );
}
