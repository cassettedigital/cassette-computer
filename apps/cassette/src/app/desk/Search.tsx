"use client";

/**
 * Search: everything on your Mac and in your dial, filtered as you type in the window header's search
 * (WindowHeader; "/" or Cmd-K put the cursor there; the field drives `?q=`, and this page reads it). Records and artists come from the shelf the window already holds; songs from the
 * Mac's song list, fetched once the first time you search (/api/player/desk/songs, which the paired
 * app sends to the cloud with its token); playlists and stations from the window's data.
 *
 * Every word you type has to be somewhere in the thing's name, its artist or its record, accents and
 * case aside. A song plays its record from that song on the Mac, as a song in a record's list does.
 */

import { useSearchParams } from "next/navigation";
import { useMemo, type MouseEvent } from "react";
import { EmptyInvite, Grid, SongTable, Tile, useMenu, SectionHead } from "@discovery/cassette-kit";
import { InlineLink } from "@/app/_taste/Button";
import { Art, artistCovers, trackCovers } from "./Art";
import { ArtistName } from "@/app/_taste/ArtistPicture";
import { useDesk } from "./DeskShell";
import { useOwned } from "./owned";
import { useSongs } from "./songs";
import { dragSongs } from "./drag";
import { AlbumTile, PlaylistTile, StationTile, artistCount, len, useLook, useRecordMenu, useSongsMenu } from "./Shelves";
import { DESK, deskAlbum, deskArtist, deskArtistOf, type DeskAlbum, type OwnedTrack } from "./types";
import d from "./desk.module.css";
import { unmarked } from "@discovery/cassette-kit/names";

const fold = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const matcher = (q: string) => {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return (...fields: Array<string | null | undefined>) => {
    const hay = fold(fields.filter(Boolean).join(" "));
    return words.every((w) => hay.includes(w));
  };
};

const SHOW = { records: 12, artists: 8, songs: 40 };

/** Nothing in the library or on the radio matches (#50): Empty's Invite, as the website's Search says it (design wave 5
    stop 3b). The window's Search looks through what's here, so its advice is the spelling and Discover. */
export function SearchNothing() {
  return (
    <EmptyInvite
      head="Can’t find it?"
      advice={[
        { name: "Check the spelling.", line: "Or search just part of the name." },
        {
          name: "Browse instead.",
          line: (
            <>
              <InlineLink href={`${DESK}/discover`}>Discover</InlineLink> has shelves of albums by genre and mood.
            </>
          ),
        },
      ]}
    />
  );
}

