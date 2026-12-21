"use client";

/**
 * The account panes' page (round Panes, 2026-12-06): the frame and the page the system planned since design wave 5
 * (Places becomes PaneFrame; Panel becomes Setting rows in PanePage). Every Account place on the website, and the Mac and
 * Windows window's Account, lays itself out in these and nothing else, so a change here is a change in every pane.
 *
 *   PaneWindow   the window: the rail on the left, the pane beside it: Account's, Admin's and Studio's (round panes
 *                frame, 2026-12-17: one window drawn once; Studio's frame, 2026-12-18). Its paper is one colour family:
 *                the rail and every raised part a step off the website's paper, the inks the paper's own ink (the
 *                founder, 2026-11-08, "the greys disagreed"). `data-focus` gives the page the whole window (Studio's
 *                writing screen); a window may lend the rail's column to something else (Studio's open piece). The rail is 220 to 248 wide (tokens.json layout.rail,
 *                railMax); at 760 and under (the layout's first break) it becomes a strip along the top, its places
 *                swiped sideways. It stamps the compact density; `scope` is the website's paper around it and the
 *                kit's follow scope (tokens.kit, tokens.follow), which the window passes in: a kit file importing the
 *                tokens' sheet regroups every page's sheets (the speed check, 2026-12-17). A third column
 *                (Account's side panel) is the window's own.
 *   PaneRail     the rail: the mark and the window's word going home, a row of keys under it (Account's search and
 *                face), the places, and a foot. The places scroll on their own, the current one brought into view,
 *                and an edge fades where there is more to scroll to, down the rail or across the strip.
 *   FaceKey      the account's face at the rail, opening its menu.
 *   PaneFrame    the pane beside the rail: it scrolls on its own and holds its page one gutter from the rail and one
 *                from the top (the frame's edge: 32, 20 on a phone). The window around it stamps the compact density
 *                (tokens.json's frames). `fill` is the box a window already frames, which keeps its own room.
 *                `pending` steps the page back while the next one is on its way (a click answers at once, BUG-995).
 *   PanePage     a place's page: a way back over it (`before`), its PageTitle (`name` when the title is a record's or
 *                an artist's name, printed as written), its tools at the column's end, a line under it only where the
 *                title can't say it, the switch between its pages (`switcher`, the kit's PageSwitch), then its sections, in one column at one measure from the pane's left edge, never
 *                centred. `wide` is a place of records (shelves, a grid, a table), which runs to the frame's width from
 *                the same edge.
 *   PaneSection  a section: its SectionHead (an end beside it, at the column's end), then its rows.
 *   Settings     rows one above the other, held apart by the one row gap. Rows put in order by hand (Edit Home's
 *                sheet) are SettingsMove's (SettingsMove.tsx, a file and sheet of its own so the drag rides only onto
 *                the pages that reorder): it hands its rows their grips through RowMoverContext.
 *   Setting      one row: the setting's name, its value or state on the line under it, one key or switch at the
 *                column's end, and what it opens (its form) under it; a record, a face or a device leads its row with
 *                its picture (`art`). Never a line about it (W1): a name that says too little is renamed until it says
 *                enough.
 *
 * One rhythm, from the space list: a section apart from the next by 48 (32 on a phone), a heading 16 over its rows, a
 * row 24 from the next, the name 4 over its value.
 */

import { createContext, isValidElement, useContext, useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode, type Ref, type RefObject } from "react";
import { Bone, useWaiting } from "./Bone";
import { useKitLink } from "./KitProvider";
import { PageTitle } from "./PageTitle";
import { SectionHead } from "./SectionHead";
import s from "./pane.module.css";
import { Wordmark } from "./Wordmark";

/** The width the rail gives way at (tokens.json layout.breaks' first; the stylesheet holds the same number). */
const STRIP_AT = 760;

