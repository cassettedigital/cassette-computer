"use client";

/**
 * Tile, AlbumCollectionCell / MoodDoorRow / RadioShelfCell / ArtistCircle: the art (3pt corners and a faint ring, or a
 * circle), the play disc 8pt in from its bottom-right corner in every state (C-cover-play), the name and one line; and its
 * waiting form, TileWaiting.
 * 
 * Pictures arrive as nodes (the app's own image pipeline); links through the KitProvider. The record's colour arrives
 *  * as --pk-tint-text and --pk-tint-glow on any ancestor.
 *
 * Its rules are its own sheet's (tile.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import { Bone } from "./Bone";
import { Glyph } from "./Glyph";
import { useKitLink } from "./KitProvider";
import { PictureBusy } from "./PictureChoice";
import { Disc, type TilePlay } from "./Disc";
import s from "./tile.module.css";
import { WithNames } from "./AsWritten";

// a waiting tile's name and line widths, so a grid of them reads as records and not a ruled pad
const TILE_NAMES = [72, 54, 86, 60, 78, 48, 66, 82];
const TILE_LINES = [46, 38, 52, 42, 34, 50, 40, 44];

/**
 * A record tile in its waiting form (round skeletons): the tile's own box, its cover square, its name and its line as
 * bones, in the tile's own classes, so a grid or a shelf of them stands where its records will (Grid's and Shelf's
 * `waiting`, and a page's own grid of RecordTiles: the website's RecordGrid).
 */
export function TileWaiting({
  n = 0,
  shape = "square",
  cut,
  busy,
}: {
  n?: number;
  shape?: "square" | "circle";
  /** The column counts at which it falls past its grid's whole rows, as Tile's `cut`. */
  cut?: number[];
  /** What is being fetched for its place, said for a screen reader: the kit's turning mark over its picture (PictureBusy),
      a card catching up (a station's songs older than the memory trusts, round skeletons 2). */
  busy?: string;
}) {
  return (
    <li className={s.tile} data-record={shape === "square" || undefined} data-line="" data-past={cut?.length ? cut.join(" ") : undefined}>
      <span className={s.tileLink}>
        <span className={s.tileArt} data-shape={shape}>
          <Bone shape={shape === "circle" ? "circle" : "cover"} w="100%" />
          {busy && <PictureBusy label={busy} />}
        </span>
        <span className={s.tileTitle}>
          <Bone shape="text" w={`${TILE_NAMES[n % TILE_NAMES.length]}%`} />
        </span>
        <span className={s.tileLine}>
          <Bone shape="text" w={`${TILE_LINES[n % TILE_LINES.length]}%`} />
        </span>
      </span>
    </li>
  );
}

export type TileProps = {
  art: ReactNode;
  title: string;
  line?: ReactNode;
  /** The record's own actions (the website's CoverActions: Buy and Save), floating over the foot of the art while
      the tile is pointed at or focused (growth plan, 2026-11-25: "put it on top of the album on hover"); outside the
      tile's link, so they can be keys of their own, and never changing the tile's height. The part draws its own
      overlay over the tile's top square (the art), its shade and its motion, so every host's cover moves alike. */
  over?: ReactNode;
  /** How many the thing holds, as a small number on the picture's edge, like an unread count (an
      artist's albums; the host gives it only when there are several). It sits on the art, so the tile
      keeps the footprint of its neighbours (the founder, 2026-11-07). `label` is what it says aloud. */
  count?: { value: number; label: string };
  href?: string;
  /** Where the tile goes on a press, with no address written in the page: drawn, pointed at and read aloud as a link
      tile (its cover lifts, its name underlines, a screen reader hears a link), but the page hands no crawler an
      address to walk. For places a crawler must never be given, built from fresh data (a station's plays, each a search
      for a song we don't carry: a crawler that ignores robots.txt walked them endlessly, 2026-12-17). The host does the
      going: a plain press goes, a press with Cmd or Ctrl or the middle button opens a new tab. Given with href, href wins. */
  go?: (e: MouseEvent | KeyboardEvent) => void;
  play?: TilePlay | null;
  /** square (a record), circle (an artist's photo), app (a station's mark, rounded like an app icon),
      loose (the art draws its own shape, e.g. a fan of covers) */
  shape?: "square" | "circle" | "app" | "loose";
  /** This tile's music is what's playing: its disc stays lit. */
  playing?: boolean;
  /** A pointer's right click (desktop and web): the host opens its menu. */
  onContextMenu?: (e: MouseEvent) => void;
  /** The "more" key in the art's other corner (desktop and web): the same menu, for a left click. */
  onMore?: (e: MouseEvent) => void;
  /** Desktop (the founder, 2026-11-06: a word opens a thing, anything else selects it, only a play symbol
      plays): a click on the picture calls onSelect (the host shows it in the side view, keeping the link
      from going); a click on the name lets the link go to its page. With no href, the whole tile selects.
      Cmd-click and the like stay the link's own. onOpen is a double click, for a host that wants one. */
  selected?: boolean;
  onSelect?: (e: MouseEvent) => void;
  onOpen?: () => void;
  /** Desktop: the press, for the host to drag the tile's music out (onto a playlist), as TrackRow's onDragOut */
  onDragOut?: (e: PointerEvent) => void;
  /** Desktop: music dragged onto this tile goes on it (a playlist's id, read by the host's drag as
      `data-drop-playlist`); `dropping` lights it while the drag is held over it */
  dropTarget?: string;
  dropping?: boolean;
  /** The record form (RecordTile): its art is a record's cover. Hosts call RecordTile, never this. */
  record?: boolean;
  /** RecordTile: a short sentence under the line, why this record is here (a vibe search's pick). */
  note?: string;
  /** RecordTile: words said aloud after the name, for what only the art shows (a station's plays of it this month). */
  say?: string;
  /** The column counts at which this tile falls past its grid's whole rows (RecordGrid hides it there). */
  cut?: number[];
  /** RecordTile: the record you are on (its own page's band): marked under its cover in its colour, and not a link.
      Given at all, true or false, the tile holds the mark's room, so a row beside a marked one keeps its names level. */
  here?: boolean;
  /** RecordTile: in a sideways shelf of the page's own (the album page's band): the name on one line, no room held. A
      kit Shelf does this itself. */
  shelf?: boolean;
};

