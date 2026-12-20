/**
 * One Home (founder, 2026-10-28): the shape of the answer every device draws. The cloud makes Home
 * once, rows, order, names and contents, from every device's plays; the iPhone, the Mac app and
 * CarPlay draw it, each showing only what it holds.
 *
 * Everything travels in ids every device already shares: a record as its songs' Cassette ids (one
 * the device holds is enough to find it, the way made for you sends songs), a playlist by its cloud
 * id, a station by its slug on the dial, an artist by name and a few of their songs.
 *
 * A row's `shout` and `answer` are its name as drawn ("Playlists" / "made for you"; an answer only when its words add something, C-accent); devices style them
 * (the phone sets the shout in capitals). No row carries a reason line: the name says it (founder).
 */

/** Bump when the answer's shape changes in a way an older device can't read. */
import type { ImageRef } from "@discovery/cassette-kit/images";

export const HOME_VERSION = 1;

/** A record, as every device finds it: by its songs. `key` is made-for-you's album key. */
export type HomeRecord = { key: string; title: string; artist: string; year: number | null; songs: string[] };

/** An artist, found on a device by any of the songs listed. */
export type HomeArtist = { key: string; name: string; songs: string[] };

/** A record from the catalog, not the person's own: one of their followed artists' new records (the "new" row). It
 *  opens the record's page; the phones and the Mac draw it from these fields alone: the phones from `coverRef`, the
 *  image ladder's reference (null when the ladder can't serve it), the Mac's window from the stored `cover`. */
export type HomeNewRecord = {
  id: number;
  slug: string;
  title: string;
  artist: string;
  artistSlug: string | null;
  cover: string | null;
  coverRef: ImageRef | null;
  released: string;
};

/** A made-for-you playlist (or the Nostalgia mix), in the made-for-you route's own shape. */
export type HomeMix = {
  id: string;
  kind: string;
  title: string;
  subtitle: string | null;
  color: string | null;
  cover: { key: string; variant: string; url: string } | null;
  /** The drawn cover's image-ladder reference (`{rung}` for its size), so a phone asks the size its frame needs
   *  (board #1571); null with no cover. The Mac's window draws `cover.url`. */
  coverRef: ImageRef | null;
  songs: string[];
  artists: number;
};

/** One of your playlists. `coverRef` is the cover's image-ladder reference (a drawn cover's `{rung}`, an upload's
 *  ladder; null for a preset the phones carry), so a phone asks the size its frame needs (board #1571). */
export type HomePlaylist = { id: string; name: string; songs: number; cover: string | null; coverRef: ImageRef | null; lastPlayedAt: string | null };

/** The shelves All shelves holds: never on Home (the founder, 2026-12-18: "Special shelves should be very rare"). */
export type ShelfKind = "loud" | "quiet" | "bops" | "nostalgia" | "corner";

export type HomeShelf = {
  /** stable for the day: "loud", "corner:pop punk", "nostalgia:1997-2003" */
  id: string;
  kind: ShelfKind;
  shout: string;
  answer: string;
  /** in the order drawn */
  records: HomeRecord[];
  /** Nostalgia's mix of songs from its years, drawn before its records; else null */
  mix: HomeMix | null;
  /** always false since 2026-12-18 (no shelf of these is on Home); kept for the phones that read it */
  onHome: boolean;
};

/**
 * `joins`: the id of the row this one is drawn with, as its second half, under that row's name (the founder, 2026-12-18:
 * one Lately row, Resume first, then On repeat; one Playlists row, yours first, then made for you). A device that reads it
 * draws the two as one row; one that doesn't draws two rows, each under its own name, as before. Optional, so no phone
 * misreads it (a new field never bumps HOME_VERSION).
 */
type Named = { id: string; shout: string; answer: string; joins?: string };

