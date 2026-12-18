/**
 * Saved, the one place a person comes back to (the founder, 2026-12-05: "one button that makes doing all of those feel
 * easy and natural"). This file is the pure half, shared by the cloud's read (lib/saved/read.ts), the pages and the
 * tests: what a save is, which of Saved's views it shows in, and the words of its source line. The phones' contract is
 * round Save's api-contract.md (GET /api/saves?v=2, POST and DELETE /api/saves); this is the code it describes.
 *
 * The founder, later that day, after seeing the piles built: "We don't need to actually try to ANSWER that question
 * through categorization, we just need to give them buttons to help them answer those questions, and the filters to do
 * it", and "Owned vs not owned should be a filter, too - they are two different categories of intent, entirely". So the
 * read is one list, newest first, and Saved shows it in two switches of facts, never blended (they find a song's Play
 * that pulls in saved albums "very, very annoying"):
 *
 *   Yours | Not yours       by `owned`; a radio song we can't name and an artist are never yours
 *   Songs | Records         by kind (a radio song counts as a song); Artists too under Not yours, once one is saved
 *
 * Yours › Songs is the saved-songs playlist. Nothing settles: only the person takes a save out.
 *
 * Saved is not the library: a song you don't own only ever plays as a preview and never sits in the library (the
 * founder, 2026-11-08). Stations aren't saves here; they keep their own Save and live on the Radio dial.
 */

import type { HourCycle } from "@/lib/clock/hour-cycle";
import type { ImageRef } from "@discovery/cassette-kit/images";
import type { BuyList } from "@/lib/buy/list-shape";

export type SaveKind = "song" | "record" | "artist" | "air_song";
export const SAVE_KINDS: readonly SaveKind[] = ["song", "record", "artist", "air_song"];

export type SourceKind = "radio" | "discover" | "search" | "record" | "artist" | "library" | "unknown";
export const SOURCE_KINDS: readonly SourceKind[] = ["radio", "discover", "search", "record", "artist", "library", "unknown"];

/** Where a save came from, as it's kept: the kind, the station for the radio, and when. */
export type StoredSource = { kind: SourceKind; stationId?: string; at?: string };
/** As the read hands it on: with the words of its line's start (the station's name, "Discover"), or null for none, and
 *  for the radio the station's own picture (the site's path to it). */
export type Source = { kind: SourceKind; stationId?: string; mark?: string | null; label: string | null; at: string };

export type SaveItem = {
  kind: SaveKind;
  /** What DELETE takes back, exactly as given. */
  id: string;
  owned: boolean;
  savedAt: string;
  source: Source;
  title: string;
  artist: string | null;
  imageRef: ImageRef | null;
  /** The stored picture the website draws (the phones draw imageRef). */
  image: string | null;
  /** The website's page, a path (Go to the record); null for a radio song we can't name. */
  page: string | null;
  /** Where the row opens, a path: a song you don't own lands on itself on its record's page (?song=, review W5), a
   *  record or an artist on its page, your own song on its record's, a radio song on its search. */
  href: string | null;
  /** A record's stores, for its Buy (the one BuyMenu); the website's, left out of what the phones need. */
  buy?: BuyList | null;
  trackId?: number;
  localId?: string;
  mbid?: string | null;
  record?: { slug: string; title: string } | null;
  slug?: string;
  fresh?: { slug: string; title: string; released: string; imageRef: ImageRef | null; image: string | null } | null;
};

/** The read: every save, newest first (the contract's GET /api/saves?v=2). */
export type SavedList = { version: 2; total: number; saves: SaveItem[] };

export const NOTHING_IN_SAVED: SavedList = { version: 2, total: 0, saves: [] };

/** The saves as the read answers them: newest first, and nothing else decided for the person. */
export function newestFirst(saves: SaveItem[]): SavedList {
  const sorted = [...saves].sort((a, b) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0));
  return { version: 2, total: sorted.length, saves: sorted };
}

/** Saved's first switch: whether it's yours. A radio song we can't name and an artist never are. */
export type Whose = "yours" | "not";
/** Saved's second switch: what it is. A radio song we can't name counts as a song. */
export type What = "song" | "record" | "artist";
export type SavedView = { whose: Whose; what: What };

