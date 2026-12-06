"use client";

/**
 * Your saved songs, as the cloud's Saved has them (the founder, 12-05: Saved › Yours › Songs is the saved-songs
 * playlist): newest first, for Saved songs, pinned first in Playlists, and its own page. One read of the cloud's Saved,
 * as SavedHere's, asked again whenever the internet comes back; null until it answers, so the tile shows only once
 * there's something in it.
 */

import { useEffect, useState } from "react";
import type { SaveItem, SavedKeys, SavedList } from "@/lib/saved/shape";
import { useOnline } from "./network";

export function useSavedSongList(): SaveItem[] | null {
  const online = useOnline();
  const [songs, setSongs] = useState<SaveItem[] | null>(null);
  useEffect(() => {
    if (!online) return;
    let alive = true;
    fetch("/api/saves?v=2", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<SavedList>) : null))
      .then((d) => {
        if (alive && d && Array.isArray(d.saves)) setSongs(d.saves.filter((x) => x.kind === "song" && x.owned));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [online]);
  return songs;
}

/** How many: the Saved songs tile's count, from the light read (hostile review 2, H4: the Playlists page never reads the
 *  whole of Saved); 0 until the cloud answers. */
export function useSavedSongCount(): number {
  const online = useOnline();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!online) return;
    let alive = true;
    fetch("/api/saves?v=2&keys=1&yours=1", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<SavedKeys>) : null))
      .then((d) => {
        if (alive && d && typeof d.songsOfYours === "number") setCount(d.songsOfYours);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [online]);
  return count;
}
