"use client";

/**
 * Saved songs in the window (the founder, 12-05: Saved › Yours › Songs is the saved-songs playlist): its tile, pinned
 * first in Playlists, opens it like any playlist, a held page with Play and Shuffle and its songs, newest save first,
 * and no switches (Saved itself, with its switches, keeps its own doors). The songs are your own, played from this
 * computer like any list here; a saved song that isn't on this computer waits quietly until it is.
 */

import { useMemo } from "react";
import { ActionRow, Button, Glyph, Hero, PlayKey, SongTable, WordArt } from "@discovery/cassette-kit";
import { Art, trackCovers } from "../Art";
import { dragSongs } from "../drag";
import { useOwned } from "../owned";
import { PageBar, usePageBar } from "../PageBar";
import { useSavedSongList } from "../saved-count";
import { len, useSongsMenu } from "../Shelves";
import { useSongs } from "../songs";
import { deskAlbum, deskArtist } from "../types";
import d from "../desk.module.css";

const NAME = "Saved songs";
const art = () => <WordArt name={NAME} accent="var(--pk-tint-neutral)" />;

export function SavedSongsPage() {
  const saves = useSavedSongList();
  const all = useSongs(true);
  const owned = useOwned();
  const songsMenu = useSongsMenu();
  const bar = usePageBar<HTMLDivElement>();
  // the saved songs this computer has, in Saved's order
  const songs = useMemo(() => (saves && all ? saves.flatMap((x) => all.find((t) => t.cassetteLocalId === x.localId) ?? []) : null), [saves, all]);
  const list = songs ?? [];
  const mine = !!owned.track?.subsonicTrackId && list.some((x) => x.subsonicTrackId === owned.track!.subsonicTrackId);
  const minutes = Math.round(list.reduce((n, x) => n + (x.seconds ?? 0), 0) / 60);
  const facts = songs ? [`${list.length} ${list.length === 1 ? "song" : "songs"}`, minutes >= 60 ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min` : minutes ? `${minutes} min` : null].filter(Boolean).join(" · ") : null;
  const keys = (
    <ActionRow form="head" halves>
      <PlayKey job="action" state={mine && owned.status === "playing" ? "playing" : "idle"} disabled={!list.length} onPress={() => (mine ? owned.toggle() : owned.playList(list, 0, { from: "saved songs" }))} />
      <Button give="keep" look="line" icon={<Glyph name="shuffle" size={17} />} disabled={list.length < 2} onClick={() => owned.shuffleList(list, "saved songs")}>
        Shuffle
      </Button>
    </ActionRow>
  );
  return (
    <div className={d.page}>
      <PageBar shown={bar.shown} art={art()} title={NAME}>
        {keys}
      </PageBar>
      <Hero kind="playlist" art={art()} title={NAME} meta={facts}>
        <div className={d.heroKeys} ref={bar.ref}>
          {keys}
        </div>
      </Hero>
      {songs && songs.length === 0 && <p className={d.quiet}>Songs of yours you save show here.</p>}
      {songs && songs.length > 0 && (
        <SongTable
          label={NAME}
          rows={songs.map((t) => {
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
          onPlay={(i) => owned.playList(songs, i, { from: "saved songs" })}
          menu={(i, picked) => songsMenu(picked.map((r) => songs[r]), { play: [{ label: "Play", onSelect: () => owned.playList(songs, i, { from: "saved songs" }), disabled: !songs[i].subsonicTrackId }] })}
          dragOut={(_, picked, e) => dragSongs(e, () => picked.map((r) => songs[r]).filter((x) => !!x), { now: true })}
        />
      )}
    </div>
  );
}
