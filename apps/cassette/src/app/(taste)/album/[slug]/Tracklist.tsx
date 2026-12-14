"use client";

/**
 * The tracklist with its previews beside it, YouTube's shape (the September page, founder 2026-09-14):
 * the numbered list on the left, a "Preview the album" up-next pane on the right in track order, the
 * two columns one height, the pane scrolling inside itself. Every song plays in the shared dock: the one
 * you click, then the rest of the record. The docked song shows the shared playing bars (orange and
 * moving only while it plays); pointing at a song shows the play glyph. No per-row dots; a song without
 * a preview is plain text.
 * Five songs or fewer: one column, the list and then the previews as a row of tiles (September's rule).
 * Copied from preview/hobby/[slug]/HobbyBackCover.tsx:43-129, with the shared dock in place of its own.
 *
 * A song a claimed artist uploaded their own music video for (`videoUrl`) plays that video ahead of YouTube: its
 * row opens the video under the song (one at a time, the dock pauses while it plays), and the song's YouTube
 * tile leaves the preview pane (BUG-539). Only on the website (`share`): the apps carry no inline video.
 *
 * While the player is the panel down the right of a wide window, the previews become that panel (the
 * founder, 2026-10-26: "the 'preview on youtube' thumbnails effectively BECOMES the right rail"): the pane
 * is portalled under the video (useRailSlot) and the list here has the column to itself, so there is only
 * ever one list of previews on screen.
 *
 * On the website every song carries the same two keys a cover does (the founder, 2026-11-26: "Now do song rows the
 * same way"), CoverActions' row form at the end of its leader, just before its length: Buy, the song first as a
 * download and then this record's stores (lib/song-buy.ts), and Save, the song itself. Pointed at, the whole row lies on the wash, the leader steps aside and the keys grow in where
 * it ran, in room the leader always keeps, so the title and the length never move.
 */

import { Fragment, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Bars } from "@/app/_taste/Bars";
import { Bone, SectionHead } from "@discovery/cassette-kit";
import k from "@/app/_taste/taste.module.css";
import { fmtTime } from "@/app/(taste)/_kit/format";
import type { Playable } from "@/app/_taste/play";
import { usePlayer, useRailSlot, useRailSlotIfFramed } from "@/app/_taste/player";
import { ShareSong } from "@/app/_taste/ShareSong";
import { CoverActions } from "@/app/_taste/CoverActions";
import { useSavedTracks } from "@/app/_taste/saved-tracks";
import { songBuy } from "@/lib/song-buy";
import { Picture } from "@discovery/cassette-kit/picture";
import { picture } from "@/lib/images/picture";
import { previewPane } from "./shape";
import type { AlbumPage, AlbumTrack } from "./types";
import a from "./album.module.css";
import { PlayKey } from "@discovery/cassette-kit";

/** YouTube's own still for the upload; if YouTube gives none, the record's cover, whole, with nothing over it. */
function Thumb({ x, over = false }: { x: Playable; over?: boolean }) {
  const [fail, setFail] = useState(false);
  const [gone, setGone] = useState(false);
  return (
    <span className={a.thumb} data-fail={fail || undefined}>
      {!fail ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://i.ytimg.com/vi/${x.videoId}/mqdefault.jpg`} alt="" width={120} height={68} loading="lazy" onError={() => setFail(true)} />
      ) : x.cover && !gone ? (
        // the cover whole in the 16:9 tile (168px wide and up), so as wide as the tile is tall
        <Picture {...picture(x.cover, "cover")} sizes="170px" alt="" width={120} height={68} onError={() => setGone(true)} />
      ) : null}
      {x.seconds ? <span className={a.dur}>{fmtTime(x.seconds)}</span> : null}
      {over && <PlayKey job="over" />}
    </span>
  );
}

