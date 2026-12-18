"use client";

/**
 * Discover's shelves, every one of them on the shared parts: the section head the album and artist pages use
 * (the kit's SectionHead), its last word a menu when the shelf holds several versions of itself (_taste/Menu's "word"
 * trigger, the artist page's "Artists like The Strokes, for *the downtown minimalist purists*"), and the player kit's
 * shelf, tiles and paddles (@discovery/cassette-kit ShelfSection, Tile). A shelf of versions takes the kit shelf's
 * `flip`: its paddles turn to the next version, and a computer shows one whole row of each. The head's word takes the
 * colour of the shelf's first cover (Accent), as the album page sets a word in its record's colour.
 *
 * Two ways to listen, on every shelf (the founder, 2026-11-20), both the shared play pieces:
 *   the shelf    the shared play button, its glyph alone, after the head's words: the shelf as a run, one song from
 *                each record in the shelf's order (the player names it in the dock, "Up next in" the shelf)
 *   a record     the kit's play key on its cover: that record in full, as Preview album plays it on its own page
 *                (_taste/hear-record.ts asks for its songs on the press)
 * A record's tile is lit while a song of it is playing, whichever of the two started it. In the desktop app a record
 * the person owns is their own copy (own.tsx): its key plays it from their computer and its picture looks into it.
 *
 * Covers come in at the size the tile is drawn (the image ladder's rung the browser picks for the tile), and once a
 * shelf is near the screen the covers it would show next are fetched at that same size, the next and the previous
 * version or the next page, so a turn or a page shows covers that are already here (the founder, 2026-11-18: "The
 * album covers load really slow").
 */

import Link from "next/link";
import { forwardRef, useEffect, useRef, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { KitProvider, ShelfSection, RecordTile, tokens as kit, type KitLinkProps, Menu, MenuItem, MenuRadio, glueName } from "@discovery/cassette-kit";
import { Sleeve } from "@/app/_taste/Sleeve";
import { SHELF_TILE } from "@/app/_taste/frame-sizes";
import { useHearRecord } from "@/app/_taste/hear-record";
import { albumHref } from "@/app/_taste/links";
import { PlayKey } from "@discovery/cassette-kit/play-key";
import { SectionHead } from "@discovery/cassette-kit";
import { usePlayerMaybe, type PlayerState } from "@/app/_taste/player";
import { drawnRung, warmPictures } from "@/lib/images/warm";
import type { LanePlayable, LaneRecord } from "@/lib/discover/lane-playable";
import { Accent } from "./Accent";
import { useOwnedHere } from "./own";
import { useDiscoverTaps } from "./taps";
import o from "./order.module.css";
import { named } from "@discovery/cassette-kit/names";

/** One version of a shelf: its head ("Albums like Green Day's" and the word "90s pop-punk"), what its menu line says
 *  ("Green Day's 90s pop-punk"), and its records. A shelf with one version and no word is a plain head. */
/** `leadName`: a name that closes the lead ("Albums like" Nirvana's), drawn as its artist writes it among the capitals
 *  (C-names-as-written). */
export type ShelfVersion = { key: string; lead: string; leadName?: string; word?: string; item?: string; records: LaneRecord[]; list?: string };
export type ShelfModel = { id: string; menu?: string; versions: ShelfVersion[] };

const KitLink = forwardRef<HTMLAnchorElement, KitLinkProps>(function KitLink({ href, ...rest }, ref) {
  return <Link ref={ref} href={href} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} />;
});

/** A run of shelves at a shelf's gap from one another; `after` is the run's last part (the Radio band), at the same gap. */
export function Shelves({ shelves, after }: { shelves: ShelfModel[]; after?: ReactNode }) {
  return (
    <KitProvider link={KitLink}>
      <div className={`${kit.kit} ${kit.follow} ${o.shelves}`}>
        {shelves.map((s) => (
          <TappedShelf key={s.id} shelf={s} />
        ))}
        {after}
      </div>
    </KitProvider>
  );
}

/** The shelf as a run: one song from each record, in the shelf's order, from the first. */
function playRun(player: PlayerState, key: string, label: string, songs: LanePlayable[]) {
  player.playList(songs, 0, { lane: { key, label } });
}

/** Which of the shelf's records a person can see and reach: on a computer the shelf shows whole rows and leaves the rest
 *  out (the kit marks them data-cull), and a shelf of versions shows one row; a phone swipes through them all. The run
 *  plays only these, so a song never plays from a record with no tile to press (BUG-1081: Hundred Waters, twelfth on a
 *  seven-wide shelf, was heard with nothing on screen to click). */
