"use client";

/**
 * 2. The records: every release in one list, studio albums newest first by default, with the view
 * options (a small sliders key right after the head, the shared menu) to sort it the other way or show
 * their EPs and singles, live records or everything (each kind offered only when they have one; the
 * choice is remembered). A row is the title and the year; when the view mixes kinds (Everything, and EPs
 * & singles holding both) every row also says what it is, Album included, in one aligned column. The open record is marked with
 * the printer's pointing hand and shows its cover and its name (each a way into its page; the founder, 2026-12-17:
 * "instead of 'open the album' have the album name as a clickable link"), its year and size, then its keys on one row,
 * always at the same height, then one writer's line from that album's own reviews when one reads cleanly here (the
 * shared inline quote). Wide: beside the list, every record's view in one grid cell so nothing jumps. Phone: under its
 * row, without the name and the year its row already shows. Each row carries its record's colour (the same one its
 * album page shows) for the hand and the quote's chip. The record's keys are the album page's own, in its order:
 * Preview album, Buy (the album page's own Buy menu, the founder, 2026-11-06: "buy albums right from the artist page")
 * and Save (2026-12-17: "how nice it would be to have a save button on the album view, here"); its reviews are a line
 * under the quote.
 *
 * A long discography opens on its best-known records (the founder, 2026-11-06: a list like David Bowie's is
 * too long to focus on). Past LONG_AT rows in the default view, only the TOP most popular studio albums show,
 * in the list's own order, with the next few fading away under them and one "All N albums" to open the rest.
 * Opening it fills in the whole sequence where it belongs, each record growing open between the ones already
 * there, top to bottom, and only then do the view options come in beside the head: they are for the whole
 * list. A remembered view (Everything, oldest first) still opens on the best-known, in that view's order,
 * and is what the whole list opens in (the founder had Everything remembered and never saw the opening).
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { useSession } from "next-auth/react";
import { BuyMenu, BuyWaiting } from "@/app/(taste)/album/[slug]/BuyMenu";
import { SaveRecord } from "@/app/(taste)/album/[slug]/SaveRecord";
import type { Surface } from "@/lib/app-surface";
import Link from "next/link";
import { afterTap, afterView } from "./records-open";
import { MIN_TOP, PLACE_TOP, TOP_MOST, TOP_WATCH, placeTop } from "./records-top";
import { accentVars } from "@/app/_taste/colour";
import { CoverArt } from "@/app/_taste/Cover";
import { PlayKey } from "@discovery/cassette-kit/play-key";
import { PointingHand } from "@/app/_taste/PointingHand";
import { InlineLink } from "@/app/_taste/Button";
import { Quote } from "@/app/_taste/Quote";
import { SectionHead } from "@discovery/cassette-kit";
import { Sleeve } from "@/app/_taste/Sleeve";
import { PANEL_COVER } from "@/app/_taste/frame-sizes";
import k from "@/app/_taste/taste.module.css";
import { albumHref } from "@/app/_taste/links";
import { usePlayer } from "@/app/_taste/player";
import { DEFAULT_VIEW, arrange, landShow, selectionLine, showOptions, showsKinds } from "../_lib/rules";
import type { ArtistPayload, RecordItem, RecordLine, RecordShow, RecordSort } from "../_lib/types";
import { ViewMenu } from "./ViewMenu";
import s from "./artist.module.css";
import { ActionRow, Bone, Glyph, SaveKey } from "@discovery/cassette-kit";

const VIEW_KEY = "proto-taste.records-view";
type View = { sort: RecordSort; show: RecordShow };

/** A list longer than this, in the default view, opens on its best-known records. */
const LONG_AT = 12;
/** How many of the most popular studio albums it opens on: as many as stand beside the record's panel, so
 *  the two sides balance, and never fewer than MIN_TOP (the founder, 2026-11-06); a phone, with no panel
 *  beside the list, opens on MIN_TOP (records-top.ts placeTop works it out, before the first frame and after).
 *  TOP_FEWEST: the fewest best-known in a view that make it worth doing. */
const TOP_FEWEST = 4;
/** How many of the rest show under them, fading away. */
const TAIL = 2;