export const whoseOf = (x: Pick<SaveItem, "kind" | "owned">): Whose => (x.owned && (x.kind === "song" || x.kind === "record") ? "yours" : "not");
export const whatOf = (x: Pick<SaveItem, "kind">): What => (x.kind === "air_song" ? "song" : x.kind);
export const inView = (x: Pick<SaveItem, "kind" | "owned">, v: SavedView) => whoseOf(x) === v.whose && whatOf(x) === v.what;

const WHOSE: readonly Whose[] = ["yours", "not"];
const WHAT: readonly What[] = ["song", "record", "artist"];

/** The first switch's choices, each only when it holds something (the founder's note, 12-05). */
export function whosesOf(saves: ReadonlyArray<Pick<SaveItem, "kind" | "owned">>): Whose[] {
  return WHOSE.filter((w) => saves.some((x) => whoseOf(x) === w));
}

/** The second switch's choices under one of the first's, each only when it holds something: so Artists shows under
 *  Not yours once one is saved, and never under Yours. */
export function whatsOf(saves: ReadonlyArray<Pick<SaveItem, "kind" | "owned">>, whose: Whose): What[] {
  return WHAT.filter((what) => saves.some((x) => inView(x, { whose, what })));
}

/** Which view Saved opens on: the last one the person used while it still makes sense, else Yours › Songs when there
 *  is any, else the first of Not yours that holds something (the navigator's call, 12-05). */
export function openingView(saves: ReadonlyArray<Pick<SaveItem, "kind" | "owned">>, last?: SavedView | null): SavedView {
  if (last && whatsOf(saves, last.whose).includes(last.what)) return last;
  for (const whose of WHOSE) {
    const what = whatsOf(saves, whose)[0];
    if (what) return { whose, what };
  }
  return { whose: "yours", what: "song" };
}

/** A view as the cookie that remembers it keeps it ("yours.song"), and back; anything else reads as none. */
export const viewWord = (v: SavedView) => `${v.whose}.${v.what}`;
export function viewFrom(word: string | null | undefined): SavedView | null {
  const [whose, what] = (word ?? "").split(".");
  return (WHOSE as readonly string[]).includes(whose) && (WHAT as readonly string[]).includes(what) ? { whose: whose as Whose, what: what as What } : null;
}

/** The time headers inside each view, in the person's own clock: the same days as the source line's. */
export type When = "today" | "week" | "earlier";
export const WHEN_WORDS: ReadonlyArray<readonly [When, string]> = [
  ["today", "Today"],
  ["week", "This week"],
  ["earlier", "Earlier"],
];
export function whenOf(at: string, now: Date = new Date(), timeZone?: string): When {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "earlier";
  const days = dayNumber(now, timeZone) - dayNumber(d, timeZone);
  return days <= 0 ? "today" : days <= 6 ? "week" : "earlier";
}

/** The words a source's line starts with: the station's name, the place, the page's own name, or none. */
export function sourceLabel(s: StoredSource, names: { station?: (slug: string) => string | null; page?: string | null }): string | null {
  switch (s.kind) {
    case "radio":
      return s.stationId ? (names.station?.(s.stationId) ?? null) : null;
    case "discover":
      return "Discover";
    case "search":
      return "Search";
    case "record":
    case "artist":
      return names.page ?? null;
    default:
      return null;
  }
}

const DAY = 86_400_000;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A clock time in the person's own clock, as the drawings write it: "4:19 pm", or "16:19" where their country tells
 *  24 hours (lib/clock, board card 1743). */
export function clockOf(d: Date, timeZone?: string, cycle: HourCycle = "h12"): string {
  const parts = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hourCycle: cycle, timeZone }).formatToParts(d);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "";
  if (cycle === "h23") return `${hour}:${minute}`;
  const half = (parts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase();
  return `${hour}:${minute} ${half}`;
}

/** The day a moment falls on in a clock, as a comparable number. */
function dayNumber(d: Date, timeZone?: string): number {
  const p = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "numeric", day: "numeric", timeZone }).formatToParts(d);
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return Date.UTC(n("year"), n("month") - 1, n("day")) / DAY;
}

/** The source line in its two halves: the words, which may shorten, and the time, which never does (review W3). */
export function sourceParts(src: Source, now: Date = new Date(), timeZone?: string, cycle: HourCycle = "h12"): { label: string; when: string | null } | null {
  const line = sourceLine(src, now, timeZone, cycle);
  if (!line || !src.label) return null;
  const when = line.length > src.label.length ? line.slice(src.label.length + 2) : null;
  return { label: src.label, when };
}

