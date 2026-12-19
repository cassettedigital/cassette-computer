"use client";

/**
 * The page frame's player, wired: the shared Dock fed by the one player. On a window 1100 wide or more it
 * is the rail, a panel down the right: the page steps aside for it (the root's [data-rail], whose padding
 * is the rail's width), so the page re-lays itself at its narrower width, and under the video goes the
 * page's own list (useRailSlot: the album page's previews, which become the rail) or, on a page that brings
 * none, what plays next. Narrower, it is pinned along the top, the video the full width, and the page
 * starts below it (its measured height written to the root as --top-dock-h, with [data-topdock]). It
 * mounts on the first play and stays mounted while anything is docked, so the iframe lives across songs
 * and across pages; when the player stops it slides back out before it goes. Both ways the page holds what
 * was pressed at its height while it steps aside (hold-in-place.ts: the founder, 2026-12-14, "Do you think it's
 * possible the song they had highlighted could stay at the exact same vertical positioning the entire time?").
 * Between songs on a shared song's visit it names the next song beside the video, with a countdown (DockUpNext). On a wide window a shared song arrives here before anything plays (the Cue,
 * set by the album page's Arrival): the rail opens on it, and its Play turns it into the player in place.
 *
 * The playing song carries the same Buy and Save as a song row, in sight before its share key, in the rail and along
 * the top of a narrower window (the founder, 2026-11-27: "ensure we have buy on the right rail", then "add buy to the
 * top player on narrow windows too"): Buy sells the song first, then its whole record, whose stores are asked for a
 * moment after the song starts (CoverActions, BuyMenu). A phone's bar has no room for them; its rows carry Save.
 */