/** One writer's line, credited: the shared inline quote, beside the list or under a row. */
function Line({ l }: { l: RecordLine }) {
  return <Quote size="inline" className={s.line} quote={l.quote} length={l.size} by={{ outlet: l.outlet, url: l.url, icon: l.icon, glyph: l.glyph }} />;
}

/**
 * Preview album: the shared play button on one line (the founder, 2026-10-21: the song's name beside
 * "Read all reviews" was more than the row could hold). It plays the record from its start song and
 * round, as Hear it does on the album page, and says Playing or Paused while a song of it is docked.
 * Beside a long store name it gives way, to "Preview" and then to the play glyph alone (Acts' row).
 */
function Preview({ r }: { r: RecordItem }) {
  const { track, status, playList, toggle } = usePlayer();
  if (!r.hear) return null;
  const { queue, start } = r.hear;
  const mine = !!track && queue.some((x) => x.trackId === track.trackId);
  return (
    <PlayKey
      job="action"
      state={mine ? status : "idle"}
      verb="Preview album"
      short="Preview"
      label={!mine || status === "loading" ? `Preview ${r.title}, from ${queue[start].title}` : status === "paused" ? `Resume ${r.title}` : `Pause ${r.title}`}
      onPress={() => (mine ? toggle() : playList(queue, start, { wrap: true }))}
    />
  );
}

/** Buy: the album page's own menu, each record its own list. Signed in or out says whether the artist's own
 *  store checks out here or asks to sign in first. */
function Buy({ r, surface }: { r: RecordItem; surface: Surface }) {
  const { status } = useSession();
  if (!r.buy) return null;
  return <BuyMenu slug={r.slug} options={r.buy.options} pick={r.buy.pick} apple={r.buy.apple} signedIn={status === "authenticated"} surface={surface} />;
}

/** Save: the album page's own Save key for the record. The page is built once for everyone, so who is signed in comes
 *  from the browser, as Buy's does; signed out, a press asks them to sign in and brings them back to this page. */
function Save({ r }: { r: RecordItem }) {
  const { status } = useSession();
  return <SaveRecord albumId={r.id} title={r.title} signedIn={status === "authenticated"} initial={false} />;
}

const nothing = () => {};

/** The record's keys, the album page's own in its order: Preview album, Buy and Save, always side by side on one row
 *  (the founder, 2026-11-17: wrapped onto two rows of different widths they "look crazy broken"), the shared ActionRow:
 *  Buy's own name runs long ("Buy on Barnes & Noble"), so when the row can't hold them all its keys give way in the
 *  row's own order. Given no record (inside the kit's Waiting), each key in its waiting form. */
function Acts({ r, surface = "web" }: { r?: RecordItem; surface?: Surface }) {
  return (
    <div className={s.viewActs}><ActionRow fill>
      {r ? <Preview r={r} /> : <PlayKey job="action" state="idle" verb="Preview album" short="Preview" />}
      {r ? <Buy r={r} surface={surface} /> : <BuyWaiting />}
      {r ? <Save r={r} /> : <SaveKey saved={false} onPress={nothing} name="" />}
    </ActionRow></div>
  );
}

/** The record's name, as its artist writes it, the way into its page: whole, wrapping for every line it needs, the
 *  kit's quiet InlineLink, its line showing when pointed at. Given no record (inside the kit's Waiting), a bone in the
 *  name's own type. */
function Name({ r }: { r?: RecordItem }) {
  return (
    <p className={s.viewName}>
      {r ? (
        <InlineLink href={albumHref(r.slug)} quiet>
          {r.title}
        </InlineLink>
      ) : (
        <Bone shape="text" w="55%" />
      )}
    </p>
  );
}

/** The record's facts under its name: its year, its songs and its length ("1997 · 12 songs · 53 min"), whichever are
 *  known; its room held when none is, so the keys under it stand where every record's do. */
function Facts({ r }: { r?: RecordItem }) {
  const facts = r ? [r.year, r.meta].filter(Boolean).join(" · ") : "";
  return (
    <p className={s.viewMeta}>
      {r ? facts : <Bone shape="text" w="40%" />}
      <FactRead r={r} after={!!facts} />
    </p>
  );
}

