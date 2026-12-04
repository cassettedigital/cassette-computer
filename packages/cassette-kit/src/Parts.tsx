"use client";

/**
 * The kit's lists and blocks, one per iPhone component:
 *
 *   (the heading is SectionHead.tsx and the page's name PageTitle.tsx, one part each on every surface)
 *   Shelf       AlbumCarousel: one row of 150pt tiles, 12pt apart, that scrolls sideways
 *   Grid        the Library grid: tiles filling the width
 *   Tile        AlbumCollectionCell / MoodDoorRow / RadioShelfCell / ArtistCircle: the art (3pt corners and
 *               a faint ring, or a circle), the play disc 8pt in from its corner, the name and one line
 *   TrackRow    PlayableTableCell: 76pt, 48pt art (or the track number), title, a line, the length; the
 *               playing song shows the waveform; no lines between rows
 *   StationRow  RadioStationCell: 56pt mark, name (orange while on air), kicker, two lines of description,
 *               the play disc or the waveform
 *   HubRow      Settings' HubRow: a 36pt tile with the machine's glyph, its name, a line, a chevron
 *   StripRow    Settings' StripRow: 46pt covers that fade out from 78% of the width
 *   Waveform    WaveformAnimatedView: three 3pt bars in the record's tint
 *   Hero        GenericDetailTableHeader: the 240pt cover in its own light, the page title, the answer
 *               line, the meta line and the pills. The pills sit on the cover's foot and the name grows up
 *               (the founder, 2026-11-24): past its room it steps down to the section heading's size, then
 *               is cut, whole on hover and read out in full. An optional coming line sits on the cover's
 *               top edge, its room held in every state
 *   Ambient     AmbientCoverBackdrop: the cover blurred big behind a player, under two scrims
 *   WordArt     a station with no picture (CarPlayStyle phoneWordArt): its colour run into the dark at
 *               140 degrees, its name set on it
 *
 * Pictures arrive as nodes (the app's own image pipeline); links through the KitProvider. The record's
 * colour arrives as --pk-tint-text and --pk-tint-glow on any ancestor.
 */

import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Glyph, type Concept, ICON } from "./Glyph";
import { type PlayState } from "./Controls";
import { useKitLink } from "./KitProvider";
import { fromGlyph, PlayKey, type Playing } from "./PlayKey";
import { wordInitials } from "./word-initials";
import { SYSTEM } from "./system.generated";
import s from "./kit.module.css";

export function Shelf({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ol className={s.shelf} aria-label={label}>
      {children}
    </ol>
  );
}

export function Grid({ children, min = 150 }: { children: ReactNode; min?: number }) {
  return (
    <ol className={s.grid} style={{ "--min": `${min}px` } as CSSProperties}>
      {children}
    </ol>
  );
}

export type TilePlay = { state: PlayState; label: string; busy?: boolean; onClick: () => void };