/**
 * The source line, in the person's clock: the label, then today a time ("The Current, 4:19 pm"); within the last six
 * days the day, with the time for the radio ("The Current, Fri 9:56 pm", "Discover, Thu"); older, the month and day
 * ("Discover, Nov 27"). No label, no line.
 */
export function sourceLine(src: Source, now: Date = new Date(), timeZone?: string, cycle: HourCycle = "h12"): string | null {
  if (!src.label) return null;
  const at = new Date(src.at);
  if (Number.isNaN(at.getTime())) return src.label;
  const days = dayNumber(now, timeZone) - dayNumber(at, timeZone);
  const local = new Date(at.toLocaleString("en-US", { timeZone }));
  if (days <= 0) return `${src.label}, ${clockOf(at, timeZone, cycle)}`;
  if (days <= 6) return `${src.label}, ${WEEKDAY[local.getDay()]}${src.kind === "radio" ? ` ${clockOf(at, timeZone, cycle)}` : ""}`;
  return `${src.label}, ${MONTH[local.getMonth()]} ${local.getDate()}`;
}

/* ---------- the write's own rules (round Save's hostile review 1) ---------- */

/** Undo's body for a song of yours, from the owned store's row, its gaps filled from the library as the read fills them,
 *  so the body always passes parseSaveBody (review 1: a phone's save often leaves the snapshot empty). */
export function ownSongRestore(
  row: { localId: string; mbid: string | null; title: string | null; artist: string | null; album: string | null; at: Date },
  lib: { title: string | null; artist: string | null; album: string | null } | null,
  source: StoredSource | null,
): Record<string, unknown> {
  return {
    kind: "song",
    localId: row.localId,
    mbid: row.mbid,
    title: row.title ?? lib?.title ?? null,
    artist: row.artist ?? lib?.artist ?? null,
    album: row.album ?? lib?.album ?? null,
    source: source ?? { kind: "library" },
    savedAt: row.at.toISOString(),
  };
}

/** A song of ours saved beside your own copy of it shows once, as yours (review 2): your row takes its catalog id and
 *  record, so the write can answer with it and every key on that song reads saved. */
export function adoptTwin(own: SaveItem, ours: { trackId: number; record: { slug: string; title: string } | null }): SaveItem {
  return { ...own, trackId: own.trackId ?? ours.trackId, record: own.record ?? ours.record };
}

/** One save in the read, by what the write or a key names it: its own id, or for a song its catalog id when it shows as
 *  your own copy (review 2). Looked up in the whole read, never a capped page of it (review 7). */
export function findSave(items: readonly SaveItem[], kind: SaveKind, id: string): SaveItem | null {
  const exact = items.find((x) => x.kind === kind && x.id === id);
  if (exact) return exact;
  if (kind === "song" && /^\d{1,9}$/.test(id)) return items.find((x) => x.kind === "song" && x.trackId === Number(id)) ?? null;
  return null;
}

/** How Save keeps an artist (reviews 3 and 8). Save never changes Follow: an artist they follow or unfollowed keeps the
 *  save beside the edge's status (meta.saved), and only an artist with no standing takes the ladder's "saved" rung. */
export function artistSaveWay(status: string | null): "ladder" | "beside" {
  return status === "muted" || status === "active" ? "beside" : "ladder";
}

/** How taking an artist out of Saved clears its save (review 3): a "saved" row is archived outright (the ladder's remove
 *  refuses an artist you now own, and would answer success while storing nothing), a save kept beside a follow is
 *  dropped from meta, and Follow is never touched. */
export function artistRemoval(status: string | null, keptBeside: boolean): "archive" | "unkeep" | null {
  if (status === "saved") return "archive";
  return keptBeside ? "unkeep" : null;
}

/* ---------- the light read: what's saved, as keys alone (hostile review 2, H4) ---------- */

/** The light read's answer (GET /api/saves?v=2&keys=1): every save's key, for "is it saved" on any page, without the
 *  full list's library and catalog joins. `songsOfYours` only when asked (&yours=1), for the window's Saved songs tile. */
export type SavedKeys = { version: 2; keys: string[]; songsOfYours?: number };