/** The way into its reviews, the last of its facts ("2002 · 13 songs · 3 reviews"; the founder, 2026-12-17: "we still
 *  have 'read it' all over as a weird little sub-link - why??"), so nothing hangs under its keys but the writer's own
 *  line; the kit's link in a sentence (InlineLink). With none, nothing (its name and its cover are the way into its page). */
function FactRead({ r, after }: { r?: RecordItem; after: boolean }) {
  if (!r?.read) return null;
  return (
    <>
      {after && " · "}
      <InlineLink href={r.read.href}>{r.read.short}</InlineLink>
    </>
  );
}

/** The record's cover, a link into its page; with no cover, the kit's dark box with the title typeset. Its box is
 *  320px in the panel beside the list and 104px under an open row (artist.module.css .viewCover, .inlineCover), so
 *  the panel asks for the same size as the header's lead cover (both PANEL_COVER, _taste/frame-sizes) and the two share
 *  one download; and it loads lazily,
 *  so the copy a screen hides (the panel on a phone, the open row on a wide screen) is never fetched (BUG-998). */
function Cover({ r, big, className, mounted }: { r: RecordItem; big: boolean; className: string; mounted: boolean }) {
  return (
    <Link href={albumHref(r.slug)} className={className} aria-label={`Open ${r.title}`}>
      <CoverArt>
        <Sleeve
          src={mounted ? (big ? (r.cover ?? r.coverSmall) : (r.coverSmall ?? r.cover)) : null}
          title={r.title}
          sizes={big ? PANEL_COVER : "104px"}
        />
      </CoverArt>
    </Link>
  );
}

/** A record beside the list (wide). Its cover mounts once it has been pointed at or opened, and stays. Every record's
 *  view shares the panel's rows (artist.module.css .panel), so its name's row is as tall as the longest name the panel
 *  holds and a shorter one sits on its facts: the keys stand in one place for every record, and a long name climbs.
 *  Given no record (inside the kit's Waiting), its waiting form: the cover, its name, its line and its row of keys, each
 *  in its own slot. */
// bones: own slots (with no record, its cover, its name and its line each a bone in its slot, its keys waiting in their row)
function RecordView({ r, on, mounted = false, colour, surface = "web" }: { r?: RecordItem; on: boolean; mounted?: boolean; colour?: string; surface?: Surface }) {
  return (
    <article
      id={r ? `rec-${r.slug}` : undefined}
      className={s.view}
      data-on={on || undefined}
      aria-hidden={!on || undefined}
      inert={!on || undefined}
      style={colour ? accentVars(colour) : undefined}
    >
      {r ? (
        <Cover r={r} big className={s.viewCover} mounted={mounted} />
      ) : (
        <span className={s.viewCover}>
          <Bone shape="cover" />
        </span>
      )}
      <Name r={r} />
      <Facts r={r} />
      <Acts r={r} surface={surface} />
      <div className={s.viewMore}>{r?.line && <Line l={r.line} />}</div>
    </article>
  );
}

/** The open record under its row (phone): the cover (the way into its page) with its size beside it, its keys, then the
 *  line. No name and no year here: the open row right above already says both (the founder, 2026-12-17: "if the
 *  responsive format reshapes the page into something where that second title is redundant, then we should always
 *  drop redundancy"). The keys stand under the cover's fixed box, so they keep one place for every record. */
function InlineRecord({ r, surface }: { r: RecordItem; surface: Surface }) {
  return (
    <>
      <div className={s.inlineTop}>
        <Cover r={r} big={false} className={s.inlineCover} mounted />
        {(r.meta || r.read) && (
          <p className={s.viewMeta}>
            {r.meta}
            <FactRead r={r} after={!!r.meta} />
          </p>
        )}
      </div>
      <Acts r={r} surface={surface} />
      {r.line && <Line l={r.line} />}
    </>
  );
}

