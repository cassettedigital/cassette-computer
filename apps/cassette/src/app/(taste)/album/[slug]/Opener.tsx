"use client";

/**
 * The opener: the record as the one object on the first screen. Its cover lit in its own colour on the
 * dark paper (the shared cover glow, the one the artist header uses), and beside it the lockup: the
 * title, the artist (into the prototype's artist page), the facts as the shared labelled boxes, the
 * critics strip when a studio record has earned it (each outlet's mark and its grade, plain type), then
 * the buttons, one height, on one row at every width (the shared ActionRow: short of room, Preview gives
 * way to "Preview", then to its glyph, then Buy to "Buy"): Preview album (the words the artist page's
 * records panel uses; the kit's HearIt, drawn by the shared play button), Buy (BuyMenu.tsx), and Save (SaveRecord.tsx)
 * in every window, unless the record is the person's own already (board #1162: what you save and don't own waits in
 * Saved for later, at the top of Discover). Nothing moves on load but the cover, which fades in over its plain sleeve as it lands (founder, 2026-11-11).
 * Once the page is narrow enough that the lockup sits under the cover (below 760, phones included), the whole
 * top is centred: the cover, the title, the artist, the facts, the strip and the row of buttons at their own
 * widths (the founder, 2026-11-17). Inside the iPhone app the top reads like the app's own album screen (album.module.css,
 * the app block): the cover centred at the app's size, the same stacked title fitted big, the artist in the record's
 * colour, the facts as one line, on the app's head rhythm, and the keys centred at their own widths.
 */

import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type RefObject } from "react";
import Link from "next/link";
import { AlbumCover } from "@/app/components/AlbumCover";
import { CoverGlow } from "@/app/_taste/CoverGlow";
import { Facts } from "@/app/_taste/Facts";
import { GradeChip, OutletMark } from "@/app/_taste/Quote";
import k from "@/app/_taste/taste.module.css";
import { HearIt } from "@/app/_taste/HearIt";
import { artistHref } from "@/app/_taste/links";
import type { StripItem } from "@/app/(taste)/_kit/types";
import type { Surface } from "@/lib/app-surface";
import { useReadAll } from "./AlbumBody";
import { BuyMenu } from "./BuyMenu";
import { SaveRecord } from "./SaveRecord";
import { factLine } from "./shape";
import type { AlbumPage } from "./types";
import a from "./album.module.css";
import { ActionRow } from "@discovery/cassette-kit";

function Strip({ items, opens }: { items: StripItem[]; opens: boolean }) {
  const { setOpen } = useReadAll();
  const jump = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (opens) setOpen(true);
    document.getElementById("press")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <button type="button" className={a.strip} onClick={jump} aria-label="What the critics gave it: jump to the press">
      {items.map((x) => (
        <span key={x.outlet} className={a.stripItem} title={x.outlet}>
          {x.icon ? <OutletMark icon={x.icon} name={x.outlet} size={20} /> : <span className={a.stripName}>{x.outlet}</span>}
          <GradeChip glyph={x.glyph} title={`${x.outlet} gave it ${x.glyph}`} />
        </span>
      ))}
    </button>
  );
}

/** Lines a name has room for with the cover on top (a phone, a narrow window): E-record-head's three. */
const STACKED_LINES = 3;
/** The least a head grows by once a name outgrows the cover: a row gap, so the buttons clearly leave its foot. */
const GROW_AT_LEAST = 24;

/**
 * The name's room (E-record-head): beside the cover, the lockup sits on the cover's foot and a long name climbs,
 * so the artist, the facts and the buttons hold the same place on every record. Past the cover's height the name
 * steps down to the section heading's size, its floor; with the cover on top it has three lines first. Past the floor
 * it keeps every word (the founder, 2026-11-27: "we should always print it in full"): it wraps for as many lines as it
 * needs, never cut on its own page, and the head grows. The cover meets the name's top (the grid's align, the
 * founder's 2026-10-28), the artist, the facts and the buttons stay under the name, and a head that grows at all grows
 * by at least a row gap, so the buttons never sit a few pixels off the cover's foot.
 */