export function Tracklist({ p, share = true }: { p: AlbumPage; share?: boolean }) {
  const { track, status, playList, toggle, isCurrent } = usePlayer();
  const paneRef = useRef<HTMLUListElement>(null);
  const slot = useRailSlot();
  const [watching, setWatching] = useState<number | null>(null);
  // anything the dock starts to play closes the video, so one thing plays at a time
  useEffect(() => {
    if (status === "playing") setWatching(null);
  }, [status]);
  // which songs the person saved, asked once the page is up (the page is drawn the same for everyone)
  const saved = useSavedTracks(
    p.tracks.map((t) => t.id),
    share,
  );

  // the queue moved on: the pane scrolls itself (never the page) so the docked song is in view
  const docked = track?.trackId;
  useEffect(() => {
    const pane = paneRef.current;
    if (!pane || docked == null) return;
    const el = pane.querySelector<HTMLElement>(`[data-id="${docked}"]`);
    if (!el) return;
    if (pane.scrollWidth > pane.clientWidth + 1) {
      if (el.offsetLeft < pane.scrollLeft || el.offsetLeft + el.offsetWidth > pane.scrollLeft + pane.clientWidth)
        pane.scrollTo({ left: el.offsetLeft - 20, behavior: "smooth" });
    } else if (pane.scrollHeight > pane.clientHeight + 1) {
      if (el.offsetTop < pane.scrollTop || el.offsetTop + el.offsetHeight > pane.scrollTop + pane.clientHeight)
        pane.scrollTo({ top: el.offsetTop - 8, behavior: "smooth" });
    }
  }, [docked]);

  return <TracklistView p={p} share={share} live={{ status, playList, toggle, isCurrent, slot, saved, watching, setWatching, paneRef }} />;
}

/** What the tracklist reads from the player, the rail and the person's saves (Tracklist), handed to the view. */
type Live = Pick<ReturnType<typeof usePlayer>, "status" | "playList" | "toggle" | "isCurrent"> & {
  slot: HTMLElement | null;
  saved: Set<number> | null | undefined;
  watching: number | null;
  setWatching: (id: number | null) => void;
  paneRef: RefObject<HTMLUListElement | null>;
};

// a waiting song's title widths, so the rows read as a list of songs and not a ruled pad
const WAITING_TITLES = [62, 48, 74, 55, 68, 41, 58, 71];

/** A song's row as it reads: its number (with the mark over it), its title and its length. Given no song (inside the
 *  kit's Waiting), each is a bone in its own slot. */
// bones: own slots (with no song, its number, title and length each a bone in its slot)
function SongFace({ t, i = 0, mark, words }: { t?: AlbumTrack; i?: number; mark?: ReactNode; words?: string[] }) {
  return (
    <>
      <span className={a.n}>
        {t ? (
          <>
            <b>{t.n}</b>
            {mark}
          </>
        ) : (
          <Bone shape="text" w="1.2em" />
        )}
      </span>
      <span className={a.t}>
        {/* the title's own line, which carries the leader to the length on a wide page */}
        <span className={a.tLine}>
          {t ? (
            <>
              <span>{t.title}</span>
              {t.featured.length > 0 && <span className={a.feat}> feat. {t.featured.join(", ")}</span>}
            </>
          ) : (
            <Bone shape="text" w={`${WAITING_TITLES[i % WAITING_TITLES.length]}%`} />
          )}
        </span>
        {words && <span className={a.songWords}>{words.join(" · ")}</span>}
      </span>
      <span className={a.len}>{t ? fmtTime(t.seconds) : <Bone shape="text" w="2.6em" />}</span>
    </>
  );
}

/** A preview as it reads: its number (listed as a row), YouTube's still and its title. Given no preview (inside the
 *  kit's Waiting), each a bone in its own slot. */
// bones: own slots (with no preview, its number, its still and its title each a bone in its slot)
function PreviewFace({ x, n, rowed = false, cur = false, status, over = false }: { x?: Playable; n?: ReactNode; rowed?: boolean; cur?: boolean; status?: string; over?: boolean }) {
  return (
    <>
      {rowed && (
        <span className={a.n}>
          {x ? (
            <>
              <b>{n}</b>
              {cur ? <Bars live={status === "playing"} className={a.nMark} /> : <PlayKey job="number" />}
            </>
          ) : (
            <Bone shape="text" w="1.2em" />
          )}
        </span>
      )}
      {x ? (
        <Thumb x={x} over={over} />
      ) : (
        <span className={a.thumb} data-waiting="">
          <Bone shape="fill" />
        </span>
      )}
      <span className={a.pvTitle}>
        {x ? (
          <>
            {cur && <Bars live={status === "playing"} className={a.pvBars} />}
            {x.title}
          </>
        ) : (
          <Bone shape="text" w="70%" />
        )}
      </span>
    </>
  );
}

