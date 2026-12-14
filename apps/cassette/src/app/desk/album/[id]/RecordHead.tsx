"use client";

/**
 * A record of your own's head in the window (round skeletons): the kit's Hero, its keys (HeadKeys) in the head's row the
 * page bar watches. OwnedRecord (desk/Shelves.tsx) draws it with the record; its loading state draws it given nothing,
 * inside the kit's Waiting, so its cover, name, artist, facts and keys are bones in the same slots; and the state plan
 * (scripts/ci/states/desk-album-waits) draws both. One head, so the loading state can't drift from the page.
 */

import type { ReactNode, Ref } from "react";
import { Hero, SongTable } from "@discovery/cassette-kit";
import d from "../../desk.module.css";
import { HeadKeys } from "../../heads";

export function OwnedRecordHead({ art, title, answer, meta, keys, keysRef }: { art?: ReactNode; title?: string; answer?: ReactNode; meta?: ReactNode; keys: ReactNode; keysRef?: Ref<HTMLDivElement> }) {
  return (
    <Hero art={art} title={title} answer={answer} meta={meta}>
      <div className={d.heroKeys} ref={keysRef}>
        {keys}
      </div>
    </Hero>
  );
}

const nothingToDo = () => {};

/**
 * A record of your own in its waiting form (desk/album/[id]/loading.tsx, inside the kit's Waiting): the page's own head
 * and its song table's own rows, each slot a bone. It draws the page for something in your library, the one the desk
 * opens first; one you don't have opens as the website's page, which looks much the same at a glance.
 */
export function OwnedRecordWaiting() {
  return (
    <div className={`${d.page} ${d.albumPage}`}>
      <OwnedRecordHead keys={<HeadKeys />} />
      <SongTable label="Songs" look="record" showAlbum={false} showArtist={false} rows={[]} onPlay={nothingToDo} waiting={10} />
    </div>
  );
}
