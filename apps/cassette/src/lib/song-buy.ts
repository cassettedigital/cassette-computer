/**
 * Where to buy one song (the founder, 2026-11-27): Buy on a cover buys the record, Buy on a song row buys the song, and
 * a song is bought first as a download whatever store a person keeps for records ("default to digital and buying the
 * single, but also make it easy to buy the whole album from a pane like this"). These are the song's own rows, the top
 * of its menu: Apple, where its download of the song alone is asked for when a person points at Buy (api/song/[id]/apple)
 * and, until it answers or when it has none, searched for the song; and Bandcamp searched for the song. The record's
 * own stores follow under the record's name (BuyMenu's `song.record`). Never Last.fm, never Deezer. Pure, so a client
 * list (the album page's tracklist, the player's rail) and the server (lib/song-own.ts) build the same menu.
 */

import type { BuyOption } from "@/app/(taste)/album/[slug]/types";

export type SongBuy = { options: BuyOption[]; pick: string; apple: boolean };

/** `apple`: whether Apple's download of the song can be asked for (a catalog song); a song we can't name only searches. */
export function songBuy(s: { artist: string; title: string; apple: boolean }): SongBuy {
  const q = encodeURIComponent(`${s.artist.trim()} ${s.title.trim()}`.trim());
  return {
    options: [
      { key: "apple", group: "Digital", store: "Apple", what: "Search for this song", price: null, href: `https://music.apple.com/us/search?term=${q}`, external: true, sponsored: false },
      { key: "bandcamp", group: "Digital", store: "Bandcamp", what: "Search for this song", price: null, href: `https://bandcamp.com/search?q=${q}&item_type=t`, external: true, sponsored: false },
    ],
    pick: "apple",
    apple: s.apple,
  };
}

/**
 * The song's rows as the menu shows them above its record's: a store the record's rows already hold (the artist's own
 * Bandcamp page sells the song too) is left to the record's, except Apple, whose song and whole record are two buys.
 */
export function songRows(song: readonly BuyOption[], record: readonly BuyOption[]): BuyOption[] {
  return song.filter((o) => o.key === "apple" || !record.some((r) => r.key === o.key));
}
