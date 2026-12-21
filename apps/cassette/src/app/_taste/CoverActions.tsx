"use client";

/**
 * A record's own actions over its cover (growth plan, 2026-11-25; the founder: "floating things like this or save
 * or whatever on hover - put it on top of the album on hover ... a much more controlled and predictable container
 * and system for our partners"): Buy at the cover's foot on the left, Save on the right, the album page's own two
 * keys in their cover form. Buy opens the album page's own store menu (every store, its price, your store lit, and
 * the station's share where there is one), so a record offers itself the same way wherever it's met.
 *
 * The part is the whole overlay, not just the keys: it lays itself over the top square of its host (the cover: the
 * kit Tile's art, RecordGrid's cover), so every host's cover moves alike. While the host is pointed at or focused, a
 * shade rises in the cover's foot and the keys slide up into it from under the cover's edge, never
 * moving the tile; a touch screen opens the record's page for them instead. The host only places it, as a direct
 * child of a positioned box whose top square is the cover; a host whose card is bigger than its cover (a partner's
 * playlist card) marks the card `data-cover-host` so pointing anywhere on it raises them. `shown` raises them for
 * good, pointer or not (the one a pitch shows as if pointed at). Save's wrap is marked `data-save`: on a kit tile
 * whose play key shares the cover (a station's song on now), Save sits in the cover's top-right corner, so play keeps
 * the bottom right and Buy the bottom left (the founder, 2026-12-16, card 1648: "B, top right"; tile.module.css).
 *
 * Every cover offers the same two keys (the founder, 2026-11-25, "A: same keys"), so a hover never has to be read
 * afresh. `song` is a song the radio played whose record we can't name yet: Buy opens the same menu with each store
 * searched for it (lib/radio/find-shape.ts), and Save keeps the song itself (lib/follows.ts "air_song"), heard on the
 * `song.station`, until the play log names its record (#1014).
 *
 * `look`: Cassette's own keys are glass, made of what a cover's play disc is made of, and Buy's stores open on the
 * dark glass a dark key opens. A partner's page passes `fill` and sets the key tokens around it (the station pitch's
 * showcase), and its stores open on its page's `paper`. `of` "song": the host shows a song, not the record (a
 * station's Just played), so the stores name the record they sell.
 *
 * `form` "row" is the same two keys at the end of a song row (the founder, 2026-11-26: "Now do song rows the same
 * way"; SongList and the album page's tracklist): no shade and no square, just Buy and Save in the row's own room,
 * growing in on the same spring while the row is pointed at or holds the focus. A row is paper, not art, and a list
 * has a pair on every song, so both are outlined, a step quieter than the album page's head (the founder, 2026-11-27:
 * a filled Buy on every song "feels kinda in-your-face"; an outline "a bit more secondary"). A touch screen, which
 * can't point, keeps Save in sight with no ring and leaves Buy to the record's page, as a cover does. The host row
 * marks itself `data-row-host`. `shown` keeps them in sight for good, Buy too, on any screen (the player's rail).
 *
 * A row shows a song, and the thing pointed at is the thing bought: a cover's Buy sells the record, a row's sells the
 * song (the founder, 2026-11-27: "when you're perusing tracks on an album view, it feels more about the single ...
 * default to digital and buying the single, but also make it easy to buy the whole album"; lib/song-buy.ts). `track`
 * says which catalog song: Buy opens a menu headed by the song, its own rows first, then its record's stores under the
 * record's name; Save keeps the song, never the record. A song we can't name (`song`) in a row is searched for alike.
 */

import type { ReactNode } from "react";
import { useSession } from "next-auth/react";
import { BuyMenu } from "@/app/(taste)/album/[slug]/BuyMenu";
import { SaveRecord } from "@/app/(taste)/album/[slug]/SaveRecord";
import type { BuyOption } from "@/app/(taste)/album/[slug]/types";
import { songBuy } from "@/lib/song-buy";
import type { Surface } from "@/lib/app-surface";
import c from "./cover-actions.module.css";

/** A song we can't name yet: the song as the station gave it (its saved-song id, airSongId), and where to look for it. */
export type CoverSong = { id: string; artist: string; title: string; find: BuyOption[]; station: string };

type Stores = { options: BuyOption[]; pick: string | null; apple: boolean };

/** A song a row shows: its catalog track id (what Save keeps), the song's own stores (lib/song-buy.ts), and the record
 *  it's on where we show one, with that record's stores (null: it has none; left out: asked for when Buy is warmed). */
export type CoverTrack = {
  id: number;
  title: string;
  buy: Stores | null;
  record: { slug: string; title: string; buy?: Stores | null } | null;
};