function reachable(root: HTMLElement | null, total: number, oneRow: boolean): boolean[] {
  const all = Array.from({ length: total }, () => true);
  const list = root?.querySelector("ol");
  if (!list || typeof window === "undefined" || !window.matchMedia("(hover: hover)").matches) return all;
  const box = list.getBoundingClientRect();
  return Array.from(list.children)
    .slice(0, total)
    .map((li) => {
      if (li.hasAttribute("data-cull")) return false;
      const r = li.getBoundingClientRect();
      return r.width > 0 && (!oneRow || r.left < box.right - 1);
    });
}

/** How many covers a page or a version shows at most (the kit shelf's widest row is eight). */
const ROW = 8;

/** Fetches covers at the rung the shelf's drawn tiles use, once each, so they are in the browser when shown (lib/images/warm). */
function warm(root: HTMLElement | null, covers: (string | null)[]) {
  const rung = drawnRung(root?.querySelector<HTMLImageElement>("ol > li img"));
  if (rung) warmPictures(covers, rung, "cover");
}

/** The shelf less what the listener has just tapped away (taps.tsx): a record, or the row's list; gone when empty. */
function TappedShelf({ shelf }: { shelf: ShelfModel }) {
  const taps = useDiscoverTaps();
  if (!taps) return <Shelf shelf={shelf} />;
  const versions = shelf.versions
    .filter((v) => !(v.list && taps.listGone(v.list)))
    .map((v) => ({ ...v, records: v.records.filter((r) => !taps.recordGone(r.id)) }))
    .filter((v) => v.records.length > 0);
  return versions.length ? <Shelf shelf={{ ...shelf, versions }} /> : null;
}

