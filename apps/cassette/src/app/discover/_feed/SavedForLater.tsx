"use client";

/**
 * Saved for later, Discover's second view (views.tsx switches them from the title; the founder, 2026-11-23): what you
 * saved and don't own yet (lib/saves.ts). It lives here, with discovery, never in the library: a record or song you
 * don't own can only play as a preview, and nothing in a person's library plays YouTube. Signed out there is only the
 * day's page.
 *
 * The saved pane is the house's own parts, one section each, in the order a person comes back for them:
 *
 *   Artists   their face and name as the artist page's rows draw them; one with a record out lately says "New: <it>"
 *   Records   the cover grid, each a door to its page (Preview and Buy are there)
 *   Songs     search's song rows: a press previews the song, Buy and Save as every song row has them (Save shows it
 *            kept, and a press takes it back out), its arrow opens the record
 *   From the radio   songs saved off a station that we can't name yet, the same rows and keys: a press looks for the
 *            song, Buy searches each store for it (the founder, 2026-11-25: "even if we don't have it, I still want to
 *            save it")
 *
 * Nothing saved yet, the pane says quietly what it is for and how something gets here (a section head and a line, not a
 * page's headline under Discover's title). The same drawing in the website and
 * the Mac app.
 */

import Link from "next/link";
import { ArtistRows } from "@/app/_taste/ArtistRows";
import { RecordGrid } from "@/app/_taste/RecordGrid";
import { SectionHead } from "@discovery/cassette-kit";
import { SongList, type SongItem } from "@/app/_taste/SongList";
import { albumHref, searchFor } from "@/app/_taste/links";
import type { Playable } from "@/app/_taste/play";
import type { SavedForLater as Saved, SavedHeard, SavedSong } from "@/lib/saves-types";
import songs from "@/app/_taste/songs.module.css";
import o from "./order.module.css";
import { Glyph } from "@discovery/cassette-kit";

/** A saved song's preview: the page's own look-up (search's), so a press plays it in the dock. */
async function lookUp(x: SavedSong): Promise<Playable | null> {
  try {
    const res = await fetch(`/api/preview/youtube?trackId=${encodeURIComponent(String(x.trackId))}`);
    const data = (await res.json()) as { videoId?: string | null; fallbackVideoIds?: string[] };
    if (!data?.videoId) return null;
    return {
      trackId: x.trackId,
      title: x.title,
      artist: x.artist,
      artistSlug: "",
      album: x.albumTitle,
      albumSlug: x.albumSlug || null,
      cover: x.cover,
      videoId: data.videoId,
      fallbackVideoIds: data.fallbackVideoIds ?? [],
      seconds: null,
    };
  } catch {
    return null;
  }
}

/** The songs, each with Buy and Save (kept: a press takes it back out, and back in) and the way to its record. */
function Songs({ list, keys }: { list: SavedSong[]; keys: boolean }) {
  const items: SongItem[] = list.map((x) => ({
    key: x.trackId,
    title: x.title,
    meta: [x.artist, x.albumTitle].filter(Boolean).join(" · "),
    cover: x.cover,
    sleeve: x.albumTitle || x.title,
    seconds: null,
    play: null,
    resolve: () => lookUp(x),
    own: keys && x.own ? { track: x.own, saved: true } : undefined,
    end: (
      <Link className={songs.key} href={albumHref(x.albumSlug)} aria-label={`Go to ${x.albumTitle || "its album"}`} title="Go to the album">
        <Glyph name="arrow" />
      </Link>
    ),
  }));
  return <SongList items={items} />;
}

/** Songs saved off the radio that we can't name yet: the same rows and keys, a press looks for the song. */
function Heard({ list, keys }: { list: SavedHeard[]; keys: boolean }) {
  const items: SongItem[] = list.map((x) => ({
    key: x.id,
    title: x.title,
    meta: [x.artist, x.station ? `heard on ${x.station}` : null].filter(Boolean).join(" · "),
    cover: null,
    sleeve: x.title,
    seconds: null,
    play: null,
    open: () => void (window.location.href = searchFor({ artist: x.artist, title: x.title })),
    openLabel: `Look for ${x.title}`,
    own: keys ? { song: { id: x.id, artist: x.artist, title: x.title, find: [], station: x.stationSlug ?? "" }, saved: true } : undefined,
  }));
  return <SongList items={items} />;
}

/** What you saved and don't own yet, one house section each. `rowKeys`: the song rows' Buy and Save, the website's
 *  for now (the Mac window keeps its rows as they were until Buy there is checked opening in the person's browser). */
export function SavedPane({ saved, rowKeys = true }: { saved: Saved; rowKeys?: boolean }) {
  const artists = [...saved.artists.filter((a) => a.latest), ...saved.artists.filter((a) => !a.latest)];
  const heard = saved.heard ?? [];
  if (artists.length + saved.records.length + saved.songs.length + heard.length === 0) {
    // a quiet invite in the tab's own column, never a page's worth of headline under Discover's title
    return (
      <section className={o.savedEmpty} aria-label="Saved for later">
        <SectionHead>Nothing saved yet</SectionHead>
        <p>Save an artist, a record or a song you don&rsquo;t own yet, from its page or from search, and it waits here to come back to.</p>
      </section>
    );
  }
  return (
    <div className={o.saved}>
      {artists.length > 0 && (
        <section aria-label="Saved artists">
          <SectionHead>Artists</SectionHead>
          <ArtistRows
            rows={artists.map((a) => ({ slug: a.slug, name: a.name, photo: a.photo, cover: a.cover, line: a.latest ? `New: ${a.latest.title}` : undefined }))}
            wholeRows={false}
          />
        </section>
      )}
      {saved.records.length > 0 && (
        <section aria-label="Saved records">
          <SectionHead>Records</SectionHead>
          <RecordGrid records={saved.records.map((r) => ({ slug: r.slug, title: r.title, cover: r.cover, meta: r.artist }))} />
        </section>
      )}
      {saved.songs.length > 0 && (
        <section aria-label="Saved songs">
          <SectionHead>Songs</SectionHead>
          <Songs list={saved.songs} keys={rowKeys} />
        </section>
      )}
      {heard.length > 0 && (
        <section aria-label="Saved from the radio">
          <SectionHead>From the radio</SectionHead>
          <Heard list={heard} keys={rowKeys} />
        </section>
      )}
    </div>
  );
}

