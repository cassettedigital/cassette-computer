"use client";

/**
 * SectionHead: the one section heading, on the website, in the account panes and in the Mac and Windows windows
 * (design wave 5; it folds in the website's own SectionHead and the kit's Heading, the iPhone's CassetteHeading).
 * The founder's model is the window's heading: the words in the condensed face, in sentence case since 2026-12-17
 * (C-heads-sentence-case; the examples below that show capitals are from before then), and, only when it says
 * something, an answer in the italic serif ("On repeat", not "On repeat lately": C-accent). The frame's density sets the size, the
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
 *            `inline` when the control is the sentence's last word (a Discover shelf's word): the head's name, it
 *            fills the capitals' last line as a plain answer does (C-head-fills-its-line)
 *   trail    a control after the words, seated on their first line (only the shelf's own play key, D1); passing it
 *            at all keeps the row, and null keeps the key's room empty (a shelf whose key isn't there yet), so the
 *            words break where they will once it is
 *   name     the shout is a name (an artist, a record, a station, a computer): it keeps its own spelling
 *            (C-names-as-written). A name among the shout's words goes in an AsWritten, or marked with named() in its
 *            text, so the words stay one run the glue holds ("Albums like ${named(name)}")
 *
 * Every head fills its lines, never evened out, and leaves no word alone on a line where it can: the last three words
 * of whatever ends it, its capitals or its name, are held together where they fit the narrowest line and take no more
 * than two fifths of it (C-head-sixty-forty), else the last two; capitals a name follows, and a lead, hold two, as before; and a one-word answer
 * is held to the capitals' last words where that leaves fewer alone ("BLACK EMPEROR record"; glue.ts,
 * C-head-fills-its-line, C-head-lines-natural). Capitals given in pieces of text ("If you
 * like {name} for their") are held as one. A menu's word after the capitals is its caller's to hold: pass it
 * as glueName(word) (Menu takes no import of the glue: a new edge from Menu regroups other sheets on 13 pages)
 */

import type { ReactNode } from "react";
import { Bone, useWaiting } from "./Bone";
import { Glyph, ICON } from "./Glyph";
import { glueCaps, glueEnd, glueName, splitAt } from "./glue";
import { useKitLink } from "./KitProvider";
import s from "./heads.module.css";
import { AsWritten, WithNames } from "./AsWritten";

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
  name = false,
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
  /** The shout is a name, drawn as its artist writes it. */
  name?: boolean;
  as?: "h2" | "h3";
}) {
  const Link = useKitLink();
  // its waiting form (Bone.tsx): a head with nothing to say yet is a line of its own capitals, in its own place
  const waiting = useWaiting() && children === undefined && shout === undefined;
  // every head's capitals with their last words held together, and its name's, where they fit (glue.ts)
  const given = children ?? shout;
  // capitals given in pieces of text ("If you like {name} for their") are one run of words
  const capitals = Array.isArray(given) && given.every((x) => typeof x === "string" || typeof x === "number") ? given.join("") : given;
  const voiced = (x: ReactNode, most?: number) => (typeof x === "string" ? glueName(x, most) : x);
  // the capitals end the heading unless a name follows them, its answer or its menu's word: then two held, else three
  const most = answer || inline ? 2 : undefined;
  // a short answer held to the capitals' last words where that leaves fewer words alone on a line (glue.ts)
  const end = typeof capitals === "string" && typeof answer === "string" ? glueEnd(capitals, answer) : null;
  const held = end ? end.capitals : typeof capitals === "string" ? glueCaps(capitals, most) : capitals;
  // the capitals as text: a name as the shout, or one marked among its words, keeps its spelling
  const said = (text: string) => (name ? <AsWritten>{text}</AsWritten> : <WithNames text={text} />);
  const words = waiting ? (
    <span className={s.shout}>
      <Bone shape="text" w="7em" />
    </span>
  ) : (
    <>
      {lead ? (
        <>
          {/* one box round the lead's words, so it takes their first line's baseline (heads.module.css) */}
          <span className={s.voice} data-lead="">
            <span>{voiced(lead, 2)}</span>
          </span>{" "}
        </>
      ) : null}
      <span className={s.shout}>
        {/* a name as the shout, or one marked among its words, keeps its spelling, and is held as the capitals are */}
        {end && end.letGo >= 0 ? (
          // where the answer joins, the capitals' last two let go of each other, so the line the two make is short of
          // half the heading; a phone keeps them held, its answer on a line of its own (C-head-sixty-forty)
          <>
            {said(splitAt(end.capitals, end.letGo)[0])}
            <span className={s.apart}>{"\u00a0"}</span>
            <span className={s.joined}> </span>
            {said(splitAt(end.capitals, end.letGo)[1])}
          </>
        ) : typeof held === "string" ? (
          said(held)
        ) : name ? (
          <AsWritten>{held}</AsWritten>
        ) : (
          held
        )}
      </span>
      {answer ? (
        <>
          {end?.held ? (
            "\u00a0"
          ) : end?.join ? (
            // joined from JOIN_FROM up, apart on a phone (heads.module.css; the founder's "Join it where it fits")
            <>
              <span className={s.joined}>{"\u00a0"}</span>
              <span className={s.apart}> </span>
            </>
          ) : (
            " "
          )}
          <span className={s.voice} data-held={end?.held || undefined} data-join={end?.join || undefined}>
            {end ? end.answer : voiced(answer)}
          </span>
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
        {/* inline, the word sits a word space after the capitals, in their lines (C-head-fills-its-line) */}
        {inline ? " " : null}
        {after}
      </div>
    ) : (
      head
    );
  if (trail === undefined) return row;
  return (
    <div className={s.withTrail}>
      {row}
      {trail === false ? null : <span className={s.trail}>{trail}</span>}
    </div>
  );
}
