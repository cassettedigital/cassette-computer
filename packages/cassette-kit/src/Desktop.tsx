"use client";

/**
 * The parts a pointer and a keyboard want: the desktop app and the web player. The phone does these
 * jobs its own way (a swipe scrolls a shelf, a long press opens a menu, a tap plays), so these have no
 * iPhone twin; they are drawn from the same tokens so they sit beside the shared parts without a seam.
 *
 *   SongTable     songs as a table: number (a play glyph under the pointer), title with its art, artist,
 *                 record, length. A click picks a row, Shift and Command pick several (select.ts); only
 *                 the play glyph or Enter plays (the founder, 2026-11-06: a click never changes what's
 *                 on); the arrows move, a right click opens the menu for every picked row. The header
 *                 stays put while the list scrolls. With `onMove` a long press lifts a row to drag to a
 *                 new place (a line shows where it'll land); with `dragOut` a press that slides off at once
 *                 drags the picked rows out (onto a playlist; the host follows the pointer); with
 *                 `onDelete` the Delete key takes the picked rows out.
 *   (the right-click menu is the Menu part's useMenu, Menu.tsx: the system's own inside the apps, D16)
 *   ShelfSection  a shelf's heading with paddles at its end (a mouse has no swipe), disabled at the ends;
 *                 whole tiles only, as many as the width holds, a paddle press a page of them
 *                 (with `flip`, a shelf of versions of itself: a paddle turns to the next version, one row of each)
 *   QuickCard     a compact card: small art, the name and one line, a play glyph at its end under the
 *                 pointer. Many at once, to get back into something in one click. Its `lead` form is Resume
 *                 as Lately's first card (the founder, 2026-12-18, card #1822: "Go with your picks"): the same
 *                 size as its neighbours, on the record's light frost (`wash`: the kit's Ambient, drawn by the
 *                 host; card #1879, "B, light frost"), its artist line in the record's frost ink (`ink`)
 *                 and, while it is the one on, how far in (`progress`), along the card's foot.
 *   Volume        the player's own loudness, a slim line between a quiet and a loud speaker (a Mac's
 *                 keys move the whole Mac; this moves the music). The phone leaves it to its buttons.
 *   (Segmented, the switch between a few choices, is in Segmented.tsx with its own sheet.)
 */