export function Records({
  p,
  colours,
  onWant,
  surface = "web",
}: {
  p: ArtistPayload;
  colours: Record<string, string>;
  onWant: (slug: string) => void;
  surface?: Surface;
}) {
  const { records } = p;
  const shows = useMemo(() => showOptions(records), [records]);
  const [view, setView] = useState<View>(() => ({ sort: DEFAULT_VIEW.sort, show: landShow(DEFAULT_VIEW.show, shows) }));
  const rows = useMemo(() => arrange(records, view), [records, view]);
  const firstOf = (list: RecordItem[]) => (list.some((r) => r.slug === p.leadSlug) ? p.leadSlug : (list[0]?.slug ?? null));
  const [open, setOpen] = useState<string | null>(() => firstOf(rows));
  const [seen, setSeen] = useState<Set<string>>(() => new Set(open ? [open] : []));
  // the record open by itself (the lead), until a person picks one. In the account window's side panel the artist
  // leads (round Account search, 2026-12-07: Buy belongs to a record someone opened), so on its narrow page that record
  // is drawn shut: the CSS from the first paint (data-auto). The hand and a screen reader follow what the CSS draws
  // (quiet, read from the CSS's own answer, again whenever the panel is dragged wider or narrower), and a tap or a
  // change of view goes by what was drawn at that moment (records-open.ts)
  const [auto, setAuto] = useState(true);
  const [quiet, setQuiet] = useState(false);
  // the whole list, once asked for; the records filling in as it opens, each with its place in the cascade
  const [full, setFull] = useState(false);
  const [entering, setEntering] = useState<Map<string, number> | null>(null);
  const [topN, setTopN] = useState(MIN_TOP);
  const top = useMemo(() => new Set(p.albums.slice(0, topN)), [p.albums, topN]);
  // whatever view is remembered, a long list opens on its best-known records in that view's order; the view
  // itself (Everything, oldest first) is what the whole list opens in
  const topRows = rows.filter((r) => top.has(r.slug));
  const brief = !full && rows.length > LONG_AT && topRows.length >= TOP_FEWEST;
  // The server's page can't know how long the opening is (that is read off the page as drawn, placeTop), so while it is
  // read it is built ready for any length: every best-known record that could open, the ones past MIN_TOP hidden, and
  // every record that could fade under them, marked with when; its own script (PLACE_TOP) shows the ones that fit
  // before the first frame. Once the page's code has placed it (`placed`), it draws just those. A list drawn later
  // (another page opened in the site) is placed in its layout effect, before it is painted.
  const read = useSyncExternalStore(never, () => false, () => true);
  const [placed, setPlaced] = useState(false);
  const ready = read && brief && !placed;
  const rank = useMemo(() => new Map(p.albums.map((slug, i) => [slug, i] as const)), [p.albums]);
  const tailAt = useMemo(() => {
    if (!ready) return null;
    const at = new Map<string, number[]>();
    for (let n = MIN_TOP; n <= TOP_MOST; n++) {
      const t = new Set(p.albums.slice(0, n));
      for (const r of rows.filter((x) => !t.has(x.slug)).slice(0, TAIL)) at.set(r.slug, [...(at.get(r.slug) ?? []), n]);
    }
    return at;
  }, [ready, rows, p.albums]);
  const listed = !brief ? rows : ready ? rows.filter((r) => (rank.get(r.slug) ?? TOP_MOST) < TOP_MOST) : topRows;
  const tail = !brief ? [] : tailAt ? rows.filter((r) => tailAt.has(r.slug)) : rows.filter((r) => !top.has(r.slug)).slice(0, TAIL);

  /** Open the whole list: the records not shown yet grow in where they belong, top to bottom. */
  const showAll = () => {
    const shownNow = new Set(listed.map((r) => r.slug));
    const order = new Map<string, number>();
    rows.forEach((r) => {
      if (!shownNow.has(r.slug)) order.set(r.slug, order.size);
    });
    setEntering(order);
    setFull(true);
  };
  // the first record that came in takes the focus (the button that asked is gone); the cascade's marks
  // come off once it has played, so a later re-render never plays it again
  // While it grows, the window keeps still: the browser's scroll anchoring would otherwise hold whatever is
  // below the list in place and carry the page down as the list grows above it.
  useEffect(() => {
    if (!entering) return;
    const root = document.documentElement;
    root.style.overflowAnchor = "none";
    const first = [...entering.entries()].find(([, i]) => i === 0)?.[0];
    if (first) document.getElementById(`row-${first}`)?.querySelector("button")?.focus({ preventScroll: true });
    const t = window.setTimeout(() => setEntering(null), 1600);
    return () => {
      window.clearTimeout(t);
      root.style.overflowAnchor = "";
    };
  }, [entering]);

  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The opening's length (records-top.ts placeTop): as tall as the panel beside it, never so tall that the head and
  // "All N" can't share the window under the masthead, never under MIN_TOP. Worked out before the page is painted (its
  // own script on the server's page; this, before a list drawn later is painted), and again as either changes size.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const list = listRef.current as (HTMLDivElement & { [TOP_WATCH]?: ResizeObserver }) | null;
    if (!panel || !list) return;
    // the first-frame script's watcher hands over to this one
    list[TOP_WATCH]?.disconnect();
    delete list[TOP_WATCH];
    const measure = () => setTopN(placeTop(list, false));
    measure();
    setPlaced(true);
    const ro = new ResizeObserver(measure);
    ro.observe(panel);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  const anchor = useRef<{ slug: string; top: number } | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const isWide = () => (listRef.current?.closest("main")?.clientWidth ?? window.innerWidth) >= 760;
  // the CSS's own answer (artist.module.css --auto-shut): this is the side panel's narrow page, where the lead is
  // drawn shut while it is open by itself
  const autoShut = () => !!listRef.current && getComputedStyle(listRef.current).getPropertyValue("--auto-shut").trim() === "1";
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const read = () => setQuiet(autoShut());
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const touch = (slug: string) => {
    onWant(slug);
    setSeen((x) => (x.has(slug) ? x : new Set(x).add(slug)));
  };

  /** A new view; when the open record is not in it, the lead or the first row opens instead (a phone
   *  the person is tapping on closes it rather than opening something they did not pick). */
  const apply = (next: View, byHand: boolean) => {
    // the lead drawn shut is shut for real once a person changes the view, never popping open with its Buy
    const drawnShut = byHand && auto && !!openRef.current && autoShut();
    if (byHand) setAuto(false);
    setView(next);
    const list = arrange(records, next);
    const to = afterView({ open: openRef.current, slugs: list.map((r) => r.slug), byHand, wide: isWide(), drawnShut, first: firstOf(list) });
    if (to === openRef.current) return;
    setOpen(to);
    if (to) touch(to);
  };

  // the remembered view, applied once mounted, before a list drawn in the site is painted (storage may be blocked or
  // empty: the default stands). The server's page is drawn in the default view: it turns to the remembered one as the
  // page's code takes over
  useLayoutEffect(() => {
    let saved: Partial<View> | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null") as Partial<View> | null;
    } catch {
      saved = null;
    }
    if (!saved || typeof saved !== "object") return;
    const next: View = { sort: saved.sort === "oldest" ? "oldest" : "newest", show: landShow(saved.show, shows) };
    if (next.sort !== DEFAULT_VIEW.sort || next.show !== landShow(DEFAULT_VIEW.show, shows)) apply(next, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (next: View) => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(next));
    } catch {
      // storage blocked: the choice lasts this visit
    }
    apply(next, true);
  };

  const pick = (slug: string, btn: HTMLElement) => {
    // the lead drawn shut: the tap opens it, as it was seen shut (one tap, not two)
    const drawnShut = auto && slug === openRef.current && autoShut();
    setAuto(false);
    touch(slug);
    const wide = isWide();
    // a phone: tapping the open row closes it; the tapped row stays under the finger
    if (!wide) anchor.current = { slug, top: btn.getBoundingClientRect().top };
    setOpen((o) => afterTap({ open: o, slug, wide, drawnShut }));
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a) return;
    const btn = document.getElementById(`row-${a.slug}`)?.querySelector("button");
    if (!btn) return;
    const d = btn.getBoundingClientRect().top - a.top;
    // instant: the site scrolls smoothly by default, which would carry the row away and back
    if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: "instant" });
  }, [open]);

  // wide: the panel always shows one record, the open one or else the first row
  const shown = open ?? rows[0]?.slug ?? null;
  // the record on show beside the list wears its colour
  useEffect(() => {
    if (shown) onWant(shown);
  }, [shown, onWant]);
  if (records.length === 0) return null;

  return (
    <RecordsView
      p={p}
      colours={colours}
      surface={surface}
      live={{ view, shows, change, rows, listed, tail, brief, open, auto, quiet, entering, seen, shown, pick, touch, showAll, listRef, panelRef, ready: ready && tailAt ? { rank, tailAt } : null }}
    />
  );
}