export function Tile({
  art,
  title,
  line,
  href,
  go,
  play,
  shape = "square",
  playing,
  onContextMenu,
  onMore,
  selected,
  onSelect,
  onOpen,
  count,
  onDragOut,
  dropTarget,
  dropping,
  over,
  record,
  note,
  say,
  cut,
  here,
  shelf,
}: TileProps) {
  const Link = useKitLink();
  const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  // a click on the name, where there's a page to go to
  const onName = (e: MouseEvent) => !!href && !!(e.target as Element).closest?.(`.${s.tileTitle}`);
  const pick = onSelect ? (e: MouseEvent) => plain(e) && !onName(e) && onSelect(e) : undefined;
  const open = onOpen
    ? (e: MouseEvent) => {
        if (!plain(e) || onName(e)) return;
        e.preventDefault();
        onOpen();
      }
    : undefined;
  const face = (
    <>
      <span className={s.tileArt} data-shape={shape} data-station-glass={shape === "app" ? "" : undefined}>
        {art}
      </span>
      {count && (
        <span className={s.tileCountAt} data-shape={shape} aria-hidden="true">
          <span className={s.tileCount}>{count.value}</span>
        </span>
      )}
      {here !== undefined && <span className={s.tileMark} data-on={here || undefined} aria-hidden="true" />}
      <span className={s.tileTitle}>{title}</span>
      {count && <span className={s.tileCountSay}>, {count.label}</span>}
      {say && <span className={s.tileCountSay}>, {say}</span>}
      {line && <span className={s.tileLine}>{typeof line === "string" ? <WithNames text={line} /> : line}</span>}
      {note && <span className={s.tileNote}>{note}</span>}
    </>
  );
  return (
    <li
      className={s.tile}
      data-playing={playing || undefined}
      data-selected={selected || undefined}
      data-looks={onSelect ? "" : undefined}
      data-record={record || undefined}
      data-line={line ? "" : undefined}
      data-here={here || undefined}
      data-shelf={shelf || undefined}
      data-past={cut?.length ? cut.join(" ") : undefined}
      data-cover-host={over ? "" : undefined}
      data-drop-playlist={dropTarget}
      data-drop={dropping || undefined}
      onContextMenu={onContextMenu}
      onPointerDown={onDragOut}
      onDragStart={onDragOut ? (e) => e.preventDefault() : undefined}
    >
      {href ? (
        <Link href={href} className={s.tileLink} onClick={pick} onDoubleClick={open}>
          {face}
        </Link>
      ) : go ? (
        // a link with no address in the page: the middle button arrives as auxclick, never click
        <button
          type="button"
          role="link"
          className={s.tileLink}
          data-goes=""
          onClick={go}
          onMouseDown={(e) => e.button === 1 && e.preventDefault()}
          onAuxClick={(e) => e.button === 1 && go(e)}
          // Enter with Cmd or Ctrl opens a link's new tab; a button's own Enter would drop the key held
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey || e.shiftKey)) return;
            e.preventDefault();
            go(e);
          }}
        >
          {face}
        </button>
      ) : onSelect ? (
        <button type="button" className={s.tileLink} onClick={pick} onDoubleClick={open}>
          {face}
        </button>
      ) : (
        <span className={s.tileLink} onClick={pick} onDoubleClick={open} aria-current={here ? "page" : undefined}>
          {face}
        </span>
      )}
      {over && <span className={s.tileOverAt}>{over}</span>}
      {play && (
        <span className={s.tileDisc} data-shape={shape}>
          <Disc {...play} on="picture" />
        </span>
      )}
      {/* "more" sits in the art's top-right corner (a square the art's size places it) */}
      {onMore && (
        <span className={s.tileMoreAt}>
          <button
            type="button"
            className={s.tileMore}
            aria-label={`More for ${title}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onMore(e);
            }}
          >
            <Glyph name="more" size={19} />
          </button>
        </span>
      )}
    </li>
  );
}
