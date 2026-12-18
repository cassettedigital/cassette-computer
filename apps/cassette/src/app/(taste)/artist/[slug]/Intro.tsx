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
 * Where previews come from is the dock's to say. Nothing moves on load: the name is measured where the page is built
 * and fitted by the stylesheet (name-fit.ts), so it is drawn at its size from the first frame. Below 760 (phones included), with the
 * covers on top, everything under them is centred on their line, as the album page's top is (the founder,
 * 2026-11-17), the buttons a centred ActionRow.
 */

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArtistGallery } from "@/app/_taste/ArtistGallery";
import { AlbumCover } from "@/app/components/AlbumCover";
import { STACK_BACK, STACK_FRONT } from "@/app/_taste/frame-sizes";
import { ArtistPhoto } from "@/app/components/ArtistPhoto";
import { coverClass } from "@/app/_taste/Cover";
import { CoverGlow } from "@/app/_taste/CoverGlow";
import { Facts } from "@/app/_taste/Facts";
import { PlayKey } from "@discovery/cassette-kit/play-key";
import { Byline } from "@/app/_taste/Quote";
import k from "@/app/_taste/taste.module.css";
import { albumHref } from "@/app/_taste/links";
import type { Playable } from "@/app/_taste/play";
import { usePlayer } from "@/app/_taste/player";
import type { Surface } from "@/lib/app-surface";
import { ArtistKey } from "./ArtistKey";
import { useFitName } from "./useFitName";
import { previewOf, type PreviewQueue } from "../_lib/rules";
import type { ArtistPayload, HeaderPhoto, StackCover } from "../_lib/types";
import s from "./artist.module.css";
import { ActionRow, Bone, BoneText, Button, Glyph, Say } from "@discovery/cassette-kit";

/**
 * Preview: one queue from the top, on the shared play button, one line ("Preview Radiohead"; the song's
 * name means nothing to someone who doesn't know the band): their best-known songs, then every album, most
 * popular first, without a song twice (previewOf). An artist with no best-known songs yet starts on their
 * lead album. While any of those songs is docked it says Playing or Paused and pauses or resumes.
 */
function Preview({ name, hear }: { name: string; hear: PreviewQueue<Playable> }) {
  const { track, playList, status, toggle } = usePlayer();
  const mine = !!track && hear.queue.some((x) => x.trackId === track.trackId);
  const start = hear.first ?? "their best-known songs";
  // `records` counts the record it starts on when there are no best-known songs
  const more = hear.records > (hear.first ? 1 : 0);
  const what = more ? `${start}, then ${hear.first ? "their other albums" : "their albums"}` : start;
  return (
    <PlayKey
      job="action"
      state={mine ? status : "idle"}
      verb={`Preview ${name}`}
      short="Preview"
      label={!mine || status === "loading" ? `Preview ${name}: ${what}, from YouTube` : status === "paused" ? `Resume ${name}` : `Pause ${name}`}
      onPress={() => (mine ? toggle() : playList(hear.queue, 0))}
    />
  );
}

/**
 * The photo as a small circle; with 2 or more photos it opens the lightbox. A photo that fails is simply gone. Every
 * photo, a raw Wikimedia Commons file included, comes from the image ladder (the picture server takes Commons' file host,
 * board #1457), at the circle's own size (64px, 72px from 760) by the photo's own shape when its size is stored.
 */
const PHOTO_FRAME = "(max-width: 759px) 64px, 72px";