import Link from "next/link";
import { cloneElement, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { Dock, DockCue, DockExpand, DockKey, DockUpNext } from "./Dock";
import { albumHref, artistHref } from "./links";
import { Bars } from "./Bars";
import { accentVars, useCoverAccent } from "./colour";
import { usePlayer, useCue, useFrameHooks, useRailHost, type PlayerState } from "./player";
import { holdInPlace, notePresses, stepMs, useOnPage } from "./hold-in-place";
import type { Playable } from "./play";
import { ShareSong } from "./ShareSong";
import { CoverActions } from "./CoverActions";
import { useSavedTracks } from "./saved-tracks";
import { songBuy } from "@/lib/song-buy";
import { YouTubeFrame } from "./YouTubeFrame";
import { YOUTUBE_TEMP_PLAYLIST_MAX, youtubeTempPlaylistUrl } from "@/lib/preview/youtube-playlist-link";
import { ladderSrc } from "@/lib/images/picture";
import { inPanelFrame, type PanelSays } from "@/lib/app-surface";
import s from "./dock.module.css";
import { useRailWide } from "./rail-wide";

export { useRailWide };
import { PlayKey } from "@discovery/cassette-kit";

/** The playing song's Buy and Save, in the rail and the top bar: the song first, then its record (its stores asked for on Buy's warm). */
function SongOwn({ track }: { track: Playable }) {
  const saved = useSavedTracks([track.trackId]);
  return (
    <span className={s.own}>
      <CoverActions
        form="row"
        shown
        bare
        track={{
          id: track.trackId,
          title: track.title,
          buy: songBuy({ artist: track.artist, title: track.title, apple: true }),
          record: track.albumSlug ? { slug: track.albumSlug, title: track.album ?? track.title } : null,
        }}
        saved={!!saved?.has(track.trackId)}
      />
    </span>
  );
}

/** Who and what, each a link where it has a page. */
function byLine(t: Playable) {
  return (
    <>
      {/* a song found by its title alone (search) may not know its artist's page */}
      {t.artistSlug ? <Link href={artistHref(t.artistSlug)}>{t.artist}</Link> : t.artist}
      {t.album && (
        <>
          {" · "}
          {t.albumSlug ? <Link href={albumHref(t.albumSlug)}>{t.album}</Link> : t.album}
        </>
      )}
    </>
  );
}

/** One song in the rail's list: its place in the run (01 on, earlier songs too, so a song keeps its number as
 *  the list moves on), the kit's hover-play over that number when a press plays it, or the playing bars on
 *  the song playing; then its cover and its words. */
function QueueSong({ x, n, play, live }: { x: Playable; n: number; play: boolean; live?: boolean }) {
  return (
    <>
      <span className={s.queueN} data-over={play || undefined}>
        {live === undefined ? String(n).padStart(2, "0") : <Bars live={live} />}
        {play && <PlayKey job="number" />}
      </span>
      <span className={s.queueCover} style={x.cover ? { backgroundImage: `url("${ladderSrc(x.cover, 120)}")` } : undefined} aria-hidden="true" />
      <span className={s.queueText}>
        <span className={s.queueTitle}>{x.title}</span>
        <span className={s.queueBy}>{x.artist}</span>
      </span>
    </>
  );
}

/**
 * The rail's list on a page that brings none of its own: what came before (the founder, 2026-11-06: "a way to
 * get back to past songs"), the song playing, and what plays next, each one a press away. The song playing
 * stays in view as it changes; the earlier ones are a scroll up. It draws the player as handed to it, so the rail
 * keeps its list while it slides out after the player stops.
 */
function Queue({ p }: { p: PlayerState }) {
  const { track, queue, history, skipTo, skipBack, lane, status } = p;
  const listRef = useRef<HTMLUListElement>(null);
  const nowRef = useRef<HTMLLIElement>(null);
  const placed = useRef(false);
  useEffect(() => {
    const list = listRef.current;
    const now = nowRef.current;
    if (!list || !now) return;
    // the first time at once, after that the list glides to the new song
    list.scrollTo({ top: Math.max(0, now.offsetTop - 4), behavior: placed.current ? "smooth" : "instant" });
    placed.current = true;
  }, [track?.trackId]);
  if (!track || (queue.length === 0 && history.length === 0)) return null;
  return (
    <div className={s.queue}>
      <ul ref={listRef} className={s.queueList}>
        {history.length > 0 && (
          <li className={s.queueLabel} aria-hidden="true">
            Earlier
          </li>
        )}
        {history.map((x, i) => (
          <li key={`was-${x.trackId}-${i}`}>
            <button type="button" className={s.queueItem} data-past="" onClick={() => skipBack(i)} aria-label={`Play ${x.title} again`}>
              <QueueSong x={x} n={i + 1} play />
            </button>
          </li>
        ))}
        <li ref={nowRef} className={s.queueLabel} aria-hidden="true">
          {status === "paused" ? "Paused" : "Now playing"}
        </li>
        <li>
          <div className={s.queueItem} data-now="" aria-current="true">
            <QueueSong x={track} n={history.length + 1} play={false} live={status === "playing"} />
          </div>
        </li>
        {queue.length > 0 && (
          <li className={s.queueLabel} aria-hidden="true">
            {lane ? `Up next in ${lane.label}` : "Up next"}
          </li>
        )}
        {queue.map((x, i) => (
          <li key={`next-${x.trackId}-${i}`}>
            <button type="button" className={s.queueItem} onClick={() => skipTo(i)} aria-label={`Play ${x.title}`}>
              <QueueSong x={x} n={history.length + 2 + i} play />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The most a lane hands YouTube: the song playing and the next 49 (the temporary playlist's limit is 50). */
const ON_YOUTUBE_AHEAD = YOUTUBE_TEMP_PLAYLIST_MAX - 1;

/**
 * A Discover lane on YouTube, from the player's footer (never the page: founder, 2026-09-27): the song
 * playing and up to 49 next in the lane, as YouTube's temporary playlist (no sign-in, none of our daily
 * allowance). The tab opens on the press, so the browser lets it, and fills in once the lane has fetched far
 * enough; the song here pauses (or never starts, if it was still loading), so the two don't play over each other.
 */
function OpenLaneOnYouTube() {
  const { track, hold, fillLane } = usePlayer();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (!track || busy) return;
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    // loading or playing: it goes quiet here, since it is about to play on YouTube
    hold();
    setBusy(true);
    try {
      const ahead = await fillLane(ON_YOUTUBE_AHEAD);
      const url = youtubeTempPlaylistUrl([track.videoId, ...ahead.slice(0, ON_YOUTUBE_AHEAD).map((x) => x.videoId)]);
      if (!url) tab?.close();
      else if (tab) tab.location.href = url;
      else window.open(url, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={s.footLink} onClick={() => void open()} aria-busy={busy || undefined}>
      {busy ? "Opening on YouTube…" : "Open on YouTube ↗"}
    </button>
  );
}

/** The dock as drawn: kept as it was last drawn, for its slide out once the player stops. */
type DockView = ReactElement<Parameters<typeof Dock>[0]>;

export function PlayerDock({ rootRef }: { rootRef: RefObject<HTMLDivElement | null> }) {
  const player = usePlayer();
  const { track, queue, history, status, unplayable, toggle, next, previous, stop, bigAsk, waiting, setAutoplay, lane } = player;
  const hooks = useFrameHooks();
  const rail = useRailHost();
  const { cue } = useCue();
  const barRef = useRef<HTMLElement>(null);
  const wide = useRailWide();
  const mode = wide ? "rail" : "top";
  // a shared song waiting for its first press (wide only: along the top the page keeps it)
  const cued = !track && cue && !cue.started && mode === "rail" ? cue : null;
  const open = !!track || !!cued;
  // the panel's play key is the transport's lead key (board card 1804, the founder, 2026-12-18: "It's a PRIMARY PRIMARY
  // PRIMARY action", "it should feel like it matches the artist color"): a disc in the playing song's record colour, in
  // the panel's own room down the right (48) and the card's along the top (40), the paper's ink while the colour is read
  // or where the cover has none
  const songColour = useCoverAccent((track ?? cued?.track)?.cover ?? null);
  const leadJob = mode === "rail" ? "panel" : "card";
  const leadInk = (accentVars(songColour) as Record<string, string>)["--accent-ink"];
  // Each ask for the video large is used once: the Dock (mounted on the first play, unmounted on Stop)
  // only sees an ask newer than the last one it acted on, so a later ordinary play never opens large.
  const askedBig = useRef(0);
  const freshAsk = bigAsk > askedBig.current ? bigAsk : 0;
  useEffect(() => {
    askedBig.current = bigAsk;
  }, [bigAsk]);

  // what was pressed is noted at the press, so the page can hold it still as it steps aside (hold-in-place.ts)
  useEffect(() => notePresses(), []);
  // whether a step is the player opening or closing on the page, not the page arriving or leaving with it on
  const onPage = useOnPage();

  // In the account window's side panel, the window uncovers the player's strip while anything is docked.
  useEffect(() => {
    if (!inPanelFrame()) return;
    const say = (on: boolean) => window.parent.postMessage({ cassettePanel: "stage", on } satisfies PanelSays, window.location.origin);
    say(open);
    return () => {
      if (open) say(false);
    };
  }, [open]);

  // The page holds what was pressed at its height while it steps aside (hold-in-place.ts; along the top, never under
  // the bar), both ways: only for the player opening or closing here, never for a page arriving or leaving with it on
  // (where the router's own scroll stands) or for the window crossing between the rail and the bar. Before the page
  // steps aside (below): this effect is declared first, so it starts first and, closing, goes first.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const bar = barRef.current;
    if (!open || !root || !bar) return;
    if (onPage()) holdInPlace(root, bar.dataset.mode === "top" ? { floor: () => bar.getBoundingClientRect().bottom } : {});
    return () => {
      if (onPage()) holdInPlace(root);
    };
  }, [open, rootRef, onPage]);

  // The page steps aside: for the rail, by its width (CSS, from [data-rail]); pinned along the top, by its measured
  // height, which the masthead also sits below. Set before the first paint, so the page and the player start on the
  // same frame.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const bar = barRef.current;
    if (!open || !root || !bar) return;
    if (mode === "rail") {
      root.setAttribute("data-rail", "");
      return () => root.removeAttribute("data-rail");
    }
    const write = () => root.style.setProperty("--top-dock-h", `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    write();
    root.setAttribute("data-topdock", "");
    const ro = new ResizeObserver(write);
    ro.observe(bar);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--top-dock-h");
      root.removeAttribute("data-topdock");
    };
  }, [open, rootRef, mode]);

  // When the player stops, the dock stays as it was last drawn while it slides out (the page widens or rises beside
  // it on the same motion), then goes. Its video goes at once: nothing plays while it leaves. The account window's
  // side panel hides its strip itself, so there it goes at once.
  const view: DockView | null = cued ? (
    <Dock
      ref={barRef}
      mode={mode}
      cover={cued.track.cover}
      lead={cued.lead}
      frame={<DockCue videoId={cued.track.videoId} title={cued.track.title} onPlay={cued.start} />}
      title={cued.track.title}
      by={byLine(cued.track)}
      keys={<PlayKey job={leadJob} lead ink={leadInk} state="idle" label={`Play ${cued.track.title}`} onPress={cued.start} />}
      dismiss={<DockKey glyph="close" label="Close" onClick={cued.dismiss} />}
      listRef={rail.setSlot}
    />
  ) : track ? (
    playingView()
  ) : null;
  const lastView = useRef<DockView | null>(null);
  useLayoutEffect(() => {
    if (view) lastView.current = view;
  });
  const [wasOpen, setWasOpen] = useState(open);
  const [leaving, setLeaving] = useState<DockView | null>(null);
  if (wasOpen !== open) {
    setWasOpen(open);
    setLeaving(open || inPanelFrame() ? null : lastView.current);
  }
  // the page's own list (Tracklist's previews) goes back into the page at the press of Close, fading in where it belongs
  // while the rail's copy fades out as the rail slides away (the founder, 2026-12-15), so it lands inside Close's own hold
  // and nothing changes in the page when the rail has gone. Before the paint, so its first frame is already the page's
  const { setGoing } = rail;
  useLayoutEffect(() => {
    if (!leaving) return;
    setGoing(true);
    return () => setGoing(false);
  }, [leaving, setGoing]);
  useLayoutEffect(() => {
    const dock = barRef.current;
    if (!leaving) return;
    let here = true;
    const go = () => {
      if (here) setLeaving(null);
    };
    // gone once its slide out has run (none for someone who asks for less motion: gone on the next frame); a few
    // seconds at most, if the browser never says it ran
    const out = dock ? dock.getAnimations().filter((a) => a instanceof CSSTransition) : [];
    if (out.length) void Promise.all(out.map((a) => a.finished)).then(go, go);
    else requestAnimationFrame(go);
    const latest = window.setTimeout(go, Math.max(3000, (dock ? stepMs(dock) : 0) * 4));
    return () => {
      here = false;
      window.clearTimeout(latest);
    };
  }, [leaving]);

  function playingView(): DockView | null {
    if (!track) return null;
    const upNext = waiting ? (queue[0] ?? null) : null;
    // the sender's line stays above the video while their song is the one playing
    const lead = cue && mode === "rail" && cue.track.trackId === track.trackId ? cue.lead : null;
    // only a refusal is said: the play key shows playing or paused, and YouTube's own frame says it is YouTube
    const note = unplayable ? "Can't play here" : null;
    return (
      <Dock
        ref={barRef}
        mode={mode}
        bigAsk={freshAsk}
        cover={track.cover}
        frame={
          <YouTubeFrame
            videoId={track.videoId}
            fallbackVideoIds={track.fallbackVideoIds}
            startSeconds={track.startSeconds}
            onPlaying={hooks.onPlaying}
            onPaused={hooks.onPaused}
            onEnded={hooks.onEnded}
            onUnplayable={hooks.onUnplayable}
            apiRef={hooks.apiRef}
          />
        }
        title={track.title}
        upNext={
          upNext && waiting ? (
            <DockUpNext title={upNext.title} album={upNext.album ?? null} at={waiting.at} onPlay={next} onStop={stop} onAutoplay={setAutoplay} />
          ) : undefined
        }
        by={byLine(track)}
        lead={lead}
        note={note}
        keys={
          upNext ? undefined : (
            <>
              <DockKey glyph="previous" label={history.length ? `Back to ${history[history.length - 1].title}` : "Previous"} onClick={previous} disabled={history.length === 0} />
              <PlayKey job={leadJob} lead ink={leadInk} state={status} label={status === "playing" ? "Pause" : "Play"} onPress={toggle} />
              {queue.length > 0 && <DockKey glyph="next" label={`Next: ${queue[0].title}`} onClick={next} />}
            </>
          )
        }
        actions={
          <>
            {/* the song's link needs its record; a song found by its title alone may not have one */}
            {!upNext && <SongOwn key={track.trackId} track={track} />}
            {!upNext && track.albumSlug && <ShareSong albumSlug={track.albumSlug} trackId={track.trackId} title={track.title} hasVideo />}
            <DockExpand />
          </>
        }
        dismiss={upNext ? undefined : <DockKey glyph="close" label="Close the player" onClick={stop} />}
        listRef={rail.setSlot}
        listStyle={rail.accent ? accentVars(rail.accent) : undefined}
        list={rail.claimed ? null : <Queue p={player} />}
        foot={lane ? <OpenLaneOnYouTube /> : undefined}
      />
    );
  }

  // leaving: the dock as last drawn, its video gone at once (nothing plays while it slides out)
  return view ?? (leaving && cloneElement(leaving, { frame: null, leaving: true }));
}
