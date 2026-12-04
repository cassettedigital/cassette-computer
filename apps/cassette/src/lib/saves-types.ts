/**
 * Saved for later's shapes (lib/saves.ts reads them; Discover's shelf and /api/saves hand them on). Types only,
 * so the browser's shelf never reaches the database code. Each picture comes twice, as the house does it: the stored
 * address the website's covers draw from (`cover`, `photo`), and beside it the image ladder's reference the phones
 * draw from (`coverRef`, `photoRef`; null when the ladder can't serve it).
 */

import type { ImageRef } from "@discovery/cassette-kit/images";
import type { CoverTrack } from "@/app/_taste/CoverActions";

/** A record as a shelf draws it: its page, its name, its artist and its cover. */
export type SavedRecord = { id: number; slug: string; title: string; artist: string; artistSlug: string | null; cover: string | null; coverRef: ImageRef | null };
/** A new record, with when it came out ("2026-11-07", or as much of it as is known). */
export type NewRecord = SavedRecord & { released: string };
export type SavedArtist = {
  slug: string;
  name: string;
  photo: string | null;
  photoRef: ImageRef | null;
  cover: string | null;
  coverRef: ImageRef | null;
  latest: NewRecord | null;
};
/** `own`: its row's Buy (the song's own stores) and Save (lib/song-own.ts), where the website draws the row */
export type SavedSong = { trackId: number; title: string; artist: string; albumSlug: string; albumTitle: string; cover: string | null; coverRef: ImageRef | null; own?: CoverTrack | null };
/** A song saved off the radio that we can't name yet (lib/follows.ts "air_song"): the song as the station gave it, and
 *  the station it was heard on. It becomes a saved song of ours once the play log names its record (#1014). */
export type SavedHeard = {
  id: string;
  title: string;
  artist: string;
  /** the station's name, and its page (what a Save made again is kept under) */
  station: string | null;
  stationSlug?: string | null;
};
export type SavedForLater = { artists: SavedArtist[]; records: SavedRecord[]; songs: SavedSong[]; heard: SavedHeard[] };

export const NOTHING_SAVED: SavedForLater = { artists: [], records: [], songs: [], heard: [] };