export function PaneWindow({
  scope: paper,
  rail,
  children,
  ref,
  style,
  ...data
}: {
  /** the website's paper around the window (taste's root and follows) and the kit's scope (tokens.kit, tokens.follow), never a layout */
  scope?: string;
  rail: ReactNode;
  /** the PaneFrame, and a third column of the window's own after it */
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  style?: CSSProperties;
} & { [data: `data-${string}`]: string | boolean | undefined }) {
  return (
    <div ref={ref} className={[paper, s.window].filter(Boolean).join(" ")} data-follows="" data-density="compact" style={style} {...data}>
      {rail}
      {children}
    </div>
  );
}

export function PaneRail({
  home = "/",
  homeTitle = "Back to Cassette",
  mark,
  word,
  keys,
  label,
  children,
  foot,
}: {
  /** where the mark goes, and what it says it does */
  home?: string;
  homeTitle?: string;
  /** the logo, drawn at the mark's size */
  mark: ReactNode;
  /** the window's word beside it (Cassette, Admin); the strip shows the mark alone */
  word: string;
  /** a row under the mark: Account's search key and face */
  keys?: ReactNode;
  /** the places' name for a screen reader */
  label: string;
  /** the places: Places, each a group */
  children: ReactNode;
  /** the rail's foot: a face, an update key, a computer's row (which a window may leave off its strip) */
  foot?: ReactNode;
}) {
  const Link = useKitLink();
  const nav = useRef<HTMLElement>(null);
  const shown = useRef<Element | null>(null);
  // where there's more to scroll to, down the rail or across the strip, its edge fades
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const strip = window.matchMedia(`(max-width: ${STRIP_AT}px)`);
    const edges = () => {
      const at = strip.matches ? el.scrollLeft : el.scrollTop;
      const room = strip.matches ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      el.toggleAttribute("data-more-start", at > 1);
      el.toggleAttribute("data-more-end", room - at > 1);
    };
    const watch = new ResizeObserver(edges);
    watch.observe(el);
    el.addEventListener("scroll", edges, { passive: true });
    strip.addEventListener("change", edges);
    edges();
    return () => {
      watch.disconnect();
      el.removeEventListener("scroll", edges);
      strip.removeEventListener("change", edges);
    };
  });
  // the place you're on is in view: on arriving, and when it changes (only the places scroll, never the page)
  useEffect(() => {
    const el = nav.current;
    const here = el?.querySelector('[aria-current="page"]') ?? null;
    if (!el || !here || here === shown.current) return;
    shown.current = here;
    const box = el.getBoundingClientRect();
    const it = here.getBoundingClientRect();
    const pad = 32;
    if (window.matchMedia(`(max-width: ${STRIP_AT}px)`).matches) {
      if (it.left < box.left + pad || it.right > box.right - pad) el.scrollLeft += it.left - box.left - (box.width - it.width) / 2;
    } else if (it.top < box.top + pad || it.bottom > box.bottom - pad) el.scrollTop += it.top - box.top - (box.height - it.height) / 2;
  });
  return (
    <aside className={s.rail}>
      <div className={s.railHead}>
        <Link href={home} className={s.brand} title={homeTitle}>
          <span className={s.brandMark}>{mark}</span>
          <span className={s.brandWord}>
            <Wordmark>{word}</Wordmark>
          </span>
        </Link>
      </div>
      {keys && <div className={s.railKeys}>{keys}</div>}
      <nav ref={nav} className={s.railNav} aria-label={label}>
        {children}
      </nav>
      {foot && <div className={s.railFoot}>{foot}</div>}
    </aside>
  );
}

export function FaceKey({ name, onClick, children }: { /** whose account it is */ name: string; onClick: (e: MouseEvent<HTMLButtonElement>) => void; /** the face: the account's avatar at 30 */ children: ReactNode }) {
  return (
    <button type="button" className={s.faceKey} aria-label={`Account menu for ${name}`} title={name} onClick={onClick}>
      {children}
    </button>
  );
}