function Photo({ photo, name, gallery, onGone }: { photo: HeaderPhoto; name: string; gallery: ArtistPayload["gallery"]; onGone: () => void }) {
  // the photo's stored width and height (board #1457), so the frame asks by the photo's own shape, not an assumed 3:2
  return (
    <span className={s.photo}>
      <span className={s.photoClip}>
        <ArtistPhoto imageSize={photo.size} imageUrl={photo.src} name={name} bare sizes={PHOTO_FRAME} priority onError={onGone} />
      </span>
      {gallery.length >= 2 && (
        <>
          <ArtistGallery images={gallery} artistName={name} />
          {/* the count, only when the photo is pointed at or focused (always on a touch screen) */}
          <span className={s.photoCount} aria-hidden="true">
            <Glyph name="photos" size={12} />
            {gallery.length}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * The covers, front first, fanned, lit by the front cover's glow; each a door into its record. Pointing
 * at one (or focusing it) names it and its year in the caption line under the stack, which is kept
 * whether or not anything is named, so nothing below it moves. A cover that fails leaves the stack. Each
 * is resized for the fan by the image optimizer, never the original upload.
 */
function Stack({ covers }: { covers: StackCover[] }) {
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  // the cover named last, kept so its caption can fade out, and whether it is pointed at now
  const [named, setNamed] = useState<{ c: StackCover; on: boolean } | null>(null);
  const drop = (slug: string) => setGone((g) => (g.has(slug) ? g : new Set(g).add(slug)));
  const shown = covers.filter((c) => !gone.has(c.slug));
  if (shown.length === 0) return null;
  const front = shown[0];
  const name = (c: StackCover) => () => setNamed({ c, on: true });
  const unname = (c: StackCover) => () => setNamed((n) => (n && n.c.slug === c.slug ? { c, on: false } : n));
  return (
    <div className={s.stackBox}>
      <div className={s.stack} data-n={shown.length} data-anchor="stack">
        {front.small && <CoverGlow src={front.small} soft />}
        {/* front first, so the front cover is the first door in tab order; the CSS lays them back to front */}
        {shown.map((c, i) => (
          <Link
            key={c.slug}
            href={albumHref(c.slug)}
            className={`${coverClass} ${s.stackCover}`}
            data-at={i}
            aria-label={c.year ? `${c.title}, ${c.year}` : c.title}
            onPointerEnter={name(c)}
            onPointerLeave={unname(c)}
            onFocus={name(c)}
            onBlur={unname(c)}
          >
            <AlbumCover bare imageUrl={c.src} title="" sizes={i === 0 ? STACK_FRONT : STACK_BACK} priority={i === 0} loading="eager" onError={() => drop(c.slug)} />
          </Link>
        ))}
      </div>
      <p className={s.stackCap} data-on={named?.on || undefined} aria-hidden="true">
        {named && (
          <>
            <span className={`${k.caption} ${s.stackTitle}`}>{named.c.title}</span>
            {named.c.year && <span className={`${k.meta} ${s.stackYear}`}>{named.c.year}</span>}
          </>
        )}
      </p>
    </div>
  );
}

/** The stack's three covers while the artist is on its way, fanned as the real ones are. */
function StackWaiting() {
  return (
    <div className={s.stackBox}>
      <div className={s.stack} data-n={3} data-anchor="stack">
        {/* each on an opaque card of the page's paper, so the front cover hides the ones behind as the real covers do */}
        {[0, 1, 2].map((i) => (
          <span key={i} className={s.stackCover} data-at={i}>
            <Bone shape="cover" paper />
          </span>
        ))}
      </div>
      <p className={s.stackCap} />
    </div>
  );
}

const nothing = () => {};

/**
 * The name's guesses while the artist is on its way, the commonest name's, measured, never the worst case (E-eyeline).
 * Of 2,000 artist pages we serve, fitted at 390 with this page's own fitName (2026-12-09): one line 75%, two 25%; a
 * one-line name stands 49px tall at a median 56px, and a name is 11 characters long at the median. The name's bone takes
 * the commonest size (the name's own estimate at 13 letters gives 57px, 49px tall), and Preview holds a name of the
 * commonest length, so the row gives way as it does for a typical act (the navigator's review, 2026-12-09).
 */
const GUESSED_NAME = "Xxxxxxxxxxx";
const GUESSED_SIZE_LETTERS = 13;

/**
 * The header, or with no artist (`p` left out, inside the kit's Waiting) its waiting form: the same grid, the stack of
 * covers fanned, the facts row, the name, a lead and the row of keys, each slot a bone (the artist page's loading.tsx),
 * so the artist arrives where their shape stood at every width (round skeletons, 2026-12-09).
 */
// bones: own slots (the artist's own head with nothing in it yet: the name and the lead each a bone in its slot)
export function Intro({ p, onPhotoGone = nothing, surface }: { p?: ArtistPayload; onPhotoGone?: () => void; surface: Surface }) {
  const nameRef = useRef<HTMLHeadingElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  // measured where the page was built (name-fit.ts): the stylesheet fits it from the first frame and the hook stands by
  const fit = p?.nameFit;
  const lines = useFitName(nameRef, measureRef, p?.name ?? "", !!fit);
  const [photoGone, setPhotoGone] = useState(false);
  // with no artist (inside the kit's Waiting) every slot below draws its bone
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
  // the name: with its widths, one line or its two lines when one would fall under the floor, wrapping only where the
  // server split it; without them (a character the face hasn't got), the hook's lines; with no artist, its bone
  const name = (
    <h1
      ref={fit ? undefined : nameRef}
      className={s.name}
      data-fit={fit ? "" : undefined}
      style={(fit ? { "--w1": fit.one, "--w2": fit.two?.width ?? fit.one } : { "--L": p ? p.name.length : GUESSED_SIZE_LETTERS }) as unknown as CSSProperties}
      data-anchor="name"
    >
      {p && fit ? (
        <span className={s.nameFit}>
          {fit.two ? (
            <>
              <span className={s.nameWords}>{fit.two.lines[0]}</span> <span className={s.nameWords}>{fit.two.lines[1]}</span>
            </>
          ) : (
            p.name
          )}
        </span>
      ) : p ? (
        lines.map((l) => (
          <span key={l} className={s.nameLine}>
            {l}
          </span>
        ))
      ) : (
        <span className={s.nameLine}>
          <Bone shape="text" w="88%" />
        </span>
      )}
    </h1>
  );
  return (
    <header className={`${k.ed} ${s.intro}`} data-art={!p || p.stack.length > 0 || undefined}>
      <div className={k.wrap}>
        <div className={s.introGrid}>
          {!p ? <StackWaiting /> : p.stack.length > 0 && <Stack covers={p.stack} />}
          <div className={s.introText}>
            {(!p || photo || p.facts.length > 0) && (
              <div className={s.factsRow} data-anchor="facts">
                {photo && p && <Photo photo={photo} name={p.name} gallery={p.gallery} onGone={gone} />}
                {p ? <Facts facts={p.facts} /> : <Facts waiting={2} />}
              </div>
            )}
            {/* measured where the page was built (name-fit.ts): fitted by the stylesheet against its own column (the box
                is that column, artist.module.css .nameBox), so it is drawn at its size from the first frame (card 1451) */}
            {fit ? <div className={s.nameBox}>{name}</div> : name}
            {p && !fit && <span ref={measureRef} className={s.measure} aria-hidden="true" />}
            {!p ? (
              <div className={s.lead}>
                <BoneText lines={3} />
              </div>
            ) : (
              p.lead && (
                <>
                  <p className={s.lead}>{p.lead.text}</p>
                  {/* credited the way a press quote is: the outlet's mark, its name, the way out; an artist's own
                      intro is credited to them */}
                  <div className={s.leadBy}>
                    <Byline by={{ outlet: p.lead.by === "artist" ? p.name : "Wikipedia", url: p.lead.url, icon: null, source: true }} mark={20} />
                  </div>
                </>
              )
            )}
            <div className={s.acts} data-anchor="keys"><ActionRow centred>
              {p ? (
                <>
                  {hear && <Preview name={p.name} hear={hear} />}
                  <ArtistKey slug={p.slug} name={p.name} source={surface === "web" ? "artist_page" : surface === "desk" ? "desk" : "ios"} app={surface !== "web"} />
                </>
              ) : (
                // the same two keys as their bones (inside the kit's Waiting): Preview with a name as long as the name's bone
                // guesses, and the artist's one key holding its states as ArtistKey does, so the row gives way as it will
                <>
                  <PlayKey job="action" state="idle" verb={`Preview ${GUESSED_NAME}`} short="Preview" />
                  <Button look="line" give="word" icon={<Glyph name="bookmark" size={14} />} states={[<Say key="now" whole="Save" />, <Say key="after" whole="Saved" />]}>
                    <Say whole="Save" />
                  </Button>
                </>
              )}
            </ActionRow></div>
            {/* a claimed artist's own places: their site, their socials */}
            {p && p.creator.links.length > 0 && (
              <ul className={s.links}>
                {p.creator.links.map((l) => (
                  <li key={l.key}>
                    <a className={`${k.label} ${s.linkOut}`} href={l.href} target="_blank" rel="noopener noreferrer">
                      {l.label}
                      <Glyph name="out" size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
