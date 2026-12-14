"use client";

/**
 * The account panes' page (round Panes, 2026-12-06): the frame and the page the system planned since design wave 5
 * (Places becomes PaneFrame; Panel becomes Setting rows in PanePage). Every Account place on the website, and the Mac and
 * Windows window's Account, lays itself out in these and nothing else, so a change here is a change in every pane.
 *
 *   PaneFrame    the pane beside the rail: it scrolls on its own and holds its page one gutter from the rail and one
 *                from the top (the frame's edge: 32, 20 on a phone). The window around it stamps the compact density
 *                (tokens.json's frames). `fill` is the box a window already frames, which keeps its own room.
 *   PanePage     a place's page: its PageTitle, its tools at the column's end, a line under it only where the title
 *                can't say it, then its sections, in one column at one measure from the pane's left edge, never
 *                centred. `wide` is a place of records (shelves, a grid, a table), which runs to the frame's width from
 *                the same edge.
 *   PaneSection  a section: its SectionHead (an end beside it, at the column's end), then its rows.
 *   Settings     rows one above the other, held apart by the one row gap.
 *   Setting      one row: the setting's name, its value or state on the line under it, one key or switch at the
 *                column's end, and what it opens (its form) under it; a record, a face or a device leads its row with
 *                its picture (`art`). Never a line about it (W1): a name that says too little is renamed until it says
 *                enough.
 *
 * One rhythm, from the space list: a section apart from the next by 48 (32 on a phone), a heading 16 over its rows, a
 * row 24 from the next, the name 4 over its value.
 */

import type { ReactNode, Ref } from "react";
import { Bone, useWaiting } from "./Bone";
import { useKitLink } from "./KitProvider";
import { PageTitle } from "./PageTitle";
import { SectionHead } from "./SectionHead";
import s from "./pane.module.css";

export function PaneFrame({ children, fill, ref }: { children: ReactNode; fill?: boolean; ref?: Ref<HTMLElement> }) {
  return (
    <main ref={ref} className={s.frame} data-fill={fill || undefined}>
      {children}
    </main>
  );
}

export function PanePage({
  title,
  tools,
  line,
  wide,
  children,
}: {
  /** the place's name; none only while a place is on its way (its skeleton) or where its first part is its head (Search's field) */
  title?: string;
  /** keys or a switch for the whole page, at the column's end on the title's line */
  tools?: ReactNode;
  /** one sentence under the title, only where the title can't say what the place is for */
  line?: ReactNode;
  /** a place of records: the frame's width from the same left edge */
  wide?: boolean;
  children?: ReactNode;
}) {
  // its waiting form (Bone.tsx): a place on its way with no title yet holds its title's line as a bone
  const waiting = useWaiting() && title === undefined;
  return (
    <div className={s.page} data-pane="" data-wide={wide || undefined}>
      {(title || tools || line || waiting) && (
        <header className={s.head}>
          <div className={s.titleRow}>
            {title ? (
              <PageTitle>{title}</PageTitle>
            ) : waiting ? (
              <PageTitle>
                <Bone shape="text" w="5.5em" />
              </PageTitle>
            ) : (
              <span />
            )}
            {tools && <div className={s.tools}>{tools}</div>}
          </div>
          {line && <p className={s.line}>{line}</p>}
        </header>
      )}
      {children}
    </div>
  );
}

export function PaneSection({
  title,
  answer,
  end,
  line,
  label,
  find,
  children,
}: {
  /** the section's name, in the heading's capitals; none for the page's first section when the title says it */
  title?: string;
  answer?: ReactNode;
  /** a key for the whole section, at the column's end on the heading's line */
  end?: ReactNode;
  /** one sentence under the heading, only where it can't say what the section is for */
  line?: ReactNode;
  /** its name for a screen reader when it has no heading */
  label?: string;
  /** its mark for a search that opens the page on it (the Account window's: app settings/_parts/find.ts) */
  find?: string;
  children?: ReactNode;
}) {
  return (
    <section className={s.section} aria-label={title ? undefined : label} data-find={find}>
      {(title || end) && (
        <div className={s.sectionHead}>
          {title ? <SectionHead shout={title} answer={answer} /> : <span />}
          {end && <div className={s.tools}>{end}</div>}
        </div>
      )}
      {line && <p className={s.line}>{line}</p>}
      {children}
    </section>
  );
}

// a waiting setting's name and value widths, in their own letters (the words' column is as wide as its words), so the
// rows read as settings and not a ruled pad
const NAMES = [4, 5.5, 4.5, 3.5, 5, 4];
const VALUES = [9, 12, 7, 14, 10, 11];

export function Settings({ label, waiting, children }: { label?: string; /** Its waiting form (inside Bone.tsx's Waiting): this many of its own rows, a name and its value as bones. */ waiting?: number; children?: ReactNode }) {
  return (
    <ul className={s.settings} aria-label={label}>
      {waiting
        ? Array.from({ length: waiting }, (_, i) => (
            <li key={i} className={s.setting}>
              <div className={s.words}>
                <span className={s.name}>
                  <Bone shape="text" w={`${NAMES[i % NAMES.length]}em`} />
                </span>
                <span className={s.value}>
                  <Bone shape="text" w={`${VALUES[i % VALUES.length]}em`} />
                </span>
              </div>
            </li>
          ))
        : null}
      {children}
    </ul>
  );
}

export function Setting({
  art,
  href,
  name,
  value,
  end,
  children,
  find,
  as: El = "li",
}: {
  /** its picture, leading the row: a record's cover, a face, a device's glyph */
  art?: ReactNode;
  /** where its name goes (a record's page, a download), in the name's own type */
  href?: string;
  name: ReactNode;
  /** what it is now, on the line under its name */
  value?: ReactNode;
  /** its one key or switch, at the column's end */
  end?: ReactNode;
  /** what it opens under it: its form */
  children?: ReactNode;
  /** its mark for a search that opens the page on it (the Account window's: app settings/_parts/find.ts) */
  find?: string;
  /** a setting outside Settings is a div */
  as?: "li" | "div";
}) {
  const Link = useKitLink();
  return (
    <El className={s.setting} data-art={art ? "" : undefined} data-find={find}>
      {art && <span className={s.art}>{art}</span>}
      <div className={s.words}>
        {href ? (
          <Link href={href} className={`${s.name} ${s.nameLink}`}>
            {name}
          </Link>
        ) : (
          <span className={s.name}>{name}</span>
        )}
        {value != null && <span className={s.value}>{value}</span>}
      </div>
      {end && <div className={s.end}>{end}</div>}
      {children && <div className={s.more}>{children}</div>}
    </El>
  );
}