export type CoverRecord = {
  id: number;
  slug: string;
  title: string;
  buy: { options: BuyOption[]; pick: string | null; apple: boolean };
};

export function CoverActions({
  record,
  song,
  track,
  form = "cover",
  station = null,
  saved = false,
  look = "glass",
  paper,
  of = "record",
  shown = false,
  save = true,
  tip,
  menu,
  surface,
  bare = false,
  after,
}: {
  /** a record we carry, or (`song`) a song we can't name yet: one of the two */
  record?: CoverRecord;
  song?: CoverSong;
  /** a song a row shows (`form` "row"): Buy and Save the song */
  track?: CoverTrack;
  /** over a cover (the whole overlay), or at the end of a song row */
  form?: "cover" | "row";
  station?: { name: string; thanks: string | null } | null;
  /** whether the person has saved it already, where the host knows */
  saved?: boolean;
  /** Cassette's glass, or a partner page's own fill (its key tokens) */
  look?: "glass" | "fill";
  /** a partner page's paper, for its own keys' store menu to open on (left out, it follows the device) */
  paper?: "light" | "dark";
  /** what the host's tile shows: the record itself, or a song from it */
  of?: "record" | "song";
  /** raised for good, as if pointed at */
  shown?: boolean;
  /** Save beside Buy; a partner's own page leaves it out (its own favourites stay its own), and Buy keeps its chevron */
  save?: boolean;
  /** the "?" at the head of Buy's stores, in the page's own words (a partner's: its own feature, not ours) */
  tip?: string;
  /** Buy's stores are shown elsewhere on the page, open (a station's pitch draws them beside the cover): Buy only
      closes and opens them, its chevron saying which (the kit Menu's `away`) */
  menu?: { open: boolean; onOpenChange: (open: boolean) => void };
  /** where it's drawn, for Buy: the window's ("desk") hands a store to the browser, as every Buy in the window does */
  surface?: Surface;
  /** a row's Save with nothing behind it, where it sits among bare glyph keys (the player's share and enlarge:
      C-glyph-keys, the founder's 2026-12-13 question about a ringed Save beside a bare •••); a song row keeps its line */
  bare?: boolean;
  /** a row's own last key after Save, growing in with the pair (a song row's share, where the song has a video) */
  after?: ReactNode;
}) {
  const { status } = useSession();
  const signedIn = status === "authenticated";
  const row = form === "row";
  // a row sells the song (a song we can't name too, searched for as a song), a cover the record
  const buy = track
    ? track.buy
    : record
      ? record.buy
      : song
        ? row
          ? songBuy({ artist: song.artist, title: song.title, apple: false })
          : { options: song.find, pick: null, apple: false }
        : null;
  if (!buy && !track) return null;
  const buys = !!buy && (buy.options.length > 0 || buy.apple);
  // what heads Buy's stores: a row's song; over a cover that shows a song (Just played), the record it's from
  const name = row ? (track?.title ?? song?.title) : record ? (of === "song" ? record.title : undefined) : song?.title;
  const keyLook = row ? "line" : look;
  const keys = (
    <>
      {buys && buy ? (
        <BuyMenu
          slug={track?.record?.slug ?? record?.slug ?? ""}
          options={buy.options}
          pick={buy.pick}
          apple={buy.apple}
          signedIn={signedIn}
          face="cover"
          look={keyLook}
          station={station}
          paper={keyLook === "glass" ? undefined : paper}
          name={name}
          song={row ? { id: track?.id ?? null, record: track?.record ?? null } : undefined}
          early={shown}
          tip={tip}
          away={!!menu}
          open={menu?.open}
          onOpenChange={menu?.onOpenChange}
          surface={surface}
        />
      ) : (
        <span />
      )}
      {!save ? null : track ? (
        <SaveRecord track={track.id} title={track.title} signedIn={signedIn} initial={saved} round={bare ? "word" : "line"} />
      ) : record ? (
        <span className={c.save} data-save="">
          <SaveRecord albumId={record.id} title={record.title} signedIn={signedIn} initial={saved} round={look} />
        </span>
      ) : song ? (
        <span className={c.save} data-save="">
          <SaveRecord song={{ id: song.id, station: song.station }} title={song.title} signedIn={signedIn} initial={saved} round={row ? "line" : look} />
        </span>
      ) : null}
    </>
  );
  if (row) {
    return (
      <span className={c.row} data-shown={shown || undefined}>
        {keys}
        {after ? <span className={c.after}>{after}</span> : null}
      </span>
    );
  }
  return (
    <span className={c.over} data-look={look} data-shown={shown || undefined} data-alone={!save || undefined}>
      <span className={c.keys}>{keys}</span>
    </span>
  );
}
