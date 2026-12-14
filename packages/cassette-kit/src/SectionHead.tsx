"use client";

/**
 * SectionHead: the one section heading, on the website, in the account panes and in the Mac and Windows windows
 * (design wave 5; it folds in the website's own SectionHead and the kit's Heading, the iPhone's CassetteHeading).
 * The founder's model is the window's heading: the words in condensed capitals and, only when it says something, an
 * answer in the italic serif ("ON REPEAT", not "ON REPEAT lately": C-accent). The frame's density sets the size, the
 * same for every heading on a page (one size; the website's poster-sized and in-between heads are gone); a page's
 * name (PageTitle) is always bigger (D23). Never a full stop (D37), never a coloured capital (C-accent): the record's
 * colour, when there is one, is the italic's.
 *
 *   lead     italic before the capitals: a record's own name ("In Rainbows NEXT TO RADIOHEAD'S OTHER ALBUMS") or
 *            Discover's reviewed leads (R-discover-leads)
 *   answer   italic after the capitals
 *   href     the whole heading goes somewhere: a chevron right after its words, ↗ when it leaves the site (`out`,
 *            R-station-outlinks); never a see-all at the far edge
 *   after    a small control right after the words, on their baseline (the records' Newest first, R-records-menu);
 *            `inline` when the control is the sentence's last word (a Discover shelf's word)
 *   trail    a control after the words, seated on their first line (only the shelf's own play key, D1); passing it
 *            at all keeps the row
 */

import type { ReactNode } from "react";
import { Bone, useWaiting } from "./Bone";
import { Glyph, ICON } from "./Glyph";
import { useKitLink } from "./KitProvider";
import s from "./heads.module.css";

export function SectionHead({
  children,
  shout,
  lead,
  answer,
  href,
  out = false,
  after,
  inline = false,
  trail,
  id,
  as: Tag = "h2",
}: {
  /** The heading's words, set in capitals. */
  children?: ReactNode;
  /** The same, as a string (the windows' callers). */
  shout?: string;
  lead?: ReactNode;
  answer?: ReactNode;
  href?: string;
  out?: boolean;
  after?: ReactNode;
  inline?: boolean;
  trail?: ReactNode;
  id?: string;
  as?: "h2" | "h3";
}) {
  const Link = useKitLink();
  // its waiting form (Bone.tsx): a head with nothing to say yet is a line of its own capitals, in its own place
  const waiting = useWaiting() && children === undefined && shout === undefined;
  const words = waiting ? (
    <span className={s.shout}>
      <Bone shape="text" w="7em" />
    </span>
  ) : (
    <>
      {lead ? (
        <>
          <span className={s.voice}>{lead}</span>{" "}
        </>
      ) : null}
      <span className={s.shout}>{children ?? shout}</span>
      {answer ? (
        <>
          {" "}
          <span className={s.voice}>{answer}</span>
        </>
      ) : null}
    </>
  );
  const head = (
    <Tag id={id} className={s.head}>
      {href ? (
        <Link href={href} className={s.link} {...(out ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {words}
          <span className={s.chev} aria-hidden="true">
            <Glyph name={out ? "out" : "chevronRight"} size={ICON.small} />
          </span>
        </Link>
      ) : (
        words
      )}
    </Tag>
  );
  const row =
    after !== undefined ? (
      <div className={s.withAfter} data-inline={inline || undefined}>
        {head}
        {after}
      </div>
    ) : (
      head
    );
  if (trail === undefined) return row;
  return (
    <div className={s.withTrail}>
      {row}
      {trail === null || trail === false ? null : <span className={s.trail}>{trail}</span>}
    </div>
  );
}
