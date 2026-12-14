/**
 * The window's start verbs, as owned.tsx gives them (round player sheet, BUG-1382): play a list, shuffle it, play
 * records, put songs in Up Next. Plain functions over the shell's own, with no React, so a test drives the same code the
 * window runs (queue-source.test.ts). Each start says what it is, and the type holds every caller to it: Home's Resume
 * names the queue from what the start said (queue-source.ts).
 */

import type { ShellTrack } from "@/app/dashboard/_shell/shell-context";
import { playlistPlayed } from "./playlist-played";
import { queueAdded, queueStarted, type QueueFrom, type QueueStart, type Unnamed } from "./queue-source";
import type { OwnedTrack } from "./types";

const mmss = (s: number | null) => (s == null ? undefined : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

/** A desk song as the shared player shell takes it. */
export const toShell = (t: OwnedTrack): ShellTrack => ({
  title: t.title,
  artist: t.artist,
  album: t.album,
  durationSeconds: t.seconds,
  duration: mmss(t.seconds),
  cassetteLocalId: t.cassetteLocalId ?? undefined,
  subsonicTrackId: t.subsonicTrackId ?? undefined,
  albumCoverUrl: t.cover,
  albumCoverOverrideUrl: t.coverOverride,
});

/** The hub's ids of the songs on this computer, in the list's order: what a start sends the hub. */
export const onComputer = (list: OwnedTrack[]): string[] => list.map((t) => t.subsonicTrackId).filter((id): id is string => !!id);

/** How a start plays: `from` says what it is (queue-source.ts's QueueStart); `shuffle` starts on the chosen song and
    mixes up the rest. */
export type StartOpts = { from: QueueStart; shuffle?: boolean };

export type StartDeps = {
  /** the shell's playFrom: the hub plays the list's songs on this computer, from the chosen one */
  playFrom: (list: ShellTrack[], index: number, opts: { shuffle?: boolean }) => void;
  /** a song the window started, so it can draw it with its record (owned.tsx's known songs) */
  remember: (t: OwnedTrack) => void;
  /** a playlist played, for the order of your playlists everywhere (playlist-played.ts) */
  played: (id: string) => void;
  random?: () => number;
};

export function startVerbs(deps: StartDeps) {
  const playList = (list: OwnedTrack[], index: number, opts: StartOpts) => {
    for (const t of list) if (t.subsonicTrackId) deps.remember(t);
    const ids = onComputer(list);
    // nothing of it is on this computer: the shell says so, and the queue playing keeps its name
    if (ids.length) {
      queueStarted(ids, opts.from);
      if (typeof opts.from === "object" && opts.from.kind === "playlist") deps.played(opts.from.id);
    }
    deps.playFrom(list.map(toShell), index, { shuffle: opts.shuffle });
  };
  /** the Shuffle key: a random song first, the rest mixed, shuffle on */
  const shuffleList = (list: OwnedTrack[], from: QueueStart) => {
    const here = list.filter((t) => t.subsonicTrackId);
    if (here.length) playList(here, Math.floor((deps.random ?? Math.random)() * here.length), { from, shuffle: true });
  };
  return { playList, shuffleList };
}

/** Several records' songs played in the order given (an artist's, a shelf's), or shuffled; `from` says what they are. */
export async function playRecordsWith(
  keys: string[],
  opts: { from: QueueFrom | Unnamed; shuffle?: boolean },
  deps: {
    recordTracks: (key: string) => Promise<OwnedTrack[]>;
    playList: (list: OwnedTrack[], index: number, opts: StartOpts) => void;
    shuffleList: (list: OwnedTrack[], from: QueueStart) => void;
    toast: (words: string) => void;
  },
): Promise<void> {
  const lists = await Promise.all(keys.map((k) => deps.recordTracks(k).catch(() => [] as OwnedTrack[])));
  const list = lists.flat();
  if (!list.length) deps.toast("None of their songs are in your library yet");
  else if (opts.shuffle) deps.shuffleList(list, opts.from);
  else deps.playList(list, 0, { from: opts.from });
}

/** Songs put in Up Next, right after the song on or at the end: they join the queue Resume names while the song on is
    one of its own (queue-source.ts's afterAdding). The hub says what's on, when the window asks. */
export async function queueUpWith(
  list: OwnedTrack[],
  where: "next" | "last",
  deps: {
    insert: (list: ShellTrack[], where: "next" | "last") => Promise<boolean>;
    /** the hub's song on, its id, as the window asks */
    playing: () => string | null;
    remember: (t: OwnedTrack) => void;
    toast: (words: string) => void;
  },
): Promise<void> {
  const here = list.filter((t) => t.subsonicTrackId);
  if (!here.length) return deps.toast("None of those songs are on your computer");
  const playing = deps.playing();
  for (const t of here) deps.remember(t);
  if (!(await deps.insert(here.map(toShell), where))) return deps.toast("Couldn't change Up Next");
  queueAdded(onComputer(here), playing);
}

/** The hub as the window holds it: the player shell's own verbs and its song on, read when a verb runs. */
export type Hub = {
  playFrom: (tracks: ShellTrack[], startIndex?: number, opts?: { shuffle?: boolean }) => void;
  playNext: (tracks: ShellTrack[]) => Promise<boolean>;
  addToQueue: (tracks: ShellTrack[]) => Promise<boolean>;
  nowPlaying: { subsonicTrackId?: string | null } | null;
  showToast: (msg: string, opts?: { variant?: "error" }) => void;
};

/** The window's start and queue verbs over the hub. owned.tsx hands over the shell and nothing else, so the wiring is
    here, where the tests drive it with a stand-in hub (queue-source.test.ts): every start names its queue, a playlist's
    start reports it played, and songs added to Up Next are judged by the song the hub has on when they're asked. */
export function deskVerbs(hub: () => Hub, remember: (t: OwnedTrack) => void, random?: () => number) {
  const { playList, shuffleList } = startVerbs({ playFrom: (list, index, opts) => hub().playFrom(list, index, opts), remember, played: playlistPlayed, random });
  const queueUp = (list: OwnedTrack[], where: "next" | "last") =>
    queueUpWith(list, where, {
      insert: (tracks, w) => (w === "next" ? hub().playNext(tracks) : hub().addToQueue(tracks)),
      playing: () => hub().nowPlaying?.subsonicTrackId ?? null,
      remember,
      toast: (words) => hub().showToast(words, { variant: "error" }),
    });
  return { playList, shuffleList, queueUp };
}
