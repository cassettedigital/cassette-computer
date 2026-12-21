"use client";

/**
 * 1. The header, the same for every artist whatever their photos are like. Their records carry it: the
 * three most central studio album covers, whole, in a small fanned stack lit softly from behind by the
 * front cover's glow (right on a wide page, on top on a phone); pointing at a cover names it and its year
 * in the line kept under the stack. Beside them the facts with the photo as a small circle when there is
 * one (its count of photos shows when it is pointed at), the name huge and fitted to its column, the
 * first sentence or two of their Wikipedia article credited under it the way a press quote is, then
 * Preview (their best-known songs, then every album, most popular first) and the artist's one key, Save or Following
 * (ArtistKey: the ladder, the same in every window; `surface` says where a press came from).
 * Where previews come from is the dock's to say. The shape and its rules are the shared ProfileHead's (_taste), the one
 * head for every page about someone (the founder, 2026-12-19); this file gives it the artist's covers, photo, facts,
 * lead and keys.
 */

import { useState } from "react";
import { PlayKey } from "@discovery/cassette-kit/play-key";
import { ProfileHead } from "@/app/_taste/ProfileHead";
import { ProfilePhoto } from "@/app/_taste/ProfilePhoto";
import type { Playable } from "@/app/_taste/play";
import { usePlayer } from "@/app/_taste/player";
import type { Surface } from "@/lib/app-surface";
import { ArtistKey } from "./ArtistKey";
import { previewOf, type PreviewQueue } from "../_lib/rules";
import type { ArtistPayload } from "../_lib/types";
import { ActionRow, Button, Glyph, Say } from "@discovery/cassette-kit";

/**
 * Preview: one queue from the top, on the shared play button, one line ("Preview Radiohead"; the song's
 * name means nothing to someone who doesn't know the band): their best-known songs, then every album, most
 * popular first, without a song twice (previewOf). An artist with no best-known songs yet starts on their
 * lead album. While any of those songs is docked it says Playing or Paused and pauses or resumes.
 */
function Preview({
  name,
  hear,
}: {
  name: string;
  hear: PreviewQueue<Playable>;
}) {
  const { track, playList, status, toggle } = usePlayer();
  const mine = !!track && hear.queue.some((x) => x.trackId === track.trackId);
  const start = hear.first ?? "their best-known songs";
  // `records` counts the record it starts on when there are no best-known songs
  const more = hear.records > (hear.first ? 1 : 0);
  const what = more
    ? `${start}, then ${hear.first ? "their other albums" : "their albums"}`
    : start;
  return (
    <PlayKey
      job="action"
      state={mine ? status : "idle"}
      verb={`Preview ${name}`}
      short="Preview"
      label={
        !mine || status === "loading"
          ? `Preview ${name}: ${what}, from YouTube`
          : status === "paused"
            ? `Resume ${name}`
            : `Pause ${name}`
      }
      onPress={() => (mine ? toggle() : playList(hear.queue, 0))}
    />
  );
}

const nothing = () => {};

/**
 * Preview holds a name of the commonest length while the artist is on its way (of 2,000 artist pages we serve, a name is
 * 11 characters long at the median, 2026-12-09), so the row gives way as it does for a typical act.
 */
const GUESSED_NAME = "Xxxxxxxxxxx";

/**
 * The header, or with no artist (`p` left out, inside the kit's Waiting) its waiting form: the same head, each slot a
 * bone (the artist page's loading.tsx), so the artist arrives where their shape stood at every width.
 */
export function Intro({
  p,
  onPhotoGone = nothing,
  surface,
}: {
  p?: ArtistPayload;
  onPhotoGone?: () => void;
  surface: Surface;
}) {
  const [photoGone, setPhotoGone] = useState(false);
  const hear = p
    ? previewOf(
        p.songs.map((x) => x.play),
        p.records,
        p.albums,
      )
    : null;
  const photo = p?.photo && !photoGone ? p.photo : null;
  const gone = () => {
    setPhotoGone(true);
    onPhotoGone();
  };
  const keys = (
    <ActionRow centred>
      {p ? (
        <>
          {hear && <Preview name={p.name} hear={hear} />}
          <ArtistKey
            slug={p.slug}
            name={p.name}
            source={
              surface === "web"
                ? "artist_page"
                : surface === "desk"
                  ? "desk"
                  : "ios"
            }
            app={surface !== "web"}
          />
        </>
      ) : (
        // the same two keys as their bones (inside the kit's Waiting): Preview with a name as long as the name's bone
        // guesses, and the artist's one key holding its states as ArtistKey does, so the row gives way as it will
        <>
          <PlayKey
            job="action"
            state="idle"
            verb={`Preview ${GUESSED_NAME}`}
            short="Preview"
          />
          <Button
            look="line"
            give="word"
            icon={<Glyph name="bookmark" size={14} />}
            states={[
              <Say key="now" whole="Save" />,
              <Say key="after" whole="Saved" />,
            ]}
          >
            <Say whole="Save" />
          </Button>
        </>
      )}
    </ActionRow>
  );
  return (
    <ProfileHead
      waiting={!p}
      name={p?.name ?? ""}
      fit={p?.nameFit}
      covers={p?.stack ?? []}
      mark={
        photo && p ? (
          <ProfilePhoto
            photo={photo}
            name={p.name}
            gallery={p.gallery}
            onGone={gone}
          />
        ) : undefined
      }
      facts={p?.facts ?? []}
      // an artist's own intro is credited to them
      lead={
        p?.lead
          ? {
              text: p.lead.text,
              by: p.lead.by === "artist" ? p.name : "Wikipedia",
              url: p.lead.url,
            }
          : null
      }
      keys={keys}
      links={p?.creator.links}
    />
  );
}