/** A tile's or a station row's play disc: the one play key at the row step, its glyph the play state's. */
function Disc({ state, label, busy, onClick }: TilePlay) {
  return <PlayKey job="row" {...fromGlyph(state)} label={label} busy={busy} onPress={onClick} />;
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
  play?: TilePlay | null;
  /** "corner": the play disc keeps to the art's corner when pointed at, the art undimmed (the Mac app,
      where the rest of the picture shows the thing in the side view); else it grows into the middle */
  disc?: "corner";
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
  play,
  shape = "square",
  playing,
  onContextMenu,
  onMore,
  selected,
  onSelect,
  onOpen,
  disc,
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
      {line && <span className={s.tileLine}>{line}</span>}
      {note && <span className={s.tileNote}>{note}</span>}
    </>
  );
  return (
    <li
      className={s.tile}
      data-playing={playing || undefined}
      data-selected={selected || undefined}
      data-looks={onSelect ? "" : undefined}
      data-disc={disc}
      data-record={record || undefined}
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
          <Disc {...play} />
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

/**
 * RecordTile (design wave 5 stop 3d, board #1155; the navigator's go on stop 3b's pictures): one record in a grid or
 * a shelf, the same part in the website's grids and the Mac and Windows windows', so a change in one place is a change
 * in all (the founder, 11-20). It is the Tile's record form:
 *
 *   cover   the page's art for the record (the website's Sleeve, the window's Art over a Sleeve: a missing cover shows
 *           its name typeset, never a blank box), 2px corners (R-round), the one cover shadow and the kit's faint ring,
 *           and CoverArt's one hover lift (3px on the spring). Its keys ride up with it, growing in where they sit: the
 *           play disc (big and centred on the website, the founder's 11-06 hover-play; in its corner in the window,
 *           where a click on the picture selects), "more" in the window, and the website's Buy and Save (CoverActions,
 *           `over`) where a page offers them
 *   name    the name role (21/700, condensed, D19), its compact step (18) in the compact frames and in a one-line
 *           shelf under 560 (the founder's B, 2026-11-28): two lines at most in a grid, one in a shelf, then cut, and
 *           no empty line held (the founder, 2026-11-29)
 *   line    the meta role, the page's words for it ("ARTIST · YEAR" on the website, the artist in the window)
 *   note    why this record is here, a short sentence, when the page says
 *   here    the record you are on, on its own page's band: a short bar in its colour under the cover (CoverMark's), and
 *           not a link
 *
 * Its name takes up to two lines in a grid, the kit's or a page's, and one line in a shelf (R2-shelf.caption: "Shelves
 * cut, grids full"): a kit Shelf says so itself, a page's own shelf passes `shelf`. It holds no empty line for a longer
 * neighbour: the name and its line sit together (the founder, 2026-11-29).
 */
export function RecordTile(props: Omit<TileProps, "shape" | "count" | "record">) {
  return <Tile {...props} record />;
}

export function Waveform({ live }: { live: boolean }) {
  return (
    <span className={s.wave} data-live={live || undefined} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function TrackRow({
  art,
  number,
  title,
  line,
  length,
  playing,
  live,
  dim,
  onClick,
  plays = false,
  label,
  onContextMenu,
  onDragOut,
  onSelect,
  onPlay,
  selected,
}: {
  art?: ReactNode;
  number?: string | number;
  title: string;
  line?: string | null;
  length?: string | null;
  /** This is the song playing (live = moving, else held still). */
  playing?: boolean;
  live?: boolean;
  /** Can't play here (no preview, not on this device). */
  dim?: boolean;
  onClick?: () => void;
  /** The click plays the song (not opens it): pointed at, the shared hover-play (a plain triangle in the
   *  record's colour) takes the number's place, unless it is the one playing. A row with no number has it
   *  in the length's place at the end. Every song list counts, so it stands in one place everywhere. */
  plays?: boolean;
  label?: string;
  /** desktop: a right click opens the host's menu */
  onContextMenu?: (e: MouseEvent) => void;
  /** desktop: the row can be dragged out (songs onto a playlist): the press, for the host to follow the pointer
   *  from. Pointer events, never the browser's own drag, which the desktop app's window keeps for files from the
   *  computer and never hands the page (2026-11-21), so a drop on a playlist never landed there. */
  onDragOut?: (e: PointerEvent) => void;
  /** The Mac's rows (the founder, 2026-11-06): a click picks the row (Shift and Command for several, the
   *  host keeps the picks, kit select.ts) and only the play symbol on its number plays (`onPlay`; on the
   *  song playing, the host's pause), so a click never changes what's on. `selected` lights a picked row. */
  onSelect?: (e: MouseEvent) => void;
  onPlay?: () => void;
  selected?: boolean;
}) {
  const counted = number != null;
  if (onSelect) {
    const can = !!onPlay && !dim;
    const key = (
      <button
        type="button"
        className={s.rowPlay}
        aria-label={playing ? `Pause ${title}` : (label ?? `Play ${title}`)}
        onClick={(e) => {
          e.stopPropagation();
          onPlay?.();
        }}
      />
    );
    // the triangle sits in the cell, not the key, so it stands exactly where the number does
    const tri = can && !playing ? <PlayKey job="number" align="end" /> : null;
    return (
      <li onContextMenu={onContextMenu} onPointerDown={onDragOut} onDragStart={onDragOut ? (e) => e.preventDefault() : undefined} aria-selected={selected || false}>
        <div
          className={s.row}
          data-picks=""
          data-play-host={can && !playing ? "" : undefined}
          data-art={art ? (counted ? "counted" : "") : undefined}
          data-on={playing || undefined}
          data-dim={dim || undefined}
          data-selected={selected || undefined}
          onClick={onSelect}
          // Shift-click picks a run of rows, not the text between them
          onMouseDown={(e) => e.shiftKey && e.preventDefault()}
        >
          {(counted || !art) && (
            <span className={s.rowNum} data-over={(can && counted && !playing) || undefined}>
              {playing ? <Waveform live={!!live} /> : number}
              {counted && tri}
              {can && counted && key}
            </span>
          )}
          {art && (
            <span className={s.rowArt}>
              {art}
              {playing && !counted && (
                <span className={s.rowArtScrim}>
                  <Waveform live={!!live} />
                </span>
              )}
            </span>
          )}
          <span className={s.rowText}>
            <span className={s.rowTitle}>{title}</span>
            {line && <span className={s.rowLine}>{line}</span>}
          </span>
          {(length || (can && !counted)) && (
            <span className={s.rowLen} data-over={(can && !counted && !playing) || undefined}>
              {length}
              {!counted && tri}
              {can && !counted && key}
            </span>
          )}
        </div>
      </li>
    );
  }
  const over = !!(plays && onClick && !playing && !dim);
  const body = (
    <>
      {(counted || !art) && (
        <span className={s.rowNum} data-over={(over && counted) || undefined}>
          {playing ? <Waveform live={!!live} /> : number}
          {over && counted && <PlayKey job="number" align="end" />}
        </span>
      )}
      {art && (
        <span className={s.rowArt}>
          {art}
          {playing && !counted && (
            <span className={s.rowArtScrim}>
              <Waveform live={!!live} />
            </span>
          )}
        </span>
      )}
      <span className={s.rowText}>
        <span className={s.rowTitle}>{title}</span>
        {line && <span className={s.rowLine}>{line}</span>}
      </span>
      {(length || (over && !counted)) && (
        <span className={s.rowLen} data-over={(over && !counted) || undefined}>
          {length}
          {over && !counted && <PlayKey job="number" align="end" />}
        </span>
      )}
    </>
  );
  return (
    <li onContextMenu={onContextMenu} onPointerDown={onDragOut} onDragStart={onDragOut ? (e) => e.preventDefault() : undefined}>
      {onClick ? (
        <button type="button" className={s.row} data-art={art ? (counted ? "counted" : "") : undefined} data-on={playing || undefined} data-dim={dim || undefined} onClick={onClick} aria-label={label}>
          {body}
        </button>
      ) : (
        <span className={s.row} data-art={art ? (counted ? "counted" : "") : undefined} data-on={playing || undefined} data-dim={dim || undefined}>
          {body}
        </span>
      )}
    </li>
  );
}

/** `short`: rows at the window's song-table height (52) with a smaller cover, for songs listed beside other results
 *  (the account window's search), where the phone cell's 76 pushed the records below the fold (BUG-1114). */
export function Rows({ children, label, short }: { children: ReactNode; label?: string; short?: boolean }) {
  return (
    <ol className={s.rows} aria-label={label} data-short={short || undefined}>
      {children}
    </ol>
  );
}

export function StationRow({
  mark,
  name,
  kicker,
  description,
  href,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
  onAir,
  live,
  play,
}: {
  /** The station's mark, or null for its initials on the raised fill. */
  mark: ReactNode | null;
  name: string;
  kicker: string;
  description?: string;
  href?: string;
  /** Desktop: the row is looked into somewhere else (lit while it is), and opened on a double click. */
  selected?: boolean;
  onSelect?: (e: MouseEvent) => void;
  onOpen?: () => void;
  /** Desktop: the station's menu (a right click anywhere on the row). */
  onContextMenu?: (e: MouseEvent) => void;
  /** This station is tuned in (live = sound is coming). */
  onAir?: boolean;
  live?: boolean;
  play: TilePlay;
}) {
  const Link = useKitLink();
  const initials = name
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const body = (
    <>
      <span className={s.stMark} data-station-glass="">{mark ?? <span className={s.stInitials}>{initials}</span>}</span>
      <span className={s.stText}>
        <span className={s.stName}>{name}</span>
        <span className={s.stKicker}>{kicker}</span>
        {description && <span className={s.stDesc}>{description}</span>}
      </span>
    </>
  );
  return (
    <li className={s.station} data-on={onAir || undefined} data-selected={selected || undefined} onContextMenu={onContextMenu}>
      {href ? (
        <Link href={href} className={s.stBody}>
          {body}
        </Link>
      ) : onSelect ? (
        <button type="button" className={s.stBody} onClick={onSelect} onDoubleClick={onOpen}>
          {body}
        </button>
      ) : (
        <span className={s.stBody}>{body}</span>
      )}
      <span className={s.stEnd}>{onAir && live ? <span className={s.stWave}><Glyph name="waveform" size={ICON.row} /></span> : <Disc {...play} />}</span>
    </li>
  );
}

export function HubRow({ glyph, name, line, href, light }: { glyph: Concept; name: string; line: string; href?: string; light?: "live" | "idle" | "offline" }) {
  const Link = useKitLink();
  const body = (
    <>
      <span className={s.hubTile}>
        <Glyph name={glyph} size={ICON.control} />
        {light && <i className={s.hubLight} data-light={light} aria-hidden="true" />}
      </span>
      <span className={s.hubText}>
        <span className={s.hubName}>{name}</span>
        <span className={s.hubLine}>{line}</span>
      </span>
      {href && (
        <span className={s.hubChev} aria-hidden="true">
          <Glyph name="chevronRight" size={ICON.row} />
        </span>
      )}
    </>
  );
  return <li>{href ? <Link href={href} className={s.hub}>{body}</Link> : <span className={s.hub}>{body}</span>}</li>;
}

export function StripRow({ covers, label }: { covers: Array<{ key: string; art: ReactNode; href?: string; title: string }>; label: string }) {
  const Link = useKitLink();
  return (
    <ol className={s.strip} aria-label={label}>
      {covers.map((c) => (
        <li key={c.key}>
          {c.href ? (
            <Link href={c.href} className={s.stripCover} title={c.title}>
              {c.art}
            </Link>
          ) : (
            <span className={s.stripCover} title={c.title}>
              {c.art}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Room left on a fit, so the last line's foot isn't clipped by rounding. */
const FIT_SLACK = 1;
/** Lines a name has with the cover on top before it steps down (E-record-head: room for three lines; tokens.json hold). */
const STACKED_LINES = SYSTEM.hold.stackedLines;

/**
 * Fits a record's name to its room (E-record-head: the founder's "grows up", 2026-11-24, and "we should always print it
 * in full", 2026-11-27): the name keeps its size while it fits above the artist line, and steps down to the section
 * heading's size, its floor, when it doesn't. Past the floor it keeps every word: it wraps for as many lines as it
 * needs and the head grows (`data-grow`), never cut on its own page. The room is the Hero's: beside the cover, the
 * cover's height less the coming line's held room and everything under the name; with the cover on top, three lines
 * (a planned head's name zone holds them).
 */
function useFitName(name: { current: HTMLElement | null }, words: unknown): { step: boolean; grow: boolean } {
  const [fit, setFit] = useState<{ step: boolean; grow: boolean }>({ step: false, grow: false });
  useLayoutEffect(() => {
    const el = name.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const measure = () => {
      // start from the full size, in the cover's room
      el.removeAttribute("data-step");
      el.removeAttribute("data-grow");
      const col = el.parentElement!;
      const cover = col.parentElement?.querySelector('[data-anchor="cover"]');
      // beside the cover, or under it (a narrow window puts the cover on top)
      const beside = !cover || col.getBoundingClientRect().left >= cover.getBoundingClientRect().right - 1;
      const zone = () => getComputedStyle(el).flexShrink === "0";
      const room = () => {
        // a name zone of its own (a planned head with the cover on top)
        if (zone()) return el.clientHeight;
        // the cover on top: three lines at the name's size
        if (!beside) return (parseFloat(getComputedStyle(el).lineHeight) || 1) * STACKED_LINES;
        // beside the cover: what the column leaves between the coming line (or the cover's top) and the artist
        const prev = el.previousElementSibling;
        const next = el.nextElementSibling;
        const top = prev ? prev.getBoundingClientRect().bottom : col.getBoundingClientRect().top;
        const foot = next ? next.getBoundingClientRect().top - parseFloat(getComputedStyle(next).marginTop || "0") : col.getBoundingClientRect().bottom;
        return foot - top;
      };
      // the name's own height, its lines at their line height, as if it had all the room it wanted
      const natural = () => {
        el.style.setProperty("height", "auto");
        el.style.setProperty("flex", "none");
        const h = el.offsetHeight;
        el.style.removeProperty("height");
        el.style.removeProperty("flex");
        return h;
      };
      let step = false;
      let grow = false;
      const space = room();
      if (natural() > space + FIT_SLACK) {
        step = true;
        el.setAttribute("data-step", "");
        // at the floor, three lines with the cover on top are three of the smaller lines
        const now = beside || zone() ? space : room();
        if (natural() > now + FIT_SLACK) {
          grow = true;
          el.setAttribute("data-grow", "");
        }
      }
      setFit((f) => (f.step === step && f.grow === grow ? f : { step, grow }));
    };
    measure();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    if (el.parentElement) ro.observe(el.parentElement);
    // the type face arriving late re-measures the name in it
    void document.fonts?.ready.then(() => requestAnimationFrame(measure));
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [name, words]);
  return fit;
}

export function Hero({
  art,
  title,
  name,
  answer,
  meta,
  kind = "album",
  peek,
  line,
  children,
}: {
  art: ReactNode;
  /** The name; a page that edits it in place passes its field here. */
  title: ReactNode;
  /** The name as plain words, when `title` isn't (a link, a field): what the name's fit measures by. */
  name?: string;
  answer?: ReactNode;
  /** The facts line: words, or a held place for them while they're on their way. */
  meta?: ReactNode;
  /** Albums take 3pt corners, playlists 5, stations 4. */
  kind?: "album" | "playlist" | "station";
  /** Something tucked behind the cover and showing past its edge (a disc in its sleeve); placed by
      its own class against the cover's box, which doesn't clip it. */
  peek?: ReactNode;
  /** The coming line (the founder's "top line", 2026-11-24): one line on the cover's top edge for a passing
      note or link. Give it on a page whose notes come and go, null when there's none right now: its room is
      held either way, so the name never re-fits as a note comes and goes. Left out, there's no line. */
  line?: ReactNode;
  /** The pills. */
  children?: ReactNode;
}) {
  const nameRef = useRef<HTMLHeadingElement>(null);
  const words = name ?? (typeof title === "string" ? title : undefined);
  useFitName(nameRef, `${words ?? ""}|${line === undefined ? "" : "line"}`);
  const hasLine = line !== undefined;
  return (
    <header className={s.hero} data-line={hasLine || undefined}>
      {peek ? (
        <span className={s.heroStage} data-anchor="cover">
          {peek}
          <span className={s.heroArt} data-kind={kind}>
            {art}
          </span>
        </span>
      ) : (
        <span className={s.heroArt} data-kind={kind} data-anchor="cover">
          {art}
        </span>
      )}
      <span className={s.heroText}>
        {hasLine && (
          <span className={s.heroLine} data-anchor="line">
            {line}
          </span>
        )}
        <h1 ref={nameRef} className={s.heroTitle} data-anchor="name">
          {title}
        </h1>
        {answer && (
          <span className={s.heroAnswer} data-anchor="artist" title={typeof answer === "string" ? answer : undefined}>
            {answer}
          </span>
        )}
        {meta && (
          <span className={s.heroMeta} data-anchor="facts">
            {meta}
          </span>
        )}
        {children && (
          <span className={s.heroPills} data-anchor="keys">
            {children}
          </span>
        )}
      </span>
    </header>
  );
}

/**
 * The one wash behind a record (tokens.json wash: the iPhone Now Playing's AmbientCoverBackdrop, which the founder called
 * right on 2026-11-29), for the window's player and every card that's lit by its record (the website's CoverGlass draws
 * through it). Three layers inside the host's corners: the room (the record's colour at one steady strength, read from
 * --wash-room on the host), the light (`light`: the cover drawn tiny and already blurred, the app's coverTiny, stretched
 * past the host, a touch stronger while it plays) and the glass (the frame's sunken paper, thinnest by the cover).
 * `ramp` "down" for a picture above its words (the player), "across" for a picture at a card's start.
 */
export function Ambient({ light, playing, ramp = "down" }: { light: string | null; playing: boolean; ramp?: "down" | "across" }) {
  return (
    <span className={s.ambient} data-wash="" data-playing={playing || undefined} data-ramp={ramp} aria-hidden="true">
      {/* the light: decorative, drawn from the cover itself */}
      {light ? <img className={s.ambientLight} src={light} alt="" /> : null}
      <span className={s.ambientGlass} />
    </span>
  );
}

/** The now-playing card's one key: what it does, and the state the card's record is in. */
export type CardFramePlay = { state: Playing; label: string; busy?: boolean; onPress: () => void };

/**
 * The now-playing card (the now-playing round; CardFrame's job, #1266, un-parked for it): "this is what you were
 * playing", Home's Resume and Deep dive in the windows (the phones draw the same card from nowplaying/spec.md). The
 * founder's pick of 2026-11-29, Beside: "Beside is better", with the key on the card's right ("There's so much room on
 * the righthand side - I think we can keep it there on all sizes"; "the play button being on the bottom right of the
 * album cover ain't it") and no song line ("adding the song name on the header - it's just messy feeling"):
 *   - the record's own wash behind the whole card (Ambient; `room` and `light` from the app's read of the cover);
 *   - the cover at the card's start, settling in once on the kit's spring (never a fade);
 *   - the record's name in the page-title role, never cut: it wraps and grows up the card;
 *   - the artist in the record's ink (`ink`), the italic serif, as the player draws it;
 *   - a quiet progress line while it plays (`progress`, 0 to 1);
 *   - one key, the card disc, on the card's right, centred on its height.
 * No label over the name (the section head says Resume). With motion off it holds still.
 */
/**
 * The now-playing card's words never pass the cover's top or foot, and its name is never cut: measured at the name's own
 * role, a block taller than the cover, or a word wider than the words' room, steps the name down a role at a time
 * (data-step), to the section heading's size, its floor: the record head's rule for a name past its room
 * (E-record-head). At the floor a word may break (data-floor); past it the name keeps every line it needs and the card
 * grows, its cover and disc centred on the grown block (data-grow on the name, the record head's own mark: the
 * navigator, round 1129, on the founder's "we should always print it in full"). Measured again when the card's width or
 * the name changes, and once the fonts are in.
 */
function useNowNameFit(card: { current: HTMLElement | null }, title: string, size: string | undefined) {
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const floor = size === "big" ? 3 : 2;
    let width = -1;
    const fit = () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      const words = el.querySelector<HTMLElement>(`.${s.nowWords}`);
      const cover = el.querySelector<HTMLElement>(`.${s.nowCover}`);
      const name = el.querySelector<HTMLElement>(`.${s.nowName}`);
      delete el.dataset.step;
      delete el.dataset.floor;
      name?.removeAttribute("data-grow");
      if (!words || !cover || !name) return;
      const past = () => words.offsetHeight > cover.offsetHeight || name.scrollWidth > name.clientWidth + 1;
      for (let step = 1; step <= floor && past(); step++) el.dataset.step = String(step);
      if (el.dataset.step === String(floor)) el.dataset.floor = "";
      if (words.offsetHeight > cover.offsetHeight) name.setAttribute("data-grow", "");
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    void document.fonts?.ready.then(() => {
      width = -1;
      fit();
    });
    return () => watch.disconnect();
  }, [card, title, size]);
}

export function CardFrame({
  size = "wide",
  art,
  light,
  room,
  ink,
  title,
  by,
  progress = null,
  href,
  onLook,
  play,
  onContextMenu,
}: {
  /** wide: Resume, leading Home; big: Deep dive's, a row of its own */
  size?: "wide" | "big";
  art: ReactNode;
  light: string | null;
  room?: string;
  ink?: string;
  title: string;
  by?: string;
  progress?: number | null;
  href: string;
  /** a press on the cover: the host shows the record beside (the windows' single-click rule); without it the cover opens it */
  onLook?: (e: MouseEvent) => void;
  play: CardFramePlay;
  onContextMenu?: (e: MouseEvent) => void;
}) {
  const Link = useKitLink();
  const playing = play.state === "playing";
  const at = progress == null ? null : Math.min(1, Math.max(0, progress));
  const card = useRef<HTMLElement>(null);
  useNowNameFit(card, title, size);
  return (
    <article
      ref={card}
      className={s.nowCard}
      data-size={size}
      data-playing={playing || undefined}
      style={{ "--wash-room": room, "--now-ink": ink } as CSSProperties}
      onContextMenu={onContextMenu}
    >
      <Ambient light={light} playing={playing} ramp="across" />
      <Link className={s.nowCover} href={href} aria-label={title} onClick={onLook}>
        {art}
      </Link>
      <div className={s.nowWords}>
        <Link className={s.nowName} href={href}>
          {title}
        </Link>
        {by ? <span className={s.nowBy}>{by}</span> : null}
        {at != null ? (
          <span className={s.nowTrack} role="progressbar" aria-label="Played" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)}>
            <span className={s.nowPlayed} style={{ "--now-at": at } as CSSProperties} />
          </span>
        ) : null}
      </div>
      <span className={s.nowKey}>
        <PlayKey job="card" state={play.state} label={play.label} busy={play.busy} onPress={play.onPress} />
      </span>
    </article>
  );
}

export function WordArt({ name, accent }: { name: string; accent: string }) {
  return (
    <span className={s.wordArt} style={{ "--word": accent } as CSSProperties}>
      {/* in a tile too small to read a name (kit.module.css), the full name hides and the initials show */}
      <span className={s.wordFull}>{name}</span>
      <span className={s.wordInitials} aria-hidden="true">
        {wordInitials(name)}
      </span>
    </span>
  );
}