/** What the records section reads and keeps (Records: the view, what's open, the opening's length), handed to the view. */
type RecordsLive = {
  view: View;
  shows: RecordShow[];
  change: (next: View) => void;
  rows: RecordItem[];
  listed: RecordItem[];
  tail: RecordItem[];
  brief: boolean;
  open: string | null;
  auto: boolean;
  quiet: boolean;
  entering: Map<string, number> | null;
  seen: Set<string>;
  shown: string | null;
  pick: (slug: string, btn: HTMLElement) => void;
  touch: (slug: string) => void;
  showAll: () => void;
  listRef: RefObject<HTMLDivElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  /** The server's page, built ready for any opening (Records): each best-known record's place, and the lengths at
   *  which each record fades under them; null once placed, or for a list that opens whole. */
  ready: { rank: Map<string, number>; tailAt: Map<string, number[]> } | null;
};

const never = () => () => {};

// a waiting record's title widths, so the list reads as a list of records and not a ruled pad
const WAITING_TITLES = [48, 36, 54, 40, 30, 46, 38, 50];

/** A record's row as it reads: its title, what it is (when the view mixes kinds) and its year. Given no record (inside
 *  the kit's Waiting), its title and year each a bone in the row's own type. */
// bones: own slots (with no record, its title and year each a bone in its slot)
function RecordRowFace({ r, i = 0, kinds = false }: { r?: RecordItem; i?: number; kinds?: boolean }) {
  return (
    <>
      <span className={s.rowTitle}>{r ? r.title : <Bone shape="text" w={`${WAITING_TITLES[i % WAITING_TITLES.length]}%`} />}</span>
      {kinds && r && <span className={s.rowKind}>{r.kind}</span>}
      <span className={s.rowYear}>{r ? (r.year ?? "") : <Bone shape="text" w="2.4em" />}</span>
    </>
  );
}