/** The keys, from the stores' own ids: a song of theirs "song:local:<id>", a song of ours "song:<id>" (so a song of
 *  ours beside their own copy answers to both), a record "record:<id>", an artist "artist:<slug>", a radio song
 *  "air_song:<id>". */
export function savedKeysFrom(s: { own: readonly string[]; ours: readonly number[]; records: readonly number[]; artists: readonly string[]; heard: readonly string[] }): string[] {
  return [
    ...s.own.map((l) => `song:${songId.library(l)}`),
    ...s.ours.map((t) => `song:${songId.catalog(t)}`),
    ...s.records.map((r) => `record:${r}`),
    ...s.artists.map((a) => `artist:${a}`),
    ...s.heard.map((h) => `air_song:${h}`),
  ];
}

/** How many songs of yours are saved, as Saved › Yours › Songs counts them: your own songs, and songs of ours on
 *  records you own, a song of ours beside your own copy counted once (by artist and title). */
export function songsOfYoursCount(own: ReadonlyArray<{ title: string | null; artist: string | null }>, oursOnOwned: ReadonlyArray<{ title: string; artist: string | null }>): number {
  const mine = new Set(own.flatMap((o) => (o.title ? [songKey(o.artist, o.title)] : [])));
  return own.length + oursOnOwned.filter((s) => !mine.has(songKey(s.artist, s.title))).length;
}

/** "Saved songs" is pinned in Playlists only once it holds this many (the founder, 2026-12-07: "maybe a 'saved'
 *  playlist if you had enough?"; card 1430): 15, the bar a made-for-you playlist clears (MIX_MIN_SONGS; held equal by
 *  saved-songs-pin.test.ts). Below it, saved songs play from Saved, under Yours and Songs. */
export const SAVED_SONGS_PIN_MIN = 15;

/* ---------- the write's bodies (POST and DELETE /api/saves) ---------- */

const LOCAL_ID = /^[0-9a-f]{32}$/;
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;

/** A song from the person's own library: the owned store's snapshot (the schema's owned half). */
export type LibrarySong = { localId: string; mbid: string | null; title: string; artist: string | null; album: string | null };

export type SaveTarget =
  | { kind: "song"; trackId: number }
  | { kind: "song"; library: LibrarySong }
  | { kind: "record"; albumId: number }
  | { kind: "record"; slug: string }
  | { kind: "record"; byName: { title: string; artist: string } }
  | { kind: "artist"; slug: string }
  | { kind: "artist"; name: string }
  | { kind: "air_song"; artist: string; title: string };

/** `with`: the saves that come back beside it (Undo of a song of yours whose catalog twin went with it, hostile review
 *  2's H3); only ever in a restore body, which a client sends back as it is. */
export type SaveBody = { target: SaveTarget; source: StoredSource; savedAt: string | null; with?: SaveBody[] };
/** Why a save left: only ever the person taking it out (the founder, 12-05: nothing settles). An old body's "playlist" or
 *  "bought" reads as that too; no client sends them (the phones confirmed, 12-05). */
export type RemoveReason = "removed";
export type RemoveBody = { kind: SaveKind; id: string; reason: RemoveReason };

const text = (v: unknown, max = 500): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};
const posInt = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,10}$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : null;
};

/** A source as a client sends it; anything unreadable becomes "unknown", never a refusal. */
export function parseSource(v: unknown, now: Date = new Date()): StoredSource {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const kind = SOURCE_KINDS.includes(o.kind as SourceKind) ? (o.kind as SourceKind) : "unknown";
  const station = kind === "radio" ? text(o.stationId, 200) : null;
  const atRaw = text(o.at, 40);
  const at = atRaw && !Number.isNaN(Date.parse(atRaw)) && Date.parse(atRaw) <= now.getTime() + 60_000 ? new Date(atRaw).toISOString() : undefined;
  return { kind, ...(station && SLUG.test(station) ? { stationId: station } : {}), ...(at ? { at } : {}) };
}

/** A POST body, or why it can't be read. */
export function parseSaveBody(v: unknown, now: Date = new Date()): SaveBody | { error: string } {
  const main = parseOneSave(v, now);
  if ("error" in main) return main;
  const also = (v as Record<string, unknown>).with;
  if (!Array.isArray(also) || also.length === 0) return main;
  // a restore's companions: at most two, each a plain save of its own, never carrying companions of its own
  const companions = also.slice(0, 2).map((c) => parseOneSave(c, now));
  const bad = companions.find((c): c is { error: string } => "error" in c);
  return bad ? { error: `with: ${bad.error}` } : { ...main, with: companions as SaveBody[] };
}