export function Search() {
  const q = (useSearchParams().get("q") ?? "").trim().slice(0, 80);
  const { shelf, playlists, stations } = useDesk();
  const owned = useOwned();
  const look = useLook();
  const songs = useSongs(q.length > 0);
  const menu = useRecordMenu();
  const songsMenu = useSongsMenu();
  const cm = useMenu();
  const onMenu = (e: MouseEvent, a: DeskAlbum) => cm.open(e, menu(a));

  const found = useMemo(() => {
    if (!q) return null;
    const m = matcher(q);
    const recs = shelf.filter((a) => m(a.title, a.artist));
    const byArtist = new Map<string, { name: string; slug: string | null; albums: DeskAlbum[] }>();
    for (const a of shelf) {
      if (!m(a.artist)) continue;
      const e = byArtist.get(a.artist) ?? byArtist.set(a.artist, { name: a.artist, slug: a.artistSlug, albums: [] }).get(a.artist)!;
      e.albums.push(a);
    }
    return {
      records: recs,
      artists: [...byArtist.values()].sort((x, y) => y.albums.length - x.albums.length),
      songs: songs ? songs.filter((t) => m(t.title, t.artist, t.album)) : null,
      playlists: playlists.filter((p) => m(p.name, p.description)),
      stations: stations.filter((st) => m(st.name, st.network, unmarked(st.kicker))),
    };
  }, [q, shelf, playlists, stations, songs]);

  // nothing typed yet: the page waits under the header's field, with no words (the founder, 2026-12-19: "people know
  // how to use search")
  if (!found) return <div className={d.page} />;
  const total = found.records.length + found.artists.length + (found.songs?.length ?? 0) + found.playlists.length + found.stations.length;
  const playSong = (t: OwnedTrack) => (t.albumKey ? void owned.playRecord(t.albumKey, t.title) : owned.playList([t], 0, { from: "one song" }));
  const shownSongs = found.songs?.slice(0, SHOW.songs) ?? [];
  return (
    <div className={d.page}>
      {found.songs !== null && total === 0 && <SearchNothing />}

      {found.records.length > 0 && (
        <section>
          <SectionHead shout="Albums" answer={String(found.records.length)} href={found.records.length > SHOW.records ? `${DESK}/albums?q=${encodeURIComponent(q)}` : undefined} />
          <Grid min={150}>
            {found.records.slice(0, SHOW.records).map((a) => (
              <AlbumTile key={a.key} a={a} onMenu={onMenu} />
            ))}
          </Grid>
        </section>
      )}

      {found.artists.length > 0 && (
        <section>
          <SectionHead shout="Artists" answer={String(found.artists.length)} />
          <Grid min={150}>
            {found.artists.slice(0, SHOW.artists).map((x) => (
              <Tile
                key={x.name}
                shape="circle"
                art={<Art src={artistCovers(x.albums, 200)} sizes="200px" none={<ArtistName name={x.name} sizes="200px" />} />}
                title={x.name}
                count={artistCount(x.albums)}
                href={deskArtistOf({ artist: x.name, artistSlug: x.slug })}
                {...look({ kind: "artist", name: x.name, slug: x.slug })}
              />
            ))}
          </Grid>
        </section>
      )}

      {shownSongs.length > 0 && (
        <section className={d.searchSongs}>
          <SectionHead shout="Songs" answer={found.songs!.length > SHOW.songs ? `${SHOW.songs} of ${found.songs!.length}` : String(found.songs!.length)} />
          <SongTable
            label="Songs"
            rows={shownSongs.map((t) => {
              const on = !!t.subsonicTrackId && owned.track?.subsonicTrackId === t.subsonicTrackId;
              return {
                key: t.key,
                title: t.title,
                art: <Art src={trackCovers(t, 36)} sizes="36px" size={36} />,
                artist: t.artist,
                artistHref: t.artistSlug ? deskArtist(t.artistSlug) : undefined,
                album: t.album,
                albumHref: t.albumKey ? deskAlbum({ key: t.albumKey, slug: t.albumSlug }) : undefined,
                length: len(t.seconds),
                playable: !!t.subsonicTrackId,
                playing: on,
                live: on && owned.status === "playing",
              };
            })}
            onPlay={(i) => playSong(shownSongs[i])}
            menu={(i, picked) => songsMenu(picked.map((x) => shownSongs[x]), { play: [{ label: "Play", onSelect: () => playSong(shownSongs[i]), disabled: !shownSongs[i].subsonicTrackId }] })}
            dragOut={(_, picked, e) => dragSongs(e, () => picked.map((x) => shownSongs[x]).filter((x) => !!x), { now: true })}
          />
        </section>
      )}
      {found.songs === null && <p className={d.quiet}>Looking through your songs…</p>}

      {found.playlists.length > 0 && (
        <section>
          <SectionHead shout="Playlists" answer={String(found.playlists.length)} />
          <Grid min={150}>
            {found.playlists.map((p) => (
              <PlaylistTile key={p.id} id={p.id} name={p.name} cover={p.cover} count={p.songs} />
            ))}
          </Grid>
        </section>
      )}

      {found.stations.length > 0 && (
        <section>
          <SectionHead shout="Stations" answer={String(found.stations.length)} href={`${DESK}/radio`} />
          <Grid min={150}>
            {found.stations.map((st) => (
              <StationTile key={st.slug} s={st} />
            ))}
          </Grid>
        </section>
      )}
      {cm.menu}
    </div>
  );
}