export type HomeRow =
  | (Named & { kind: "resume"; record: HomeRecord | null; song: string | null; playlist: string | null })
  | (Named & { kind: "records"; records: HomeRecord[] })
  | (Named & { kind: "mixes"; mixes: HomeMix[] })
  | (Named & { kind: "playlists"; playlists: HomePlaylist[] })
  /** `like`: a suggested station's records it sounds like, by station (lib/radio/home-picks); saved
      stations and a turn on the rest of the dial carry none. Optional: the phone reads the order alone. */
  | (Named & { kind: "stations"; stations: string[]; like?: Record<string, HomeRecord[]> })
  | (Named & { kind: "artists"; artists: HomeArtist[] })
  /** New from artists you follow (owning a record of theirs, or chosen): catalog records, not yours (board #1162).
      An app that doesn't know the kind leaves the row out. */
  | (Named & { kind: "new"; records: HomeNewRecord[] })
  | (Named & { kind: "all-shelves"; count: number })
  /** A playlist or album the person dropped on Home (HomePrefs pins), id "pin:<kind>:<id>", under Playlists unless
      they moved it. One of `playlist` and `record` is set. Not drawn by an app that doesn't know the kind. */
  | (Named & { kind: "pin"; playlist: HomePlaylist | null; record: HomeRecord | null });

export type HomeAnswer = {
  version: number;
  /** when this answer was made (ISO) */
  madeAt: string;
  /** the listener's calendar day and part of the day it was made for */
  day: string;
  slot: string;
  /** the day the day's playlists belong to (it turns at 4 am) */
  madeOn: string;
  /** Home, top to bottom. Rows a device can't fill from what it holds, it hides. */
  rows: HomeRow[];
  /** every shelf made today, for All shelves */
  shelves: HomeShelf[];
};

/**
 * What a person has chosen about their Home (the founder's choices, 2026-12-18, card #1822), kept in the cloud like Your
 * stores (home_prefs, drizzle/0153_home_prefs.sql; lib/home/prefs-store.ts), so every device draws the same Home. The
 * window's Edit Home writes them through /api/sync/home/prefs; lib/home/prefs.ts readHomePrefs makes anything stored or
 * sent whole and safe. The composer, not a device, holds the locks (prefs.ts arrangeRows): Lately stays first and can't
 * be hidden, your playlists can't be hidden, Radio stays below every music row, and hiding never touches the library:
 * every choice here changes only what Home shows.
 */
export type HomePrefs = {
  /** what the window opens to */
  openTo: "home" | "albums";
  /** row ids, top to bottom (a pin's too); a row it doesn't name keeps its default place */
  order: string[];
  /** row ids left off Home (never "resume", "on-repeat" or "playlists") */
  hidden: string[];
  /** a playlist (its cloud id) or album (its record key) dropped on Home: drawn under Playlists, as a row "pin:<kind>:<id>" */
  pins: Array<{ kind: "playlist" | "album"; id: string }>;
  /** the made-for-you playlists, under yours in Playlists */
  madeForYou: boolean;
  /** "less like this": a record (its key) or an artist (its name) the finding rows leave out, since `at` (ISO) */
  less: Array<{ kind: "record" | "artist"; key: string; at: string }>;
  /** record keys Lately's records leave out (Resume, where you left off, still shows) */
  notInLately: string[];
  /** the window's rail: its library keys (Playlists, Stations, Albums) in the person's order, and the kinds left out
      (the founder, 2026-12-19: "I'd just love to be able to reorder them and/or even hide them"); one kind always shows */
  library: { order: LibraryKindId[]; hidden: LibraryKindId[] };
};
/** The kinds the rail's library lists, in today's order. */
export const LIBRARY_KINDS = ["playlist", "station", "album"] as const;
export type LibraryKindId = (typeof LIBRARY_KINDS)[number];

export const HOME_PREFS: HomePrefs = { openTo: "home", order: [], hidden: [], pins: [], madeForYou: true, less: [], notInLately: [], library: { order: [], hidden: [] } };
