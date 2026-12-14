"use client";

/**
 * The window's page heads that a page and its loading state share (round skeletons, 2026-12-09), kept apart from the
 * pages themselves (Shelves.tsx, Artist.tsx) so a loading.tsx draws them without the window's whole library code:
 *
 *   ArtistHead          an artist of your own's head: their circle, the kicker, the name, the facts, the keys; with
 *                       nothing given (inside the kit's Waiting) each slot is its bone
 *   DeskSection         a section of a window page: the kit's heading, then its body
 *   HeadKeys            Play and Shuffle and the more key, the page's and, given nothing inside a Waiting, their bones
 *   ArtistViewWaiting   an artist of your own in its waiting form: ArtistHead, then the Albums grid's tiles as bones
 *   DeskPage, PageHead  a window page and its title row (the tools first, the title giving way when both don't fit)
 *
 * A record of your own's head is album/[id]/RecordHead.tsx (the kit's Hero with HeadKeys), its page's and its waiting
 * form's alike.
 *
 * The keys are written once (HeadKeys) and drawn by the page and its loading state alike.
 */

import type { MouseEvent, ReactNode } from "react";
import { ActionRow, Bone, Button, Glyph, Grid, ICON, PageTitle, PlayKey, SectionHead, useWaiting } from "@discovery/cassette-kit";
import d from "./desk.module.css";

/** A window's page with its title (Radio, Discover): the page's frame, for the page and for its loading.tsx alike. */
export function DeskPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={d.page}>
      <PageHead title={title} />
      {children}
    </div>
  );
}

/** A page's title: the phone's large title in the shout, a count in the quiet answer, a control at the end. */
export function PageHead({ title, trail }: { title: string; trail?: ReactNode }) {
  // the tools come first in the row (drawn on the right): when both don't fit, the title is what gives
  // way, hidden whole rather than cut to "AL…" (the rail already says where you are)
  return (
    <div className={d.pageHead}>
      {trail && <span className={d.pageTools}>{trail}</span>}
      <PageTitle>{title}</PageTitle>
    </div>
  );
}

/** A section of a window page: the kit's heading (a shout, a quiet answer, a link), then its body. */
export function DeskSection({ shout, answer, href, children }: { shout: string; answer?: string; href?: string; children: ReactNode }) {
  return (
    <section className={d.artistSection}>
      <SectionHead shout={shout} answer={answer} href={href} />
      {children}
    </section>
  );
}

/** An artist of your own's head on their page, or with nothing given its waiting form, each slot a bone. */
// bones: own slots (with nothing given, the circle, the name and the facts each a bone in its slot)
export function ArtistHead({ art, name, facts, keys }: { art?: ReactNode; name?: string; facts?: ReactNode; keys: ReactNode }) {
  return (
    <div className={d.recordTop}>
      <div className={d.artistFace}>{art ?? <Bone shape="circle" w="100%" />}</div>
      <div>
        <p className={d.recordKicker}>In your library</p>
        <h1 className={d.recordTitle}>{name ?? <Bone shape="text" w="60%" />}</h1>
        <p className={d.recordFacts}>{facts ?? <Bone shape="text" w="12em" />}</p>
        {keys}
      </div>
    </div>
  );
}

/**
 * A head's keys in the window (a record of your own, an artist of your own): Play and Shuffle as an equal pair in the
 * head's row, then the more key. Given no handlers inside the kit's Waiting, each draws as its bone, so a loading
 * state's keys are these keys (the page bar draws them too).
 */
// bones: own slots (inside the kit's Waiting, the more key's circle is its bone)
export function HeadKeys({
  playing = false,
  onPlay,
  playOff,
  onShuffle,
  shuffleOff,
  more = "More",
  onMore,
}: {
  playing?: boolean;
  onPlay?: () => void;
  playOff?: boolean;
  onShuffle?: () => void;
  shuffleOff?: boolean;
  /** The more key's spoken name ("More for this album"). */
  more?: string;
  onMore?: (e: MouseEvent) => void;
}) {
  const waiting = useWaiting();
  return (
    <>
      <ActionRow form="head" halves>
        <PlayKey job="action" state={playing ? "playing" : "idle"} onPress={onPlay} disabled={playOff} />
        <Button give="keep" look="line" icon={<Glyph name="shuffle" size={17} />} disabled={shuffleOff} onClick={onShuffle}>
          Shuffle
        </Button>
      </ActionRow>
      {waiting ? (
        <span className={d.moreKey}>
          <Bone shape="circle" w="100%" />
        </span>
      ) : onMore ? (
        <button type="button" className={d.moreKey} aria-label={more} title="More" onClick={onMore}>
          <Glyph name="more" size={ICON.row} />
        </button>
      ) : null}
    </>
  );
}

/**
 * An artist of your own in its waiting form (desk/artist/[id]/loading.tsx, inside the kit's Waiting): ArtistHead with
 * its slots as bones and its keys in their row as bones, then the Albums grid's own tiles as bones, so the artist lands
 * where their shape stood in the window.
 */
export function ArtistViewWaiting() {
  return (
    <div className={d.record}>
      <ArtistHead
        keys={
          <div className={d.heroKeys}>
            <HeadKeys />
          </div>
        }
      />
      <DeskSection shout="Albums">
        <Grid min={150} waiting={8} />
      </DeskSection>
    </div>
  );
}
