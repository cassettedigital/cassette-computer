/**
 * What the window's queue was started from: a made-for-you mix, a playlist, a record or an artist (round player sheet,
 * BUG-1382). Home's Resume names it while that queue still plays, and its picture is that thing's picture, so a mix
 * playing reads as the mix and never as the album of the song that happens to be on (the founder, 2026-12-13, on the
 * phones: "Resume names the album, not the mix that plays").
 *
 * The window is the hub's remote control (owned.tsx), so the queue it remembers is only the one it started. Every start
 * says what it is (starts.ts, and the type makes it say so): a thing with a name, a fresh queue with none, said out loud
 * (one song from Search, a shelf of records, your saved songs), or a play from the hub's own Up Next, which keeps the
 * name while every song it plays is the named queue's. Songs the window adds to Up Next join the queue only while the song on is
 * one of its own; with nothing on, or a song on that the window didn't start, they make a fresh queue with no name.
 * The name holds only while the song on and everything in the hub's Up Next are its songs, so a queue started on the
 * phone has no name here even when its song on is also in the mix, and Resume falls back to the cloud's row. Keep
 * playing's pick is the one exception: it waits at the end of the hub's Up Next from the moment a stretch starts
 * (keep-playing.tsx), so Resume reads Up Next without it, or every start would lose its name at once and the card
 * would flash what you started, then go back to the cloud's last play (the founder, 0.5.62-dev.3, 2026-12-18).
 *
 * Kept in memory only: after a reload the window no longer knows the hub's queue (queue-mirror.ts), so a name kept in
 * the browser's storage could only outlive the queue it named (the hostile read, 2026-12-13). No React state: starts.ts
 * writes it, Home reads it through useQueueSource and resumeOf.
 */

import { useSyncExternalStore } from "react";

export type QueueKind = "mix" | "playlist" | "record" | "artist";
/** What a queue was started from: its kind and its id (a mix's or a playlist's id, a record's key, an artist's name). */
export type QueueFrom = { kind: QueueKind; id: string };
export type QueueSource = { from: QueueFrom | null; songs: string[] };
/** A start that names nothing, and what it is: one song on its own (from Search, an artist's songs), your saved songs,
    or a shelf of records. Said out loud, not as null, so a start that ought to name its queue can't pass for one that
    doesn't (the navigator's short check, 2026-12-13). */
export type Unnamed = "one song" | "saved songs" | "a shelf";
/** How a start says what it is: named (a QueueFrom), a fresh queue with no name (Unnamed), or a play from the hub's
    own Up Next ("queue"), which keeps the name while it plays from inside the named queue. */
export type QueueStart = QueueFrom | Unnamed | "queue";

let current: QueueSource | null = null;
const subs = new Set<() => void>();

function put(next: QueueSource | null) {
  current = next;
  for (const s of subs) s();
}

/** The queue as the window knows it now. */
export function queueNow(): QueueSource | null {
  return current;
}

/** Forget the queue (a test's fresh start). */
export function queueForgotten(): void {
  put(null);
}

/** The source a start makes, from the one before it: named when the start names it; kept when the start is a play
    from the hub's own Up Next and every song started is one of the named queue's; else a fresh queue with no name. */
export function nextSource(before: QueueSource | null, songs: string[], start: QueueStart): QueueSource {
  if (typeof start === "object") return { from: start, songs };
  if (start === "queue" && before?.from && songs.length && songs.every((id) => before.songs.includes(id))) return before;
  return { from: null, songs };
}

/** A queue started in the window: its songs (the hub's ids) and what the start says it is. */
export function queueStarted(songs: string[], start: QueueStart): void {
  put(nextSource(current, songs, start));
}

/** The source after the window adds songs to Up Next (Play next, Add to queue), given the song on when it asked: they
    join the queue while the song on is one of its own; with nothing on, or a song on the window didn't start, the hub
    plays a queue no start named, so it has no name. */
export function afterAdding(before: QueueSource | null, songs: string[], playing: string | null | undefined): QueueSource | null {
  if (!songs.length) return before;
  if (!playing) return { from: null, songs };
  if (!before || !before.songs.includes(playing)) return { from: null, songs: [playing, ...songs.filter((id) => id !== playing)] };
  const more = songs.filter((id) => !before.songs.includes(id));
  return more.length ? { ...before, songs: [...before.songs, ...more] } : before;
}