/**
 * The records as they are drawn (round skeletons 2, 2026-12-09). Records keeps the view, what's open and the opening's
 * length and hands them here; nothing here reads the player or keeps state, so a state plan draws it. Given an artist,
 * their records. Given none (inside the kit's Waiting, the artist page's loading.tsx), its waiting form: the same
 * section, head, list and panel, `rows` rows each the row's own words as bones, the panel a record waiting, so the
 * records arrive where they stood.
 */
export function RecordsView(
  props: { p: ArtistPayload; colours: Record<string, string>; surface?: Surface; live: RecordsLive } | { p?: undefined; rows?: number; surface?: Surface },
) {
  const surface = props.surface ?? "web";
  const live = "live" in props ? props.live : null;
  const p = props.p;
  const colours = "colours" in props ? props.colours : {};
  const records = p?.records ?? [];
  const rows = live?.rows ?? [];
  // what each row is, in one aligned column, when the view mixes kinds; sized to the longest word
  // what the list is called: a view of albums only says albums, a view that holds EPs and singles says releases
  const listWord = live && (live.view.show === "ep" || live.view.show === "all") ? "releases" : "albums";
  const kinds = live ? showsKinds(rows) : false;
  const kindChars = kinds ? Math.max(...rows.map((r) => r.kind.length)) : 0;
  const listed: Array<RecordItem | null> = live ? live.listed : Array.from({ length: "rows" in props ? (props.rows ?? 8) : 8 }, () => null);

  return (
    <section className={`${k.ed} ${s.records}`} aria-labelledby="records-title" data-anchor="records">
      <div className={k.wrap}>
        <SectionHead
          id="records-title"
          after={
            !live ? (
              // waiting, the view options' key in its default words (an artist with few enough records to show whole,
              // most of them), so the head is as tall as it will be
              <span className={s.viewIn}>
                <ViewMenu view={DEFAULT_VIEW} shows={[]} onChange={() => {}} />
              </span>
            ) : (
              !live.brief &&
              (records.length > 1 || live.shows.length > 0) && (
                <span className={s.viewIn} data-in={live.entering ? "" : undefined}>
                  <ViewMenu view={live.view} shows={live.shows} onChange={live.change} />
                </span>
              )
            )
          }
        >
          The {listWord}
        </SectionHead>

        <div className={s.recBody}>
          <div
            ref={live?.listRef}
            className={s.list}
            data-place={live?.ready ? "" : undefined}
            data-placed={live && !live.ready ? "" : undefined}
            suppressHydrationWarning
            data-long={rows.length > 10 || undefined}
            data-kinds={kinds || undefined}
            style={kinds ? ({ "--kn": kindChars } as CSSProperties) : undefined}
          >
            <ol className={s.rows}>
              {listed.map((r, i) => {
                // waiting, no row is open: which record leads (and opens under its row on a phone) isn't known yet, so
                // the rows above it hold and the ones under it make room as it lands
                if (!r || !live)
                  return (
                    <li key={`waiting-${i}`} className={s.row}>
                      <span className={s.rowBtn}>
                        <PointingHand on={false} />
                        <RecordRowFace i={i} />
                      </span>
                    </li>
                  );
                const isOpen = r.slug === live.open;
                const shut = isOpen && live.auto && live.quiet;
                const colour = colours[r.slug];
                const enter = live.entering?.get(r.slug);
                // ready for any opening: a best-known record past the shortest drawn hidden until its script shows it
                const rank = live.ready?.rank.get(r.slug);
                return (
                  <li
                    key={r.slug}
                    id={`row-${r.slug}`}
                    data-rank={rank}
                    hidden={rank !== undefined ? rank >= MIN_TOP : undefined}
                    suppressHydrationWarning
                    className={s.row}
                    data-open={isOpen || undefined}
                    data-auto={(isOpen && live.auto) || undefined}
                    data-in={enter !== undefined || undefined}
                    style={{ ...(colour ? accentVars(colour) : {}), ...(enter !== undefined ? { "--in": enter } : {}) } as CSSProperties}
                  >
                    <button
                      type="button"
                      className={s.rowBtn}
                      aria-expanded={isOpen && !shut}
                      aria-controls={`rec-${r.slug} rec-${r.slug}-inline`}
                      onClick={(e) => live.pick(r.slug, e.currentTarget)}
                      onPointerEnter={() => live.touch(r.slug)}
                      onFocus={() => live.touch(r.slug)}
                    >
                      <PointingHand on={isOpen && !shut} />
                      <RecordRowFace r={r} kinds={kinds} />
                    </button>
                    <div id={`rec-${r.slug}-inline`} className={s.inline} hidden={!isOpen || shut}>
                      {isOpen && <InlineRecord r={r} surface={surface} />}
                    </div>
                  </li>
                );
              })}
            </ol>
            {live?.brief && (
              <>
                {/* the rest, fading away under the best-known: a glimpse, not a way in */}
                <ol className={`${s.rows} ${s.tail}`} aria-hidden="true">
                  {live.tail.map((r) => {
                    const at = live.ready?.tailAt.get(r.slug);
                    return (
                    <li key={r.slug} className={s.row} data-tail-at={at?.join(" ")} hidden={at ? !at.includes(MIN_TOP) : undefined} suppressHydrationWarning>
                      <span className={s.rowBtn}>
                        <RecordRowFace r={r} kinds={kinds} />
                      </span>
                    </li>
                    );
                  })}
                </ol>
                <button type="button" className={s.more} onClick={live.showAll}>
                  All {rows.length} {listWord}
                  <Glyph name="chevron" size={12} />
                </button>
              </>
            )}
            {p?.recordsOf != null && selectionLine(records.length, p.recordsOf) && (
              <p className={s.selection}>{selectionLine(records.length, p.recordsOf)}</p>
            )}
          </div>

          <div ref={live?.panelRef} className={s.panel}>
            {live ? (
              records.map((r) => (
                <RecordView key={r.slug} r={r} on={r.slug === live.shown} mounted={live.seen.has(r.slug) || r.slug === live.shown} colour={colours[r.slug]} surface={surface} />
              ))
            ) : (
              <RecordView on />
            )}
          </div>
        </div>
        {/* the opening placed before the first frame, once the list and its panel have been read (records-top.ts) */}
        {live?.ready && <script dangerouslySetInnerHTML={{ __html: PLACE_TOP }} />}
      </div>
    </section>
  );
}
