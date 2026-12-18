"use client";

/**
 * Records as a grid of covers, each the kit's RecordTile (design wave 5 stop 3d: one record tile in the website's grids
 * and the windows'): the cover's one shadow, its one hover lift and 2px corners, the record with no cover typeset in its
 * sleeve, the name on the name role, then "ARTIST · YEAR" or a line the page chooses, and, when the page says why a
 * record is here, that in the caption type. Every cover is a door to its album page. Two columns on a phone, three
 * from 560, four from 760, six from 1100. With `wholeRows` (a curated row) it never ends on a short row: at each count
 * it shows the most that fill whole rows; `rows` caps it at that many rows (a shelf of one or two). Search's name
 * results show every record; a search read's Records and Picks are chosen, so they keep whole rows (12-16).
 * A record can carry a figure (`stat`, a station's plays of it this month), shown over its cover only while it is
 * pointed at: the number large over a dimmed cover, its word under it (the founder, 2026-11-16).
 * A record can carry its own actions (`actions`, CoverActions.tsx: Buy and Save) over the foot of its cover while it's
 * pointed at or focused, under the figure when it has one (growth plan, 2026-11-25: "put it on top of the album on
 * hover"); outside the cover's link, never moving the grid, riding the cover's lift with it.
 * A record whose catalog id the page holds (`album`) carries the play key on its cover (the kit's TilePlay, as Discover's
 * shelves do): its Preview album (hear-record.ts), and while it plays, pause and resume.
 */

import type { ReactNode } from "react";
import { KitProvider, RecordTile as Tile, TileWaiting, tokens as kit, type TilePlay } from "@discovery/cassette-kit";
import { useHearRecord } from "./hear-record";
import { usePlayerMaybe } from "./player";
import { SiteLink } from "./kit-link";
import { Sleeve } from "./Sleeve";
import { albumHref } from "./links";
import { fullRows } from "./rows";
import { RECORD_TILE } from "./frame-sizes";
import r from "./records.module.css";

export type RecordTile = {
  slug: string;
  title: string;
  cover: string | null;
  /** the caption's second line, usually "ARTIST · YEAR" */
  meta?: string;
  /** a short sentence under the caption: why this record is here */
  note?: string;
  /** a figure shown over the cover while it's pointed at (a station's plays of it this month): the number
      large, its word small under it. Said aloud after the caption. */
  stat?: { value: string; word: string };
  /** its own actions, floating over the cover's foot while it's pointed at (CoverActions) */
  actions?: ReactNode;
  /** its catalog id, where the page holds it: its cover carries the play key, its Preview album */
  album?: number;
};

export function RecordGrid({
  records,
  priority = 0,
  wholeRows = false,
  rows,
  waiting,
}: {
  records?: RecordTile[];
  /** how many covers load first */
  priority?: number;
  /** show only whole rows at each column count */
  wholeRows?: boolean;
  /** at most this many rows at each column count (whole rows) */
  rows?: number;
  /** Its waiting form (inside the kit's Waiting, round skeletons): this many of the grid's own tiles, each its cover,
      name and line as bones (the kit's TileWaiting), so the records arrive where their tiles stood. */
  waiting?: number;
}) {
  const player = usePlayerMaybe();
  const { asking, preview } = useHearRecord();
  const n = waiting ?? records?.length ?? 0;
  const at = (c: number) => (rows ? Math.min(fullRows(n, c), c * rows) : wholeRows ? fullRows(n, c) : n);
  const cut = { 2: at(2), 3: at(3), 4: at(4), 6: at(6) };
  const pastAt = (i: number) => [2, 3, 4, 6].filter((c) => i >= cut[c as 2 | 3 | 4 | 6]);
  if (waiting) {
    // the grid's own whole rows, cut at each column count as its records will be
    return (
      <ul className={`${r.grid} ${kit.kit} ${kit.follow}`}>
        {Array.from({ length: waiting }, (_, i) => (
          <TileWaiting key={i} n={i} cut={pastAt(i)} />
        ))}
      </ul>
    );
  }
  if (!records) return null;
  const docked = player?.track ?? null;
  // the record's play key: its Preview album; while a song of it is docked from its own press (no lane), pause and resume
  const playOf = (rec: RecordTile): { play: TilePlay | null; lit: boolean } => {
    const lit = !!docked && docked.albumSlug === rec.slug;
    if (!player || rec.album == null) return { play: null, lit };
    const album = rec.album;
    const whole = lit && !player.lane;
    return {
      lit,
      play: {
        state: whole && player.status === "playing" ? "pause" : "play",
        busy: asking === album || (whole && player.status === "loading"),
        label: !whole || player.status === "loading" ? `Preview album, ${rec.title}` : player.status === "paused" ? `Resume ${rec.title}` : `Pause ${rec.title}`,
        onClick: () => (whole ? player.toggle() : void preview(album, null)),
      },
    };
  };
  return (
    <KitProvider link={SiteLink}>
      <ul className={`${r.grid} ${kit.kit} ${kit.follow}`}>
        {records.map((rec, i) => {
          const { play, lit } = playOf(rec);
          return (
          <Tile
            key={rec.slug}
            art={<Art rec={rec} eager={i < priority} />}
            title={rec.title}
            line={rec.meta}
            note={rec.note}
            say={rec.stat ? `${rec.stat.value} ${rec.stat.word}` : undefined}
            href={albumHref(rec.slug)}
            over={rec.actions}
            play={play}
            playing={rec.album != null && lit}
            cut={pastAt(i)}
          />
          );
        })}
      </ul>
    </KitProvider>
  );
}

/** A record's art in its tile: its sleeve (the cover, else its name typeset), and its figure over it when it has one. */
function Art({ rec, eager }: { rec: RecordTile; eager: boolean }) {
  return (
    <>
      <Sleeve src={rec.cover} title={rec.title} sizes={RECORD_TILE} loading={eager ? "eager" : "lazy"} />
      {rec.stat ? (
        <span className={r.stat} aria-hidden="true">
          <span className={r.statValue}>{rec.stat.value}</span>
          <span className={r.statWord}>{rec.stat.word}</span>
        </span>
      ) : null}
    </>
  );
}
