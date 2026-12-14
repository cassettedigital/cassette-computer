"use client";

/**
 * TrackRow, TrackRowCell: 76pt (52pt in a record's own tracklist), 48pt art (or the track number), title, a line, the
 * length; the playing song shows the waveform; no lines between rows. Its rules share Rows' sheet (.rows .row).
 * 
 * Pictures arrive as nodes (the app's own image pipeline); links through the KitProvider. The record's colour arrives
 *  * as --pk-tint-text and --pk-tint-glow on any ancestor.
 *
 * Its rules are its own sheet's (rows.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { MouseEvent, PointerEvent, ReactNode } from "react";
import { PlayKey } from "./PlayKey";
import { Waveform } from "./Waveform";
import s from "./rows.module.css";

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