import { Bone } from "./Bone";
import { Children, isValidElement, memo, startTransition, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { arrivals, arrive } from "./arrive";
import { Glyph, ICON } from "./Glyph";
import { useMenu, type MenuEntry } from "./Menu";
import { NOTHING_PICKED, pick, pickForMenu, pickHow, type Picked } from "./select";
import { PlayKey } from "./PlayKey";
import { useKitLink } from "./KitProvider";
import { TileWaiting } from "./Tile";
import { Waveform } from "./Waveform";
import { SectionHead } from "./SectionHead";
import sh from "./tile.module.css";
import tb from "./rows.module.css";
import d from "./desktop.module.css";

export type SongRow = {
  key: string;
  title: string;
  art?: ReactNode;
  artist: string;
  artistHref?: string;
  album?: string;
  albumHref?: string;
  length?: string | null;
  /** can play here (else dimmed, and Enter does nothing) */
  playable: boolean;
  /** this is the song playing; `live` when sound is coming */
  playing?: boolean;
  live?: boolean;
};

// the titles' widths in a waiting table, in the title's own letters (its cell is as wide as its words), so its rows
// read as a list of songs and not a ruled pad
const ROW_TITLES = [9, 7, 11, 8, 10, 6, 8.5, 10.5, 7.5, 9.5, 6.5, 10];

/* A long list (a playlist of thousands, every saved song) draws its first rows at once and the rest a batch at a time
   after, each batch between frames, so it opens as fast as a short one and answers a click while the rest come in. The
   rest go below the fold: nothing the eye is on moves. Measured 2026-12-18 in the window's playlist page: 2,000 songs
   froze the page for half a second as they drew, and a click or a drag step redrew every row (70 to 170 ms each on a
   processor four times slower); now each row is drawn once and again only when its own song, place or marks change. */
const FIRST_ROWS = 120;
const MORE_ROWS = 400;

/** What a row does, the same functions for every row and every draw (so a row's memo holds), each reading the table's
    newest state when it runs. */
type RowAct = {
  press: (e: PointerEvent<HTMLDivElement>, i: number) => void;
  move: (e: PointerEvent<HTMLDivElement>) => void;
  end: () => void;
  pick: (e: MouseEvent<HTMLDivElement>, i: number) => void;
  key: (e: KeyboardEvent<HTMLDivElement>, i: number) => void;
  menu: (e: MouseEvent<HTMLDivElement>, i: number) => void;
  play: (i: number) => void;
};

export function SongTable({
  rows,
  onPlay,
  menu,
  showAlbum = true,
  showArtist = true,
  label,
  onMove,
  dragOut,
  onDelete,
  look = "table",
  waiting,
}: {
  rows: SongRow[];
  onPlay: (index: number) => void;
  /** the right-click menu: the row clicked, and every row picked (it among them) */
  menu?: (index: number, picked: number[]) => MenuEntry[];
  showAlbum?: boolean;
  /** off where every song is one artist's (their own page) */
  showArtist?: boolean;
  label: string;
  /** a row dragged from `from` to land before the row now at `to` (rows.length: at the end) */
  onMove?: (from: number, to: number) => void;
  /** a press that slides away before a long press would lift the row: the row pressed, every row picked (it
      among them), and the pointer, for the host to drag them out from (pointer events: see TrackRow) */
  dragOut?: (index: number, picked: number[], e: globalThis.PointerEvent) => void;
  /** the Delete or Backspace key: the row the keyboard is on, and every row picked */
  onDelete?: (index: number, picked: number[]) => void;
  /** "record": a record's own page, its songs and nothing else to sort them by: no column heads, roomier
      rows, the song that's on lit in the record's colour */
  look?: "table" | "record";
  /** Its waiting form (inside Bone.tsx's Waiting, round skeletons): this many of its own rows, each cell a bone, so the
      songs arrive where their rows stood. */
  waiting?: number;
}) {
  const [picked, setPicked] = useState<Picked>(NOTHING_PICKED);
  const pickedRows = useMemo(() => new Set(picked.rows), [picked.rows]);
  const [upTo, setUpTo] = useState(() => (rows.length > FIRST_ROWS ? FIRST_ROWS : Infinity));
  useEffect(() => {
    if (upTo >= rows.length) return;
    const t = window.setTimeout(() => startTransition(() => setUpTo((n) => (n + MORE_ROWS >= rows.length ? Infinity : n + MORE_ROWS))), 0);
    return () => window.clearTimeout(t);
  }, [upTo, rows.length]);
  const shown = upTo >= rows.length ? rows : rows.slice(0, upTo);
  // a new list (another record, a playlist reordered) starts with nothing picked
  const listKey = rows.map((r) => r.key).join("\u0000");
  useEffect(() => setPicked(NOTHING_PICKED), [listKey]);
  const at = picked.anchor;
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const cm = useMenu();
  const body = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const pinned = usePinned(head, look === "table" && !waiting);
  const id = useId();
  const focusRow = (i: number) => body.current?.querySelector<HTMLElement>(`[data-row="${i}"]`)?.focus();
  const onKey = (e: KeyboardEvent<HTMLDivElement>, i: number) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      // Shift and an arrow pick the run from the row first picked, as a Mac list does
      setPicked((was) => (e.shiftKey ? pick({ rows: [], anchor: was.anchor }, n, "range") : pick(was, n, "one")));
      focusRow(n);
    } else if (e.key === "Enter" && rows[i]?.playable) {
      e.preventDefault();
      onPlay(i);
    } else if ((e.key === "Delete" || e.key === "Backspace") && onDelete) {
      e.preventDefault();
      onDelete(i, picked.rows.includes(i) ? picked.rows : [i]);
    }
  };
  // A move starts with a long press (a third of a second, held still), anywhere on the row: a click,
  // a double click and a quick press-and-slip never drag (2026-10-22: rows kept dragging when a song
  // was only being played). Then the row follows the pointer, the line goes above the row under it
  // (or below, past its middle), and letting go drops it there. Pointer events, not HTML drag and
  // drop: a browser decides at the press whether it can become a drag, too early for a long press.
  const press = useRef<{ i: number; x: number; y: number; timer: number } | null>(null);
  // the long press has lifted the row to move it: a slide now moves it, never drags it out
  const lifted = useRef(false);
  // the first row whose middle is below the pointer (the rows stand in order down the page, so halved each step: a few
  // rows measured on each move, never every row)
  const dropAtFrom = (y: number) => {
    const list = body.current?.querySelectorAll<HTMLElement>("[data-row]");
    if (!list) return 0;
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const r = list[mid].getBoundingClientRect();
      if (y < r.top + r.height / 2) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  const endPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const onPressStart = (e: PointerEvent<HTMLDivElement>, i: number) => {
    if ((!onMove && !dragOut) || e.button !== 0 || e.pointerType === "touch") return;
    const el = e.currentTarget;
    const pointer = e.pointerId;
    endPress();
    lifted.current = false;
    // a slide before the long press drags the picked rows out (the row alone when it isn't picked), watched on
    // the window, since a quick slide is off the row by its first move
    if (dragOut) {
      const x0 = e.clientX;
      const y0 = e.clientY;
      const was = picked;
      const slid = (ev: globalThis.PointerEvent) => {
        if (lifted.current) return stop();
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) <= 5) return;
        stop();
        endPress();
        const now = pickForMenu(was, i);
        setPicked(now);
        dragOut(i, now.rows, ev);
      };
      const stop = () => {
        window.removeEventListener("pointermove", slid);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
      };
      window.addEventListener("pointermove", slid);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
    }
    press.current = {
      i,
      x: e.clientX,
      y: e.clientY,
      timer: onMove
        ? window.setTimeout(() => {
            lifted.current = true;
            setDragFrom(i);
            setPicked({ rows: [i], anchor: i });
            setDropAt(i);
            el.setPointerCapture?.(pointer);
          }, 330)
        : 0,
    };
  };
  const onPressMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragFrom !== null) {
      setDropAt(dropAtFrom(e.clientY));
      return;
    }
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) endPress();
  };
  const onPressEnd = () => {
    endPress();
    if (dragFrom !== null && dropAt !== null && dropAt !== dragFrom && dropAt !== dragFrom + 1) onMove?.(dragFrom, dropAt);
    setDragFrom(null);
    setDropAt(null);
  };
  // each row's handlers, the same for every draw, reading what the table last drew when they run
  const live = useRef({ onPressStart, onPressMove, onPressEnd, onKey, picked, menu, onPlay, cm });
  useLayoutEffect(() => {
    live.current = { onPressStart, onPressMove, onPressEnd, onKey, picked, menu, onPlay, cm };
  });
  const [act] = useState<RowAct>(() => ({
    press: (e, i) => live.current.onPressStart(e, i),
    move: (e) => live.current.onPressMove(e),
    end: () => live.current.onPressEnd(),
    pick: (e, i) => setPicked((was) => pick(was, i, pickHow(e))),
    key: (e, i) => live.current.onKey(e, i),
    menu: (e, i) => {
      const { picked: was, menu: entries, cm: m } = live.current;
      if (!entries) return;
      const now = pickForMenu(was, i);
      setPicked(now);
      m.open(e, entries(i, now.rows));
    },
    play: (i) => live.current.onPlay(i),
  }));
  return (
    <div className={tb.table} role="grid" aria-multiselectable="true" aria-label={label} data-album={showAlbum || undefined} data-artist={showArtist || undefined} data-look={look} aria-describedby={`${id}-help`}>
      <span id={`${id}-help`} hidden>
        Press a song's number, or Enter, to play it. Shift or Command picks several.
      </span>
      <div ref={head} className={tb.tHead} role="row" data-pinned={pinned || undefined}>
        <span role="columnheader" className={d.tNum}>
          #
        </span>
        <span role="columnheader">Title</span>
        {showArtist && <span role="columnheader">Artist</span>}
        {showAlbum && <span role="columnheader">Album</span>}
        <span role="columnheader" className={d.tLen}>
          Time
        </span>
      </div>
      <div ref={body} role="rowgroup">
        {waiting
          ? Array.from({ length: waiting }, (_, i) => (
              <div key={i} role="row" className={tb.tRow}>
                <span role="gridcell" className={d.tNum}>
                  <span className={tb.tIndex}>
                    <Bone shape="text" w="1.2em" />
                  </span>
                </span>
                <span role="gridcell" className={d.tTitle}>
                  <span className={tb.tTitleText}>
                    <Bone shape="text" w={`${ROW_TITLES[i % ROW_TITLES.length]}em`} />
                  </span>
                </span>
                {showArtist && (
                  <span role="gridcell" className={d.tCell}>
                    <Bone shape="text" w="7em" />
                  </span>
                )}
                {showAlbum && (
                  <span role="gridcell" className={d.tCell}>
                    <Bone shape="text" w="8em" />
                  </span>
                )}
                <span role="gridcell" className={d.tLen}>
                  <Bone shape="text" w="2.6em" />
                </span>
              </div>
            ))
          : null}
        {shown.map((r, i) => (
          <SongTableRow
            key={r.key}
            r={r}
            i={i}
            picked={pickedRows.has(i)}
            tabbable={at === i || (at === null && i === 0)}
            dragging={dragFrom === i}
            drop={dragFrom === null ? undefined : dropAt === i ? "before" : dropAt === i + 1 && i === rows.length - 1 ? "after" : undefined}
            movable={!!onMove}
            pressable={!!(onMove || dragOut)}
            dragsOut={!!dragOut}
            hasMenu={!!menu}
            showArtist={showArtist}
            showAlbum={showAlbum}
            act={act}
          />
        ))}
      </div>
      {cm.menu}
    </div>
  );
}