/**
 * The tracklist as it is drawn (round skeletons 2, 2026-12-09). Tracklist reads the player, the rail and the person's
 * saved songs and hands them here; nothing here reads them, so a state plan draws it. Given a record, its songs. Given
 * none (inside the kit's Waiting, the record page's loading.tsx), its waiting form: the same section, head, column and
 * list, `rows` rows, each the row itself (its share key's column held, its keys yet to come) with its number, title and
 * length as bones, so the songs arrive where their rows stood.
 */
export function TracklistView(
  props: { p: AlbumPage; share?: boolean; live: Live } | { p?: undefined; share?: boolean; rows?: number; slot?: HTMLElement | null },
) {
  const { p } = props;
  const share = props.share ?? true;
  const live = "live" in props ? props.live : null;
  // the artist's own videos win: those songs have no YouTube tile in the pane, and the dock steps aside for them
  const ownVideo = new Map(p ? p.tracks.flatMap((t) => (share && t.videoUrl ? [[t.id, t.videoUrl] as const] : [])) : []);
  const count = p ? p.tracks.length : "rows" in props ? (props.rows ?? 8) : 8;
  // waiting, a preview for each song (the record page leads with Preview album, its Opener waiting says so too): their
  // place is held where the page will put them, so a record with its previews lands without a jump
  const pane: Array<{ x: Playable | null; idx: number }> = p ? previewPane(p.playables, ownVideo) : Array.from({ length: count }, (_, idx) => ({ x: null, idx }));
  const hasPane = pane.length > 0;
  const slot = live ? live.slot : "slot" in props ? (props.slot ?? null) : null;
  // the previews are the player's panel: the list has the page's column to itself, in one column
  const inRail = hasPane && !!slot;
  const stacked = hasPane && !inRail && count <= 5;
  const cols = !inRail && ((!hasPane && count >= 8 && !!p) || (hasPane && !stacked && count >= 21));

  const row = (t: AlbumTrack | null, n: number) => {
    const i = t && p ? p.playables.findIndex((x) => x.trackId === t.id) : -1;
    const own = t ? (ownVideo.get(t.id) ?? null) : null;
    const open = own != null && live?.watching === t?.id;
    const cur = !!t && !!live?.isCurrent(t.id);
    const status = live?.status;
    const face = t ? (
      <SongFace
        t={t}
        // the docked song's bars; any other row with a preview, the kit's one hover-play on its number
        mark={cur ? <Bars live={status === "playing"} className={a.nMark} /> : (i >= 0 || own != null) && <PlayKey job="number" />}
        words={p?.songWords[String(t.id)]}
      />
    ) : (
      <SongFace i={n} />
    );
    const rowEl =
      t && live && own != null ? (
        <button
          type="button"
          className={a.row}
          aria-pressed={open}
          aria-label={open ? `Close the ${t.title} music video` : `Watch the ${t.title} music video`}
          onClick={() => {
            // the dock pauses while the artist's own video plays
            if (!open && status === "playing") live.toggle();
            live.setWatching(open ? null : t.id);
          }}
        >
          {face}
        </button>
      ) : t && p && live && i >= 0 ? (
        <button
          type="button"
          className={a.row}
          data-status={cur ? status : undefined}
          aria-pressed={cur}
          aria-label={cur && status === "playing" ? `Pause ${t.title}` : `Play ${t.title}`}
          onClick={() => (cur ? live.toggle() : live.playList(p.playables, i))}
        >
          {face}
        </button>
      ) : (
        <div className={a.row}>{face}</div>
      );
    return (
      <li key={t?.id ?? `waiting-${n}`} className={share ? a.item : undefined} data-row-host={share ? "" : undefined}>
        {/* on the website the row and its keys share one cell, the keys at the end of the leader, before the length;
            beside them, never inside the row's button, the share key (a song with no video says so before sending) */}
        {share ? (
          <span className={a.rowCell}>
            {rowEl}
            {t && p && (
              <span className={a.rowKeys}>
                <CoverActions
                  form="row"
                  track={{
                    id: t.id,
                    title: t.title,
                    buy: songBuy({ artist: p.artist, title: t.title, apple: true }),
                    record: { slug: p.slug, title: p.title, buy: p.buy },
                  }}
                  saved={!!live?.saved?.has(t.id)}
                />
              </span>
            )}
          </span>
        ) : (
          rowEl
        )}
        {/* the share key's column, held while it waits (the key draws faintly, as it does until pointed at) */}
        {share && <ShareSong albumSlug={p?.slug ?? ""} trackId={t?.id ?? 0} title={t?.title ?? ""} hasVideo={!!t && i >= 0} className={a.share} />}
        {open && own && t && (
          <div className={a.ownVideo}>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video key={own} src={own} controls autoPlay playsInline preload="metadata" aria-label={`${t.title}, the artist's music video`} />
          </div>
        )}
      </li>
    );
  };

  // disc groups in order; heads only on a genuinely multi-disc record. Waiting, one disc of `count` rows.
  const groups: Array<{ disc: number; tracks: Array<AlbumTrack | null> }> = [];
  for (const t of p ? p.tracks : Array.from({ length: count }, () => null)) {
    const g = groups[groups.length - 1];
    const disc = t?.disc ?? 1;
    if (g && g.disc === disc) g.tracks.push(t);
    else groups.push({ disc, tracks: [t] });
  }
  const list = groups.map((g) => (
    <Fragment key={g.disc}>
      {p?.multiDisc && <h3 className={a.disc}>Disc {g.disc}</h3>}
      <ol className={a.list} data-cols={cols || undefined}>
        {g.tracks.map((t, n) => row(t, n))}
      </ol>
    </Fragment>
  ));

  // a preview listed as a row carries its song's number, as every song list does: the kit's hover-play over
  // the number, the playing bars in its place; laid out as tiles, the still keeps the big disc
  const numberOf = new Map(p ? p.tracks.map((t) => [t.id, t.n]) : []);
  const item = (x: Playable | null, idx: number, rowed = false) => {
    if (!x)
      return (
        <li key={`waiting-${idx}`}>
          <span className={a.pv} data-n={rowed || undefined}>
            <PreviewFace n={idx + 1} rowed={rowed} />
          </span>
        </li>
      );
    const cur = !!live?.isCurrent(x.trackId);
    const status = live?.status;
    return (
      <li key={x.trackId} data-id={x.trackId}>
        <button
          type="button"
          className={a.pv}
          data-n={rowed || undefined}
          data-status={cur ? status : undefined}
          aria-pressed={cur}
          aria-label={cur && status === "playing" ? `Pause ${x.title}` : `Play ${x.title}`}
          onClick={() => (cur ? live?.toggle() : p && live?.playList(p.playables, idx))}
        >
          <PreviewFace x={x} n={numberOf.get(x.trackId) ?? idx + 1} rowed={rowed} cur={cur} status={status} over={!cur && !rowed} />
        </button>
      </li>
    );
  };
  const rows = (x: Playable | null, idx: number) => item(x, idx, true);

  return (
    <section id="songs" className={`${k.own} ${a.section}`} aria-labelledby="songs-head" data-anchor="songs">
      <div className={k.wrap}>
        <SectionHead id="songs-head">
          Tracklist
        </SectionHead>
        {stacked ? (
          <div className={a.tlStack}>
            <div className={a.listCol}>{list}</div>
            <div>
              <p className={a.paneHead}>Preview the album</p>
              <ul ref={live?.paneRef} className={a.tiles}>
                {pane.map(({ x, idx }) => item(x, idx))}
              </ul>
            </div>
          </div>
        ) : inRail && slot ? (
          <div className={a.tl} data-solo="">
            <div className={a.listCol}>{list}</div>
            {createPortal(
              <div className={a.railPane}>
                <p className={a.paneHead}>Preview the album</p>
                <ul ref={live?.paneRef} className={a.pane}>
                  {pane.map(({ x, idx }) => rows(x, idx))}
                </ul>
              </div>,
              slot,
            )}
          </div>
        ) : (
          <div className={a.tl} data-solo={!hasPane || undefined}>
            <div className={a.listCol}>{list}</div>
            {hasPane && (
              <div className={a.paneCol}>
                {/* the pane's content sits inside its column, so the row is sized by the list alone */}
                <div className={a.paneIn}>
                  <p className={a.paneHead}>Preview the album</p>
                  <ul ref={live?.paneRef} className={a.pane}>
                    {pane.map(({ x, idx }) => rows(x, idx))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The tracklist while the record is read (AlbumWaiting, the record page's loading.tsx, inside the kit's Waiting): its
 * view waiting, its previews' place held where the page will put them: beside the list, above it on a phone, or the
 * player's rail when the player is the panel down the right of a wide window (the rail's slot, read only where the
 * player's frame is), as Tracklist does.
 */
export function TracklistWaits() {
  // read only where the player's frame is (hub mode draws without it): outside it the previews stay in the page
  const slot = useRailSlotIfFramed();
  return <TracklistView slot={slot} />;
}