function parseOneSave(v: unknown, now: Date): SaveBody | { error: string } {
  if (!v || typeof v !== "object") return { error: "a body is needed" };
  const o = v as Record<string, unknown>;
  const source = parseSource(o.source, now);
  const savedRaw = text(o.savedAt, 40);
  const savedAt = savedRaw && !Number.isNaN(Date.parse(savedRaw)) ? new Date(Math.min(Date.parse(savedRaw), now.getTime())).toISOString() : null;
  switch (o.kind) {
    case "song": {
      const localId = text(o.localId, 40)?.toLowerCase() ?? null;
      if (localId) {
        if (!LOCAL_ID.test(localId)) return { error: "localId is the library's 32-character id" };
        const title = text(o.title);
        const artist = text(o.artist);
        // its title, at least: the owned store's snapshot can lack the artist, and Undo puts back what the read showed
        if (!title) return { error: "a song from your library needs its title" };
        const mbid = text(o.mbid, 40)?.toLowerCase() ?? null;
        return { target: { kind: "song", library: { localId, mbid: mbid && MBID.test(mbid) ? mbid : null, title, artist, album: text(o.album) } }, source, savedAt };
      }
      const trackId = posInt(o.id);
      return trackId ? { target: { kind: "song", trackId }, source, savedAt } : { error: "a song needs its id or localId" };
    }
    case "record": {
      const albumId = posInt(o.id);
      if (albumId) return { target: { kind: "record", albumId }, source, savedAt };
      const slug = text(o.slug, 200);
      if (slug) return SLUG.test(slug) ? { target: { kind: "record", slug }, source, savedAt } : { error: "not a record's slug" };
      const title = text(o.title);
      const artist = text(o.artist);
      return title && artist ? { target: { kind: "record", byName: { title, artist } }, source, savedAt } : { error: "a record needs its id, slug, or title and artist" };
    }
    case "artist": {
      const slug = text(o.id, 200);
      if (slug) return SLUG.test(slug) ? { target: { kind: "artist", slug }, source, savedAt } : { error: "an artist's id is their slug" };
      const name = text(o.name);
      return name ? { target: { kind: "artist", name }, source, savedAt } : { error: "an artist needs their id or name" };
    }
    case "air_song": {
      // as the station gave it, or by the id the read named it with (["artist","title"], lib/radio/air-songs.ts)
      let artist = text(o.artist);
      let title = text(o.title);
      const id = text(o.id, 600);
      if ((!artist || !title) && id) {
        try {
          const v = JSON.parse(id) as unknown;
          if (Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "string") [artist, title] = [text(v[0]), text(v[1])];
        } catch {
          /* not an id */
        }
      }
      return artist && title ? { target: { kind: "air_song", artist, title }, source, savedAt } : { error: "a radio song needs its artist and title, or its id" };
    }
    default:
      return { error: "kind is song, record, artist or air_song" };
  }
}

/** A DELETE body, or why it can't be read. */
export function parseRemoveBody(v: unknown): RemoveBody | { error: string } {
  if (!v || typeof v !== "object") return { error: "a body is needed" };
  const o = v as Record<string, unknown>;
  if (!SAVE_KINDS.includes(o.kind as SaveKind)) return { error: "kind is song, record, artist or air_song" };
  const id = text(o.id, 600);
  if (!id) return { error: "id is the save's id, as the read gave it" };
  return { kind: o.kind as SaveKind, id, reason: "removed" };
}

/** A song's id in the read: ours by its catalog number, the library's as "local:" and its local id. */
export const songId = {
  catalog: (trackId: number) => String(trackId),
  library: (localId: string) => `local:${localId}`,
  parse(id: string): { trackId: number } | { localId: string } | null {
    if (id.startsWith("local:")) {
      const l = id.slice(6).toLowerCase();
      return LOCAL_ID.test(l) ? { localId: l } : null;
    }
    const n = posInt(id);
    return n ? { trackId: n } : null;
  },
};

/** Two songs are the same song when their artist and title match, case and spacing aside. */
export function songKey(artist: string | null | undefined, title: string | null | undefined): string {
  const n = (s: string | null | undefined) => (s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return `${n(artist)}\u0000${n(title)}`;
}
