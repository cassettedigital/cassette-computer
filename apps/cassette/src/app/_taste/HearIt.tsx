"use client";

/**
 * The album opener's play key (the kit's PlayKey, design wave 4), wired to the page frame's player: one line, "Preview album" (the
 * same words as the artist page's records panel; the shared PlayButton no longer names a song under
 * it). It plays the start song and then the rest of the record in running order (wrapping round, so
 * starting on the last track still plays the record), and while a song from this record is docked it
 * says Playing or Paused and pauses or resumes. The start song is still said to a screen reader.
 */

import { PlayKey } from "@discovery/cassette-kit/play-key";
import { useHearRecord } from "./hear-record";
import type { Playable } from "./play";
import { usePlayer, usePlayerMaybe } from "./player";

export function HearIt({
  playables,
  startIndex,
  record,
  verb = "Preview album",
  short = "Preview",
}: {
  /** The record's playable songs in running order. */
  playables: Playable[];
  /** Index into `playables` of the start song (layoutTracks' start song, mapped). */
  startIndex: number;
  /** The record's title, for the button's spoken label. */
  record?: string;
  /** The button's word: "Preview" in the iPhone app's half-width key, where the two words don't fit. */
  verb?: string;
  /** Its short form, for a row of buttons short of room (ActionRow). */
  short?: string;
}) {
  const { track, status, playList, toggle } = usePlayer();
  const start = playables[startIndex];
  if (!start) return null;
  const mine = !!track && playables.some((x) => x.trackId === track.trackId);
  const small = mine && track ? track.title : start.title;
  // said aloud as the key's job: an album's Preview, or a set's own word (a playlist's Play)
  const job = verb === "Preview" ? "Preview album" : verb;
  const aria = !mine || status === "loading"
    ? `${job}${record ? `, ${record}` : ""}, starting with ${start.title}`
    : status === "paused"
      ? `Resume ${small}`
      : `Pause ${small}`;
  return (
    <PlayKey
      job="action"
      state={mine ? status : "idle"}
      verb={verb}
      short={short}
      label={aria}
      onPress={() => (mine ? toggle() : playList(playables, startIndex, { wrap: true }))}
    />
  );
}

/**
 * The same key for records a page shows but hasn't read the songs of (a label's page: its newest record, a bundle): the
 * press asks for each record's Preview album (hear-record.ts, /api/preview/album) and plays them in the page's order, each
 * from its start song. While a song from one of them is docked it pauses and resumes, as HearIt does.
 */
export function HearRecords({
  records,
  name,
  verb = "Preview album",
  short = "Preview",
}: {
  /** The records, in the order they play: each its catalog id and its page's slug. */
  records: { id: number; slug: string }[];
  /** What the key plays, for its spoken label: the record's or the set's name. */
  name: string;
  verb?: string;
  short?: string;
}) {
  const player = usePlayerMaybe();
  const { asking, previewSet } = useHearRecord();
  if (!player || records.length === 0) return null;
  const { track, status, toggle } = player;
  const mine = !!track && records.some((r) => r.slug === track.albumSlug);
  const aria = !mine || status === "loading" ? `${verb}, ${name}` : status === "paused" ? `Resume ${name}` : `Pause ${name}`;
  return (
    <PlayKey
      job="action"
      state={mine ? status : asking === records[0].id ? "loading" : "idle"}
      verb={verb}
      short={short}
      label={aria}
      onPress={() => (mine ? toggle() : void previewSet(records.map((r) => r.id)))}
    />
  );
}
