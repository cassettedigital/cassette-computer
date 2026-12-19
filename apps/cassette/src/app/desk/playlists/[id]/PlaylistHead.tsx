"use client";

/**
 * A playlist's head in the window (round skeletons): the kit's Hero with a playlist's corners, its keys in the head's
 * row the page bar watches. PlaylistPage (desk/Shelves.tsx) draws it with the playlist; its loading state draws it inside
 * the kit's Waiting with what the window already holds of the playlist, so what it can't know yet waits as bones in the
 * same slots; and the state plan (scripts/ci/states/desk-playlist-waits) draws both. One head, so the loading state
 * can't drift from the page.
 *
 * Why a playlist waits (the founder, 0.5.62-dev.3, 2026-12-18: playlists are slow to open): in the app its songs come
 * from the cloud (source.ts's deskPlaylist, 0.3 to 0.5 s, longer when the cloud is cold), and with no loading state the
 * click showed nothing until they came. A playlist this Mac has opened before draws from the copy kept on it at once and
 * takes the cloud's answer in place (source.ts keptFirst, kept-first.ts); this waiting form answers the click only for one
 * it hasn't, with the page's own frame, as a record's page does.
 */

import type { ReactNode, Ref } from "react";
import { useParams } from "next/navigation";
import { Bone, Hero, SongTable, useWaiting } from "@discovery/cassette-kit";
import { PlaylistArt } from "../../Art";
import { useDesk } from "../../DeskShell";
import d from "../../desk.module.css";
import { HeadKeys } from "../../heads";

// bones: own slots (waiting with its name known, its facts a bone in their slot; given nothing, the kit's Hero bones each)
export function PlaylistHead({ art, title, name, answer, meta, keys, keysRef }: { art?: ReactNode; title?: ReactNode; name?: string; answer?: ReactNode; meta?: ReactNode; keys: ReactNode; keysRef?: Ref<HTMLDivElement> }) {
  // the kit's Hero waits whole only while it has no name; a playlist the window holds waits with its name drawn, so the
  // facts it can't know yet wait in their slot here, at the bone's width the Hero gives them
  const waiting = useWaiting() && title !== undefined;
  return (
    <Hero kind="playlist" art={art} title={title} name={name} answer={answer} meta={waiting ? (meta ?? <Bone shape="text" w="14em" />) : meta}>
      <div className={d.heroKeys} ref={keysRef}>
        {keys}
      </div>
    </Hero>
  );
}

const nothingToDo = () => {};

/** The most song rows the waiting form draws: about a tall window's worth under the head. */
const WAITING_SONGS = 12;

/**
 * A playlist in its waiting form (desk/playlists/[id]/loading.tsx, inside the kit's Waiting): the page's own head and its
 * song table's own rows. What the window already holds of the playlist (its row in the library: DeskShell's playlists)
 * is drawn as the page draws it, its cover, its name and its description, so a long name wraps in the waiting form as on
 * the page and the facts and keys under it never move; its facts and songs, which only the page reads, wait as bones, as
 * many rows as it has songs (up to a tall window's worth). A playlist the window doesn't hold yet waits whole, its cover
 * and name bones too, and holds no line for a description (most have none): one that has one gains that line when it
 * lands.
 */
export function PlaylistWaiting() {
  const id = useParams<{ id?: string }>()?.id;
  const known = useDesk().playlists?.find((x) => x.id === id) ?? null;
  return (
    <div className={d.page}>
      <PlaylistHead
        art={known ? <PlaylistArt id={known.id} name={known.name} cover={known.cover} sizes="240px" mode="visible" priority /> : undefined}
        title={known ? <span className={d.nameText}>{known.name}</span> : undefined}
        answer={known?.description || false}
        keys={<HeadKeys />}
      />
      <SongTable label="Songs" rows={[]} onPlay={nothingToDo} waiting={known ? Math.min(known.songs, WAITING_SONGS) : 10} />
    </div>
  );
}