function Shelf({ shelf }: { shelf: ShelfModel }) {
  const taps = useDiscoverTaps();
  const [turned, setAt] = useState(0);
  const player = usePlayerMaybe();
  const owned = useOwnedHere();
  const { asking, preview } = useHearRecord();
  const box = useRef<HTMLDivElement>(null);
  const near = useRef(false);
  const n = shelf.versions.length;
  // a version tapped away can leave fewer than were turned through
  const at = Math.min(turned, n - 1);
  const v = shelf.versions[at];
  const label = [v.lead, v.leadName, v.word].filter(Boolean).join(" ");
  // the head's capitals, with a closing name marked to be drawn as its artist writes it: one run of text, so the head
  // holds its last two words together as it does any capitals' ("LIKE bdrmm's", C-head-fills-its-line)
  const lead = v.leadName ? `${v.lead} ${named(v.leadName)}` : v.lead;
  const laneKey = `${shelf.id}:${v.key}`;
  const songs = v.records.flatMap((r) => (r.song ? [r.song] : []));
  // this shelf's run is what's playing
  const mine = !!player && player.lane?.key === laneKey;
  const docked = player?.track ?? null;
  const turn = (to: number) => setAt(((to % n) + n) % n);

  // the shelf's key: its run, or pause and resume while the run is on
  const runKey =
    player && songs.length > 0 ? (
      <PlayKey
        job="shelf"
        state={mine ? player.status : "idle"}
        label={!mine || player.status === "loading" ? `Preview ${label}, a song from each record` : player.status === "paused" ? `Resume ${label}` : `Pause ${label}`}
        onPress={() => {
          if (mine) return player.toggle();
          // only the records a person can reach on this shelf (BUG-1081): never one the shelf doesn't show
          const seen = reachable(box.current, v.records.length, n > 1);
          const run = v.records.flatMap((r, i) => (r.song && seen[i] !== false ? [r.song] : []));
          playRun(player, laneKey, label, run.length ? run : songs);
        }}
      />
    ) : undefined;

  // what this shelf shows next: the versions either side of this one, or this one's next page
  const upcoming = () =>
    n > 1
      ? [shelf.versions[(at + 1) % n], shelf.versions[(at - 1 + n) % n]].flatMap((x) => x.records.slice(0, ROW).map((r) => r.cover))
      : v.records.slice(ROW, ROW * 2).map((r) => r.cover);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        near.current = true;
        // after the tiles in view have taken their own covers
        setTimeout(() => warm(el, upcoming()), 600);
        io.disconnect();
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (near.current) warm(box.current, upcoming());
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  // a pointer on the shelf is the moment someone might turn it more than once: everything it can show, warmed
  const everything = () => (n > 1 ? shelf.versions.flatMap((x) => x.records.slice(0, ROW).map((r) => r.cover)) : v.records.map((r) => r.cover));

  // the head's word as a menu: a shelf of versions turns through them; a listener's row on one of a band's lists offers
  // "Less like this row" (taps.tsx; the founder, 2026-12-13). Its last two words held together where they fit, as the
  // head's own name is (glue.ts; C-head-fills-its-line)
  const wordMenu =
    n > 1 && v.word ? (
      <Menu trigger="word" align="start" label={shelf.menu ?? label} title={glueName(v.word)}>
        {shelf.versions.map((x, i) => (
          <MenuRadio key={x.key} checked={i === at} onPick={() => turn(i)}>
            {x.item ?? x.word}
          </MenuRadio>
        ))}
      </Menu>
    ) : taps && v.list && v.word ? (
      <Menu trigger="word" align="start" label={label} buttonLabel={`Options for ${label}`} title={glueName(v.word)}>
        <MenuItem onPick={() => taps.lessLike(v.list!)}>Less like this row</MenuItem>
      </Menu>
    ) : null;
  // with no key yet the head keeps its room (null), so a heading that wraps breaks where it will with the key
  const head = wordMenu ? (
    <SectionHead inline after={<span className={o.word}>{wordMenu}</span>} trail={runKey ?? null}>
      {lead}
    </SectionHead>
  ) : (
    // one version: its word in the head's italic answer, no menu ("Albums like Jungle's" upbeat funk-house; a
    // listener's shelves, the founder 2026-12-13)
    <SectionHead answer={v.word} trail={runKey ?? null}>
      {lead}
    </SectionHead>
  );

  return (
    <Accent cover={v.records[0]?.cover} ref={box} onPointerEnter={() => warm(box.current, everything())}>
      <ShelfSection
        shout={label}
        head={head}
        flip={
          n > 1
            ? {
                at,
                back: () => turn(at - 1),
                next: () => turn(at + 1),
                backLabel: `Before: ${shelf.versions[(at - 1 + n) % n].item ?? ""}`,
                nextLabel: `Next: ${shelf.versions[(at + 1) % n].item ?? ""}`,
              }
            : undefined
        }
      >
        {v.records.map((r) => {
          // a song of this record is playing (lit), and the record itself, its Preview album, is (its key pauses it);
          // while a run plays one of its songs the key still offers the whole record
          const lit = !!docked && docked.albumSlug === r.slug;
          const whole = lit && !player?.lane;
          // in the desktop app, a record you own is your copy (own.tsx): its key plays it from your computer
          const yours = owned(r.slug);
          if (yours) {
            // its own menu, the window's, with the taps' lines at the end
            const menu = yours.onMenu ? (e: MouseEvent) => yours.onMenu!(e, taps?.lines(r, v.list)) : undefined;
            return (
              <RecordTile
                key={r.id}
                art={<Sleeve src={r.cover} title={r.title} sizes={SHELF_TILE} />}
                title={r.title}
                line={named(r.artist)}
                href={albumHref(r.slug)}
                playing={yours.playing || lit}
                play={yours.play}
                selected={yours.selected}
                onSelect={yours.onSelect}
                onContextMenu={menu}
                onMore={menu}
              />
            );
          }
          return (
            <RecordTile
              key={r.id}
              art={<Sleeve src={r.cover} title={r.title} sizes={SHELF_TILE} />}
              title={r.title}
              line={named(r.artist)}
              href={albumHref(r.slug)}
              playing={lit}
              // a listener's own taps: Not for me, I already know this, Less like this row (taps.tsx)
              onContextMenu={taps ? (e) => taps.recordMenu(e, r, v.list) : undefined}
              onMore={taps ? (e) => taps.recordMenu(e, r, v.list) : undefined}
              play={
                player && r.song
                  ? {
                      // while its song loads a press plays it, so the key shows play, with the loading arc (round play)
                      state: whole && player.status === "playing" ? "pause" : "play",
                      busy: asking === r.id || (whole && player.status === "loading"),
                      label: !whole || player.status === "loading" ? `Preview album, ${r.title}` : player.status === "paused" ? `Resume ${r.title}` : `Pause ${r.title}`,
                      onClick: () => (whole ? player.toggle() : void preview(r.id, r.song)),
                    }
                  : null
              }
            />
          );
        })}
      </ShelfSection>
    </Accent>
  );
}
