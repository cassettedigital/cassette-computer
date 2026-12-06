import type { Metadata } from "next";
import { SavedSongsPage } from "./SavedSongs";

export const metadata: Metadata = { title: "Saved songs" };

/** Saved songs, the saved-songs playlist, opened from its tile pinned first in Playlists (round Save, 12-05). */
export default function DeskSavedSongs() {
  return <SavedSongsPage />;
}
