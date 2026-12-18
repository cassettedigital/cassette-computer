"use client";

/**
 * Which of a page's songs the signed-in person has saved (saved catalog songs, /api/sync/saved-songs), asked once
 * when the page is up, so every song row's Save starts right on a page the server draws the same for everyone (an
 * artist's best-known songs, an album's tracklist). Null until it's known, and for anyone signed out.
 */

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { missed } from "@/lib/fetch-missed";

export function useSavedTracks(ids: readonly number[], ask = true): Set<number> | null {
  const { status } = useSession();
  const [saved, setSaved] = useState<Set<number> | null>(null);
  const key = ask && status === "authenticated" ? ids.join(",") : "";
  useEffect(() => {
    if (!key) return;
    let live = true;
    fetch(`/api/sync/saved-songs?ids=${key}`)
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d: { saved?: number[] } | null) => {
        if (live && d?.saved) setSaved(new Set(d.saved));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return saved;
}
