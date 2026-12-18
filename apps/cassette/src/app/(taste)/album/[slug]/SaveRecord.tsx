"use client";

/**
 * Save on the website, for a record, a song, or a song heard on the radio that we can't name yet (round Save, card
 * 1381): the kit's one Save key (SaveKey), the bookmark, outline until saved and then filled. It saves whatever is in
 * front of you, owned or not, into Saved, the one place you come back to (/saved); a record you own is saved too
 * (Saved › Yours › Records). A second press takes it back out.
 *
 * Every Save on a page reads one shared answer of what's saved (saved/client.ts), so a cover's key shows its state
 * as a song row's does; `initial` is what the page drew it with until that answer lands. It flips at once and is put
 * back if the cloud says no; signed out, a press goes to sign-in and back to the page it was pressed on. Where the save goes is the cloud's
 * business (POST and DELETE /api/saves), and where it was made (Discover, a station, a page) goes with it.
 *
 * `round`: the bookmark alone in a circle, for a cover's actions (CoverActions.tsx): Cassette's glass ("glass"), a
 * partner page's own fill ("fill", or true), the page's own line ("line": a song row's key, CoverActions' row form), or
 * nothing behind it ("word": the player's Save among its bare glyph keys, C-glyph-keys).
 * `song`: a song we can't name yet, kept as the song itself; `track`: a song from a record we carry.
 */

import { SaveKey } from "@discovery/cassette-kit";
import { removeIt, saveIt, useSaved, type SaveRequest } from "@/app/_taste/saved/client";

/** What a Save key saves, as the cloud names it: its key in the shared answer, and the body that saves it. */
export function saveTarget(t: { albumId?: number; song?: { id: string; station: string }; track?: number }): { key: string; kind: string; id: string; body: SaveRequest } | null {
  if (t.track != null) return { key: `song:${t.track}`, kind: "song", id: String(t.track), body: { kind: "song", id: String(t.track) } };
  if (t.song) {
    // the song as the station gave it, by its id (the cloud reads the artist and title from it)
    return {
      key: `air_song:${t.song.id}`,
      kind: "air_song",
      id: t.song.id,
      body: { kind: "air_song", id: t.song.id, ...(t.song.station ? { source: { kind: "radio", stationId: t.song.station } } : {}) },
    };
  }
  if (t.albumId != null) return { key: `record:${t.albumId}`, kind: "record", id: String(t.albumId), body: { kind: "record", id: String(t.albumId) } };
  return null;
}

export function SaveRecord({
  albumId,
  song,
  track,
  title,
  signedIn,
  initial,
  round = false,
}: {
  albumId?: number;
  /** a song we can't name yet: its saved-song id, and the station it was heard on */
  song?: { id: string; station: string };
  /** a song from a record we carry (its catalog track id): Save keeps the song, not its record */
  track?: number;
  title: string;
  signedIn: boolean;
  initial: boolean;
  round?: boolean | "glass" | "fill" | "line" | "word";
}) {
  const target = saveTarget({ albumId, song, track });
  const on = useSaved(signedIn ? (target?.key ?? null) : null, initial);
  const toggle = async () => {
    // back to the page it was pressed on, whatever it saves: a record saved on its artist's page comes back there, not
    // to its own page (card 1716, BUG-1515; the founder, 2026-12-17: save a record "from the artist page")
    const back = `${window.location.pathname}${window.location.search}`;
    const signIn = () => (window.location.href = `/sign-in?callbackUrl=${encodeURIComponent(back)}`);
    if (!signedIn || !target) return void signIn();
    const done = on ? await removeIt(target.key, target.kind, target.id) : await saveIt(target.key, target.body);
    if (done === "signed-out") signIn();
  };
  const look = round === "glass" || round === "line" || round === "word" ? round : round ? "fill" : "line";
  return <SaveKey saved={on} onPress={() => void toggle()} name={title} round={!!round} look={look} />;
}