/** Songs the window added to Up Next, with the song that was on when it asked. */
export function queueAdded(songs: string[], playing: string | null | undefined): void {
  const next = afterAdding(current, songs, playing);
  if (next !== current) put(next);
}

/** What the playing song's queue was started from, while the song on and every song in the hub's Up Next are its
    songs; else null (a queue started elsewhere that happens to share the song on is not this one). */
export function liveFrom(source: QueueSource | null, playing: string | null | undefined, upNext: readonly (string | null | undefined)[] = []): QueueFrom | null {
  if (!source?.from || !playing) return null;
  const songs = new Set(source.songs);
  if (!songs.has(playing)) return null;
  return upNext.every((id) => !id || songs.has(id)) ? source.from : null;
}

/** The queue's name for the window's Home, kept current. The server never starts a queue, and a page loads with none,
    so the server's answer is the same reading. */
export function useQueueSource(): QueueSource | null {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    queueNow,
    queueNow,
  );
}

/**
 * Home's Resume card: what the live queue was started from when the window can draw it (a mix of today's on Home, a
 * playlist of yours, a record on this computer, an artist with a record here), else the cloud's row. A mix or a
 * playlist playing is never named by the album of the song on.
 */
export type ResumePick = { kind: QueueKind; id: string } | { kind: "cloud" };
export function resumePick(live: QueueFrom | null, has: Record<QueueKind, (id: string) => boolean>): ResumePick {
  if (live && has[live.kind](live.id)) return live;
  return { kind: "cloud" };
}

type SongId = { subsonicTrackId?: string | null };
/** What Home holds to draw Resume: its mixes by id, your playlists, the records on this computer. */
export type HomeHolds = {
  mix: (id: string) => { songs: readonly SongId[] } | null;
  playlists: readonly { id: string }[];
  shelf: readonly { key: string; artist: string }[];
};

/** What Home can draw of a queue's start, with the song on: a mix of today's on Home only while it holds the song on (a
    time-of-day mix keeps its id all day, so last night's and this morning's share it, and only their songs tell them
    apart: the hostile read's finding 6), a playlist of yours, a record on this computer, an artist with a record here. */
export function homeHas(home: HomeHolds, playing: string | null | undefined): Record<QueueKind, (id: string) => boolean> {
  return {
    mix: (id) => !!playing && !!home.mix(id)?.songs.some((t) => t.subsonicTrackId === playing),
    playlist: (id) => home.playlists.some((x) => x.id === id),
    record: (key) => home.shelf.some((x) => x.key === key),
    artist: (name) => home.shelf.some((x) => x.artist === name),
  };
}

/** Resume's pick from the window's player as Home holds it (the song on and the hub's Up Next, owned.tsx), with Keep
    playing's pick at the end of Up Next left out: it was put there by the window, not started by you (keep-playing.tsx's
    `tail`). Required, so a caller can't forget it. */
export function resumeOf(
  source: QueueSource | null,
  player: { track: SongId | null; queue: readonly SongId[] },
  home: HomeHolds,
  keepPlaying: readonly string[],
): ResumePick {
  const playing = player.track?.subsonicTrackId;
  const pick = new Set(keepPlaying);
  return resumePick(
    liveFrom(
      source,
      playing,
      player.queue.map((t) => t.subsonicTrackId).filter((id) => !id || !pick.has(id)),
    ),
    homeHas(home, playing),
  );
}

/** The key on Home's Resume card. The live queue's card pauses and plays what the hub is playing, never restarting it
    (a record that plays included: the hostile read's finding 5); the cloud's card starts its own record or playlist,
    or pauses it when that record is the one on. */
export type ResumeKey = { state: "play" | "pause"; word?: string; onClick: () => void };
export function resumeCardKey(pick: ResumePick, hub: { moving: boolean; toggle: () => void }, cloud?: { on: boolean; start: () => void }): ResumeKey {
  if (pick.kind === "cloud" && cloud) return { state: cloud.on ? "pause" : "play", word: cloud.on ? undefined : "Resume", onClick: cloud.start };
  return { state: hub.moving ? "pause" : "play", word: hub.moving ? undefined : "Resume", onClick: hub.toggle };
}
