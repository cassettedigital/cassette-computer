"use client";

/**
 * The record's Save key (the founder, 2026-11-23, board #1162): "+ Save", then "✓ Saved" once kept, and a second
 * press takes it back, as a station's Save does. A saved record you don't own is the wishlist (/api/shop/wishlist,
 * the store's own line, never the library), and it waits in Saved for later at the top of Discover. A record that
 * is the person's own shows no key: it's theirs already (Opener leaves it out).
 *
 * On the shared outlined Button beside Preview and Buy, in every window. It flips at once and puts it back if
 * the save fails; signed out, a press goes to sign-in and back. `round`: the same key as its glyph alone in a
 * circle, for a cover's actions (CoverActions.tsx): Cassette's glass ("glass"; saved, it turns to the paper's light),
 * or a partner page's own fill ("fill", or true), or the page's own line ("line": a song row's key, CoverActions' row
 * form). `song` instead of a record: a song heard on the radio that we can't name yet, kept as the song itself
 * (lib/follows.ts "air_song", through /api/follows), so every cover can offer Save. `track`: a song from a record we
 * carry, the one a song row shows, kept as that song (a saved catalog song, /api/sync/saved-songs, never the library).
 */

import { useEffect, useState } from "react";
import { Button } from "@/app/_taste/Button";
import { Say, Glyph } from "@discovery/cassette-kit";

export function SaveRecord({
  albumId,
  slug,
  song,
  track,
  title,
  signedIn,
  initial,
  round = false,
}: {
  albumId?: number;
  slug?: string;
  /** a song we can't name yet: its saved-song id, and the station it was heard on */
  song?: { id: string; station: string };
  /** a song from a record we carry (its catalog track id): Save keeps the song, not its record */
  track?: number;
  title: string;
  signedIn: boolean;
  initial: boolean;
  round?: boolean | "glass" | "fill" | "line";
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  // the page can learn it later (a song's save is asked for once the page is up)
  useEffect(() => setOn(initial), [initial]);
  const toggle = async () => {
    if (!signedIn) {
      const back = song || track != null ? `${window.location.pathname}${window.location.search}` : `/album/${slug}`;
      window.location.href = `/sign-in?callbackUrl=${encodeURIComponent(back)}`;
      return;
    }
    if (busy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      const res = track != null
        ? await fetch("/api/sync/saved-songs", {
            method: next ? "POST" : "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ track_id: track }),
          })
        : song
        ? await fetch("/api/follows", {
            method: next ? "POST" : "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "air_song", id: song.id, source: `radio:${song.station}` }),
          })
        : await fetch("/api/shop/wishlist", {
            method: next ? "POST" : "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ album_id: albumId }),
          });
      if (!res.ok) setOn(!next);
    } catch {
      setOn(!next);
    } finally {
      setBusy(false);
    }
  };
  if (round) {
    return (
      <Button
        look={round === "glass" || round === "line" ? round : "fill"}
        round
        icon={<Glyph name={on ? "check" : "plus"} size={14} />}
        aria-pressed={on}
        aria-label={on ? `Saved ${title}. Remove it` : `Save ${title}`}
        onClick={toggle}
      />
    );
  }
  return (
    <Button
      look="line"
      give="word"
      icon={<Glyph name={on ? "check" : "plus"} size={14} />}
      aria-pressed={on}
      aria-label={on ? `Saved ${title}. Remove it` : `Save ${title}`}
      onClick={toggle}
      states={[<Say key="save" whole="Save" />, <Say key="saved" whole="Saved" />]}
    >
      <Say whole={on ? "Saved" : "Save"} />
    </Button>
  );
}