export function PaneFrame({ children, fill, pending, ref }: { children: ReactNode; fill?: boolean; /** the next page is on its way */ pending?: boolean; ref?: Ref<HTMLElement> }) {
  return (
    <main ref={ref} className={s.frame} data-fill={fill || undefined} data-pending={pending || undefined} aria-busy={pending || undefined}>
      {children}
    </main>
  );
}

export function PanePage({
  title,
  name,
  before,
  tools,
  line,
  switcher,
  wide,
  children,
}: {
  /** the place's name; none only while a place is on its way (its skeleton) or where its first part is its head (Search's field) */
  title?: string;
  /** the title is a name (an artist's, a record's): printed as written, never in the title's capitals */
  name?: boolean;
  /** over the title: a way back to where the page came from (the kit's word key) */
  before?: ReactNode;
  /** under the title and its line: the switch between this place's pages (PageSwitch) */
  switcher?: ReactNode;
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
      {(title || tools || line || waiting || before || switcher) && (
        <header className={s.head}>
          {before && <div className={s.before}>{before}</div>}
          <div className={s.titleRow}>
            {title ? (
              <PageTitle name={name}>{title}</PageTitle>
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
          {switcher}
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

/** What a Settings list put in order by hand (SettingsMove.tsx) gives each of its rows: the grip at its end (or the grip's
 *  empty seat), and its marks (its class and data-*). */
export type RowMover = {
  grip: (row: string | undefined, fixed: boolean | undefined, word: string) => ReactNode;
  marks: (row: string | undefined, fixed: boolean | undefined) => { className?: string } & { [mark: `data-${string}`]: string | undefined };
};
export const RowMoverContext = createContext<RowMover | null>(null);

export function Settings({
  label,
  waiting,
  mover,
  children,
}: {
  label?: string;
  /** Its waiting form (inside Bone.tsx's Waiting): this many of its own rows, a name and its value as bones. */
  waiting?: number;
  /** SettingsMove's: the list's box, its class, and what it draws after the rows (the line, the ghost) */
  mover?: { box: RefObject<HTMLUListElement | null>; className: string; end: ReactNode };
  children?: ReactNode;
}) {
  return (
    <ul ref={mover?.box} className={mover ? `${s.settings} ${mover.className}` : s.settings} aria-label={label}>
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
      {mover?.end}
    </ul>
  );
}

/** A row's name, for the list put in order by hand to find and say (SettingsMove.tsx). */
export const SETTING_NAME = s.name;

export function Setting({
  art,
  href,
  name,
  value,
  end,
  children,
  find,
  as: El = "li",
  row,
  fixed,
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
  /** its id in a list put in order by hand (SettingsMove): it wears a grip */
  row?: string;
  /** in such a list, a row that holds its place: the grip's seat stays empty */
  fixed?: boolean;
}) {
  const Link = useKitLink();
  // in a list put in order by hand (SettingsMove), the row wears its grip, or the grip's empty seat
  const mover = useContext(RowMoverContext);
  const grip = mover?.grip(row, fixed, typeof name === "string" ? name : "this row") ?? null;
  const { className: moved, ...marks } = mover?.marks(row, fixed) ?? {};
  // a word key standing alone at the end lines its letters up with the switches (C-end-word-key; the founder,
  // 2026-12-19: "B, word keys"); a key in a row of keys, or a round glyph key, keeps its place
  const hangs = isValidElement<{ look?: string; round?: boolean }>(end) && end.props.look === "word" && !end.props.round;
  return (
    <El className={moved ? `${s.setting} ${moved}` : s.setting} data-art={art ? "" : undefined} data-find={find} {...marks}>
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
      {end && (
        <div className={s.end} data-hang={hangs ? "" : undefined}>
          {end}
        </div>
      )}
      {grip}
      {children && <div className={s.more}>{children}</div>}
    </El>
  );
}