/** One row of the song table, drawn again only when its own song, place or marks change (SongTable keeps the rest). */
const SongTableRow = memo(function SongTableRow({
  r,
  i,
  picked,
  tabbable,
  dragging,
  drop,
  movable,
  pressable,
  dragsOut,
  hasMenu,
  showArtist,
  showAlbum,
  act,
}: {
  r: SongRow;
  i: number;
  picked: boolean;
  tabbable: boolean;
  dragging: boolean;
  drop: "before" | "after" | undefined;
  movable: boolean;
  pressable: boolean;
  dragsOut: boolean;
  hasMenu: boolean;
  showArtist: boolean;
  showAlbum: boolean;
  act: RowAct;
}) {
  const Link = useKitLink();
  return (
    <div
      role="row"
      tabIndex={tabbable ? 0 : -1}
      data-row={i}
      aria-selected={picked}
      data-on={r.playing || undefined}
      data-dim={!r.playable || undefined}
      // pointed at, the row shows its play triangle where the number is (the one hover-play)
      data-play-host={r.playable && !r.playing ? "" : undefined}
      className={tb.tRow}
      data-movable={movable ? "" : undefined}
      data-drag={dragging || undefined}
      data-drop={drop}
      onPointerDown={pressable ? (e) => act.press(e, i) : undefined}
      onPointerMove={pressable ? act.move : undefined}
      onPointerUp={pressable ? act.end : undefined}
      onPointerCancel={pressable ? act.end : undefined}
      // the row's art and links never start the browser's own drag (it would take the pointer away)
      onDragStart={dragsOut ? (e) => e.preventDefault() : undefined}
      onClick={(e) => act.pick(e, i)}
      // Shift-click picks a run of rows, not the text between them
      onMouseDown={(e) => e.shiftKey && e.preventDefault()}
      onKeyDown={(e) => act.key(e, i)}
      onContextMenu={hasMenu ? (e) => act.menu(e, i) : undefined}
    >
      <span role="gridcell" className={d.tNum}>
        {r.playing ? (
          <Waveform live={!!r.live} />
        ) : (
          <>
            <span className={tb.tIndex}>{i + 1}</span>
            {r.playable && (
              <button
                type="button"
                className={tb.tPlay}
                tabIndex={-1}
                aria-label={`Play ${r.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  act.play(i);
                }}
              >
                <PlayKey job="number" align="center" />
              </button>
            )}
          </>
        )}
      </span>
      <span role="gridcell" className={d.tTitle}>
        {r.art && <span className={d.tArt}>{r.art}</span>}
        <span className={tb.tTitleText}>{r.title}</span>
      </span>
      {showArtist && (
        <span role="gridcell" className={d.tCell}>
          {r.artistHref ? (
            <Link href={r.artistHref} className={d.tLink} tabIndex={-1}>
              {r.artist}
            </Link>
          ) : (
            r.artist
          )}
        </span>
      )}
      {showAlbum && (
        <span role="gridcell" className={d.tCell}>
          {r.albumHref ? (
            <Link href={r.albumHref} className={d.tLink} tabIndex={-1}>
              {r.album}
            </Link>
          ) : (
            r.album
          )}
        </span>
      )}
      <span role="gridcell" className={d.tLen}>
        {r.length}
      </span>
    </div>
  );
});

/* ── a shelf with paddles ── */

/** The tiles in a shelf's view come in one after another (tile.module.css .shelf > li[data-in]): each takes its
 *  place in the order as --in, and the mark is taken off and put back so a second turn plays it again. */
/**
 * The song table's column heads are pinned: stopped at their sticky top with songs passing under them, not resting where
 * they stand in the page. Only then do they wear a fill (rows.module.css): resting, they paint nothing, so the paper and
 * the cover's shadow above show through (BUG-1474, the founder, 2026-12-16: "a filled box blocking the gradient
 * underneath the cover on this playlist view"). Read from how far the heads sit below the table's own top, on any scroll
 * and on a resize, a frame at most.
 */
function usePinned(ref: { current: HTMLElement | null }, on: boolean) {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const table = el?.parentElement;
    if (!on || !el || !table) return setPinned(false);
    let frame = 0;
    const read = () => {
      frame = 0;
      setPinned(el.getBoundingClientRect().top - table.getBoundingClientRect().top > 0.5);
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    document.addEventListener("scroll", ask, { capture: true, passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", ask, { capture: true });
      window.removeEventListener("resize", ask);
    };
  }, [ref, on]);
  return pinned;
}

function cascade(el: HTMLElement) {
  const view = el.getBoundingClientRect();
  let i = 0;
  for (const li of Array.from(el.children) as HTMLElement[]) {
    li.removeAttribute("data-in");
    const r = li.getBoundingClientRect();
    if (r.width === 0 || r.right <= view.left + 1 || r.left >= view.right - 1) continue;
    li.style.setProperty("--in", String(i++));
    void li.offsetWidth;
    li.setAttribute("data-in", "");
  }
}

export function ShelfSection({
  shout,
  answer,
  href,
  head,
  flip,
  waiting,
  arrives,
  children,
}: {
  /** None only in its waiting form, where its head is a bone. */
  shout?: string;
  answer?: string;
  href?: string;
  /** A heading of the host's own in place of the kit's (Discover's lanes, with their play key). The
      shout still names the paddles and the list for a screen reader. */
  head?: ReactNode;
  /** A shelf of several versions of itself (Discover's: one genre heard several ways): the paddles turn to the
      version before or after instead of paging along the tiles, and a computer shows one whole row of each (a
      phone still swipes it). `at` is the version on show, so a turn starts its row at the beginning. */
  flip?: { at: number; back: () => void; next: () => void; backLabel: string; nextLabel: string };
  /** Its waiting form (inside Bone.tsx's Waiting, round skeletons): this many record tiles in its own shelf, each its
      cover, name and line as bones, laid out as many whole tiles as the width holds, as its records will be. */
  waiting?: number;
  /** New tiles at its front come in from the side, the row moving along (arrive.ts): a list that grows at its front as
      things happen, a station's Just played. Off for every other shelf, whose tiles change by a turn or a new read. */
  arrives?: boolean;
  children?: ReactNode;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });
  // a new version starts at its beginning and comes in as a page does (never on the shelf's first drawing)
  const drawn = useRef(false);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    el.scrollTo({ left: 0 });
    if (drawn.current) cascade(el);
    drawn.current = true;
  }, [flip?.at]);
  // the paddles' ends, set only when they change (a fresh object every read would draw the shelf again for nothing)
  const readEnds = useRef<() => void>(() => {});
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const read = () => {
      const start = el.scrollLeft <= 2;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEnds((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    readEnds.current = read;
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", read);
      ro.disconnect();
    };
  }, []);
  // a page is the tiles in view: the shelf shows whole tiles, so the next page starts on a whole one. It turns
  // at once and the new tiles come in one after another, never a slide (the founder, 2026-11-18: every shelf
  // pages the way a shelf of versions turns, "cascade/fade in, rather than slide")
  const page = (dir: 1 | -1) => {
    const el = list.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.scrollBy({ left: dir * (inner + parseFloat(cs.columnGap || "0")), behavior: "instant" });
    cascade(el);
  };
  // whole pages only, on a computer: fewer than two pages' worth shows one page and no paddles; more shows as many
  // whole pages as it fills. A phone swipes, so it keeps them all. Read again whenever the width (so the columns) or
  // the tiles change.
  // (only when the width or the tiles change: a ResizeObserver and a MutationObserver, never every drawing)
  const isFlip = !!flip;
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || isFlip) return;
    let cols = -1;
    let count = -1;
    const fit = () => {
      const c = Number(getComputedStyle(el).getPropertyValue("--cols")) || 0;
      const kids = Array.from(el.children) as HTMLElement[];
      if (c === cols && kids.length === count) return;
      cols = c;
      count = kids.length;
      const n = kids.length;
      const pointer = window.matchMedia("(hover: hover)").matches;
      const keep = !pointer || !c || n <= c ? n : n < 2 * c ? c : Math.floor(n / c) * c;
      kids.forEach((li, i) => {
        if (li.hasAttribute("data-cull") !== i >= keep) li.toggleAttribute("data-cull", i >= keep);
      });
      readEnds.current();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const mo = new MutationObserver(fit);
    mo.observe(el, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [isFlip]);
  // new tiles at the front, for a shelf that asks for them (`arrives`: a station's Just played, round skeletons 2): the
  // row moves along as many places as came in, the new ones coming in from the start side, and a card catching up is
  // filled where it stood (arrive.ts arrivals). Never on a turn of its version or page, its first drawing, or its switch
  // from waiting: those come in as a cascade (the founder, 2026-11-18)
  const kids = waiting ? [] : Children.toArray(children);
  // each tile by its own key, without the place React writes before it (".$", ".2:$"): the same tile wherever it sits
  const keys = kids.map((c) => (isValidElement(c) ? String(c.key).replace(/^[^$]*\$/, "") : ""));
  const promised = isValidElement(kids[0]) && kids[0].type === TileWaiting && !!(kids[0].props as { busy?: string }).busy;
  const keysNow = keys.join("\n");
  const keysWere = useRef<{ keys: string[]; promised: boolean; turn: unknown } | null>(null);
  // the tile the keyboard's focus is in as the shelf is drawn again, read before its tiles change: if what held the focus
  // goes with the move (a song's play disc, once the song is one it played), it comes back to that tile's link. Focus
  // that was never in a tile (on the page, or on nothing after a click) is never taken (the navigator's check of round 2)
  const focusIn = useRef<string | null>(null);
  // and where the row was scrolled to: the browser re-snaps a snapping row to the tile it was on when tiles change, which
  // on a phone scrolled a new song off the start edge; the row goes back there and moves only by its own arrival
  const scrollWas = useRef(0);
  if (arrives && list.current) scrollWas.current = list.current.scrollLeft;
  if (arrives && typeof document !== "undefined") {
    const a = document.activeElement;
    const li = a && a !== document.body ? a.closest("li") : null;
    const ol = list.current;
    const at = li && ol && li.parentElement === ol ? Array.prototype.indexOf.call(ol.children, li) : -1;
    focusIn.current = at >= 0 ? (keysWere.current?.keys[at] ?? null) : null;
  }
  useLayoutEffect(() => {
    const was = keysWere.current;
    keysWere.current = { keys, promised, turn: flip?.at };
    const el = list.current;
    if (arrives && el && was && keys.join("\n") !== was.keys.join("\n") && el.scrollLeft !== scrollWas.current) el.scrollLeft = scrollWas.current;
    const lost = !document.activeElement || document.activeElement === document.body;
    const at = arrives && focusIn.current && lost && el ? keys.indexOf(focusIn.current) : -1;
    if (at >= 0) (el?.children[at] as HTMLElement | undefined)?.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus({ preventScroll: true });
    const { places, filled } = arrivals(was, { keys, turn: flip?.at }, !!arrives);
    if (!el || places === 0) return;
    const tiles = Array.from(el.children) as HTMLElement[];
    const lead = tiles[0];
    if (!lead) return;
    const step = lead.getBoundingClientRect().width + (parseFloat(getComputedStyle(el).columnGap) || 0);
    // the tiles beyond a filled card come out from behind it (clipped at its right edge as they move); otherwise the
    // whole row moves along, or (a card catching up that ends on the song it already showed) back into the card's place
    arrive(filled ? tiles.slice(1) : tiles, places * step, filled ? lead.getBoundingClientRect().right : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keysNow, flip?.at]);
  const still = ends.start && ends.end;
  return (
    <section className={sh.shelfSection} data-flip={flip ? "" : undefined}>
      <div className={d.shelfHead}>
        {head ?? <SectionHead shout={shout} answer={answer} href={href} />}
        {flip ? (
          <span className={d.paddles}>
            <button type="button" className={d.paddle} aria-label={flip.backLabel} onClick={flip.back}>
              <span className={d.paddleBack}>
                <Glyph name="chevronRight" size={ICON.small} />
              </span>
            </button>
            <button type="button" className={d.paddle} aria-label={flip.nextLabel} onClick={flip.next}>
              <Glyph name="chevronRight" size={ICON.small} />
            </button>
          </span>
        ) : !still && (
          <span className={d.paddles}>
            <button type="button" className={d.paddle} aria-label={`Back through ${shout}`} disabled={ends.start} onClick={() => page(-1)}>
              <span className={d.paddleBack}>
                <Glyph name="chevronRight" size={ICON.small} />
              </span>
            </button>
            <button type="button" className={d.paddle} aria-label={`More ${shout}`} disabled={ends.end} onClick={() => page(1)}>
              <Glyph name="chevronRight" size={ICON.small} />
            </button>
          </span>
        )}
      </div>
      <ol
        ref={list}
        className={sh.shelf}
        aria-label={`${shout ?? ""} ${answer ?? ""}`.trim() || undefined}
      >
        {waiting ? Array.from({ length: waiting }, (_, i) => <TileWaiting key={i} n={i} />) : children}
      </ol>
    </section>
  );
}

/* ── the quick card ── */

export function QuickCard({
  art,
  title,
  line,
  href,
  playing,
  live,
  onPlay,
  playLabel,
  tint,
  onContextMenu,
  selected,
  onSelect,
  onOpen,
  lead,
  wash,
  ink,
  progress,
}: {
  art: ReactNode;
  title: string;
  line?: string;
  href?: string;
  playing?: boolean;
  live?: boolean;
  onPlay?: () => void;
  playLabel?: string;
  /** the record's colour: the card takes a wash of it under the pointer */
  tint?: string;
  onContextMenu?: (e: MouseEvent) => void;
  /** as Tile's: a click on the card selects it (onSelect), a click on the name goes to its page (with no
      href the card is a button that selects); onOpen is a double click, for a host that wants one */
  selected?: boolean;
  onSelect?: (e: MouseEvent) => void;
  onOpen?: () => void;
  /** Resume, leading Lately: on its record's light frost, so it reads as the one to pick up (C-now-playing at a quick
      card's size; C-light-frost). The song's name is never drawn, and its key is the row's own (the transport's colour
      is Now Playing's). */
  lead?: boolean;
  /** the lead's light frost: the kit's Ambient, ramp across, with the record's light, drawn first inside the card,
      its words lifted over it (quick-lead.css). The host draws it, so the frost's sheet comes with the window alone and
      the website pages that carry this file's sheet (Discover, the pitch pages) never wait on it */
  wash?: ReactNode;
  /** the lead's line in the record's frost ink (frostInk, the app's useCoverFrost), never the ink made for flat paper;
      with none, the paper's ink, which reads on the frost (the quieter ink doesn't, at the line's size) */
  ink?: string | null;
  /** how far into the record that's on, 0 to 1, along the lead's foot; null while it isn't the one on */
  progress?: number | null;
}) {
  const Link = useKitLink();
  const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  const onName = (e: MouseEvent) => !!href && !!(e.target as Element).closest?.(`.${d.qTitle}`);
  const pick = onSelect ? (e: MouseEvent) => plain(e) && !onName(e) && onSelect(e) : undefined;
  const open = onOpen
    ? (e: MouseEvent) => {
        if (!plain(e) || onName(e)) return;
        e.preventDefault();
        onOpen();
      }
    : undefined;
  const at = lead && progress != null && Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : null;
  const face = (
    <>
      <span className={d.qArt}>{art}</span>
      <span className={d.qText}>
        <span className={d.qTitle}>{title}</span>
        {line && <span className={d.qLine}>{line}</span>}
        {at != null && <span data-q-progress aria-hidden />}
      </span>
    </>
  );
  // on the lead's frost the line, the progress line, the playing name and its waveform wear the frost's ink (or the
  // paper's), never the playing record's flat-paper ink (--pk-tint-text) from the page around it
  const onFrost = lead ? ink || "var(--pk-text-primary)" : null;
  const style = { ...(tint ? { "--q": tint } : {}), ...(onFrost ? { "--q-ink": onFrost, "--pk-tint-text": onFrost } : {}), ...(at != null ? { "--q-at": at } : {}) } as CSSProperties;
  return (
    <li className={d.quick} data-on={playing || undefined} data-lead={lead || undefined} data-selected={selected || undefined} style={tint || onFrost || at != null ? style : undefined} onContextMenu={onContextMenu}>
      {lead && wash}
      {href ? (
        <Link href={href} className={d.qBody} onClick={pick} onDoubleClick={open}>
          {face}
        </Link>
      ) : onSelect ? (
        <button type="button" className={d.qBody} onClick={pick} onDoubleClick={open}>
          {face}
        </button>
      ) : (
        <span className={d.qBody} onClick={pick} onDoubleClick={open}>
          {face}
        </span>
      )}
      <span className={d.qEnd}>
        {playing ? (
          <Waveform live={!!live} />
        ) : (
          onPlay && (
            <span className={d.qPlay}>
              <PlayKey job="row" state="idle" label={playLabel ?? `Play ${title}`} onPress={onPlay} />
            </span>
          )
        )}
      </span>
    </li>
  );
}

/* ── the volume ── */

/** A loudness slider. The quiet speaker mutes, and pressed again brings back the level it was at. */
export function Volume({ value, onChange, label = "Volume" }: { value: number; onChange: (v: number) => void; label?: string }) {
  const v = Math.max(0, Math.min(1, value));
  const before = useRef(v > 0 ? v : 0.5);
  if (v > 0) before.current = v;
  return (
    <span className={d.volume}>
      <button
        type="button"
        className={d.volumeMute}
        aria-label={v > 0 ? "Mute" : "Unmute"}
        title={v > 0 ? "Mute" : "Unmute"}
        aria-pressed={v === 0}
        onClick={() => onChange(v > 0 ? 0 : before.current)}
      >
        <Glyph name={v > 0 ? "volumeLow" : "volumeMute"} size={16} />
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(v * 100)}
        aria-label={label}
        aria-valuetext={`${Math.round(v * 100)}%`}
        onChange={(e) => onChange(Number(e.currentTarget.value) / 100)}
        onKeyDown={(e) => e.stopPropagation()}
        style={{ "--v": `${v * 100}%` } as CSSProperties}
      />
      <Glyph name="volumeHigh" size={ICON.small} />
    </span>
  );
}