function useNameRoom(cover: RefObject<HTMLDivElement | null>, lockup: RefObject<HTMLDivElement | null>, name: RefObject<HTMLHeadingElement | null>, title: string) {
  useLayoutEffect(() => {
    const c = cover.current;
    const l = lockup.current;
    const t = name.current;
    if (!c || !l || !t) return;
    let frame = 0;
    const fit = () => {
      delete t.dataset.step;
      delete l.dataset.grow;
      l.style.removeProperty("--lift");
      const beside = l.getBoundingClientRect().left >= c.getBoundingClientRect().right - 1;
      const lineOf = () => parseFloat(getComputedStyle(t).lineHeight) || t.getBoundingClientRect().height;
      const room = beside ? c.getBoundingClientRect().height - (l.getBoundingClientRect().height - t.getBoundingClientRect().height) : lineOf() * STACKED_LINES + 1;
      if (t.getBoundingClientRect().height <= room) return;
      t.dataset.step = "";
      const roomNow = beside ? room : lineOf() * STACKED_LINES + 1;
      if (t.getBoundingClientRect().height <= roomNow || !beside) return;
      // beside the cover, past the floor: the head grows, by a row gap at least
      const over = l.getBoundingClientRect().height - c.getBoundingClientRect().height;
      if (over > 0 && over < GROW_AT_LEAST) {
        l.dataset.grow = "";
        l.style.setProperty("--lift", `${GROW_AT_LEAST - over}px`);
      }
    };
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    void document.fonts?.ready.then(soon);
    const watch = new ResizeObserver(soon);
    watch.observe(c);
    watch.observe(l.parentElement ?? l);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [cover, lockup, name, title]);
}

export function Opener({ p, surface }: { p: AlbumPage; surface: Surface }) {
  const coverRef = useRef<HTMLDivElement>(null);
  const lockupRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  useNameRoom(coverRef, lockupRef, nameRef, p.title);
  // the start song, then the rest of the record in running order, wrapping round to the first song
  const startAt = p.playables.findIndex((x) => x.trackId === p.startTrackId);
  const hasBuy = p.buy.options.length > 0;
  return (
    <section className={a.opener} data-nocover={!p.cover || undefined} aria-labelledby="album-title">
      <div className={`${k.wrap} ${a.openGrid}`}>
        {p.cover && (
          <div className={a.coverCol} ref={coverRef}>
            <CoverGlow src={p.coverSmall ?? p.cover} />
            <div className={a.coverFrame}>
              <AlbumCover
                bare
                imageUrl={p.cover}
                title={`${p.title} by ${p.artist}, the cover`}
                size={470}
                sizes="(max-width: 760px) 300px, 470px"
                priority
                loading="eager"
                decoding="sync"
              />
            </div>
          </div>
        )}
        <div className={a.lockup} ref={lockupRef}>
          <h1 id="album-title" ref={nameRef} className={a.title} style={{ "--word": p.titleWord, "--len": p.title.length, "--max": `${p.titleMax}px` } as CSSProperties}>
            {p.title}
          </h1>
          <p className={a.artist}>
            <Link href={artistHref(p.artistSlug)}>{p.artist}</Link>
          </p>
          {/* in the iPhone app, its own album screen's one line (the founder, 2026-10-31: the record page
              opened from the radio shouldn't feel like another app) */}
          {surface === "app" ? (
            p.facts.length > 0 && <p className={a.factLine}>{factLine(p.facts)}</p>
          ) : (
            <Facts facts={p.facts} className={a.facts} />
          )}
          {p.strip.length > 0 && <Strip items={p.strip} opens={p.stripOpens} />}
          <div className={a.actions}><ActionRow centred>
            <HearIt playables={p.playables} startIndex={startAt} verb={surface === "app" ? "Preview" : undefined} />
            {hasBuy && <BuyMenu slug={p.slug} options={p.buy.options} pick={p.buy.pick} apple={p.buy.apple} signedIn={p.signedIn} surface={surface} />}
            {!p.owned && <SaveRecord albumId={p.albumId} slug={p.slug} title={p.title} signedIn={p.signedIn} initial={p.wishlisted} />}
          </ActionRow></div>
        </div>
      </div>
    </section>
  );
}
