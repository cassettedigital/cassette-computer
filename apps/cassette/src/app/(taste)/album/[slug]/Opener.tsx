"use client";

/**
 * The opener: the record as the one object on the first screen. Its cover lit in its own colour on the
 * dark paper (the shared cover glow, the one the artist header uses), and beside it the lockup: the
 * title, the artist (into the prototype's artist page), the facts as the shared labelled boxes, the
 * critics strip when a studio record has earned it (each outlet's mark and its grade, plain type), then
 * the buttons, one height, on one row at every width (the shared ActionRow: short of room, Preview gives
 * way to "Preview", then to its glyph, then Buy to "Buy"): Preview album (the words the artist page's
 * records panel uses; the kit's HearIt, drawn by the shared play button), Buy (BuyMenu.tsx), and Save (SaveRecord.tsx)
 * in every window, a record of the person's own too (round Save: whatever you save waits in Saved, owned or not).
 * Nothing moves on load but the cover: it fills its frame (AlbumCover's fill mode), and if it has to wait the kit's
 * bone stands in that frame until it lands and fades in over it, on the kit's covers-landing motion (the founder,
 * 2026-11-11; 2026-12-14: "have a skeleton loader waiting there for it, have it come in a bit more gently").
 * Once the page is narrow enough that the lockup sits under the cover (below 760, phones included), the whole
 * top is centred: the cover, the title, the artist, the facts, the strip and the row of buttons at their own
 * widths (the founder, 2026-11-17). Inside the iPhone app the top reads like the app's own album screen (album.module.css,
 * the app block): the cover centred at the app's size, the same stacked title fitted big, the artist in the record's
 * colour, the facts as one line, on the app's head rhythm, and the keys centred at their own widths.
 */

import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type RefObject } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { AlbumCover } from "@/app/components/AlbumCover";
import { CoverGlow } from "@/app/_taste/CoverGlow";
import { Facts } from "@/app/_taste/Facts";
import { GradeChip } from "@/app/_taste/Byline";
import { OutletMark } from "@/app/_taste/OutletMark";
import k from "@/app/_taste/taste.module.css";
import { HearIt } from "@/app/_taste/HearIt";
import { artistHref } from "@/app/_taste/links";
import type { StripItem } from "@/app/(taste)/_kit/types";
import type { Surface } from "@/lib/app-surface";
import { useReadAll } from "./AlbumBody";
import { BuyMenu, BuyWaiting } from "./BuyMenu";
import { SaveRecord } from "./SaveRecord";
import { factLine } from "./shape";
import type { AlbumPage } from "./types";
import a from "./album.module.css";
import { ActionRow, Bone, PlayKey, SaveKey } from "@discovery/cassette-kit";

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

const nothing = () => {};

/**
 * A title's room while the record is on its way: the commonest title's, measured, never the worst case (E-eyeline). Of
 * 2,000 album pages we serve, drawn at 390 with this title's own fit (2026-12-09): two lines 52%, three 34%, one 12%;
 * two-line titles stand 107px tall at a median 62px. These numbers draw two lines at 62px on a phone (107px); beside the
 * cover the lockup sits on the cover's foot, so there the title's height moves nothing.
 */
const WAITING_TITLE = { "--word": 8, "--len": 20, "--max": "104px" } as CSSProperties;

/**
 * The opener, or with no record (`p` left out, inside the kit's Waiting) its waiting form: the same section, grid,
 * cover column, lockup and row of keys, each slot a bone (the record page's loading.tsx), so the record arrives where its
 * shape stood at every width, and a change to the opener's layout is a change to its loading state (round skeletons,
 * 2026-12-09: the old copy's keys stood as a column once the row moved into ActionRow).
 */
// bones: own slots (the record's own head with nothing in it yet: its cover, title, artist and facts each a bone in its slot)
export function Opener({ p, surface }: { p?: AlbumPage; surface: Surface }) {
  const coverRef = useRef<HTMLDivElement>(null);
  const lockupRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  useNameRoom(coverRef, lockupRef, nameRef, p?.title ?? "");
  // the start song, then the rest of the record in running order, wrapping round to the first song
  const startAt = p ? p.playables.findIndex((x) => x.trackId === p.startTrackId) : -1;
  const hasBuy = !p || p.buy.options.length > 0;
  // the website's page is built once an hour for everyone (board card 1456): who is signed in comes from the browser,
  // as on the artist page's records, and the Save key then reads what is saved there too; a page drawn for one
  // person (the desk's) already knows
  const { status } = useSession();
  const signedIn = !!p?.signedIn || status === "authenticated";
  return (
    <section className={a.opener} data-nocover={(p && !p.cover) || undefined} aria-labelledby="album-title">
      <div className={`${k.wrap} ${a.openGrid}`}>
        {(!p || p.cover) && (
          <div className={a.coverCol} ref={coverRef} data-anchor="cover">
            {p?.cover ? (
              <>
                <CoverGlow src={p.coverSmall ?? p.cover} />
                <div className={a.coverFrame}>
                  <AlbumCover
                    bare
                    imageUrl={p.cover}
                    title={`${p.title} by ${p.artist}, the cover`}
                    sizes="(max-width: 760px) 300px, 470px"
                    priority
                    loading="eager"
                    decoding="sync"
                  />
                </div>
              </>
            ) : (
              <Bone shape="cover" />
            )}
          </div>
        )}
        <div className={a.lockup} ref={lockupRef}>
          <h1
            id="album-title"
            ref={nameRef}
            className={a.title}
            style={p ? ({ "--word": p.titleWord, "--len": p.title.length, "--max": `${p.titleMax}px` } as CSSProperties) : WAITING_TITLE}
            data-anchor="name"
          >
            {p ? (
              p.title
            ) : (
              <>
                <Bone shape="text" w="86%" />
                <Bone shape="text" w="52%" />
              </>
            )}
          </h1>
          <p className={a.artist} data-anchor="artist">
            {p ? <Link href={artistHref(p.artistSlug)}>{p.artist}</Link> : <Bone shape="text" w="34%" />}
          </p>
          {/* in the iPhone app, its own album screen's one line (the founder, 2026-10-31: the record page
              opened from the radio shouldn't feel like another app) */}
          {surface === "app" ? (
            p ? p.facts.length > 0 && <p className={a.factLine}>{factLine(p.facts)}</p> : <p className={a.factLine}><Bone shape="text" w="60%" /></p>
          ) : (
            <Facts facts={p?.facts} waiting={p ? undefined : 3} className={a.facts} />
          )}
          {p && p.strip.length > 0 && <Strip items={p.strip} opens={p.stripOpens} />}
          <div className={a.actions} data-anchor="keys"><ActionRow form="head" centred>
            {p ? (
              <>
                <HearIt playables={p.playables} startIndex={startAt} verb={surface === "app" ? "Preview" : undefined} />
                {hasBuy && <BuyMenu slug={p.slug} options={p.buy.options} pick={p.buy.pick} apple={p.buy.apple} signedIn={signedIn} surface={surface} />}
                <SaveRecord albumId={p.albumId} title={p.title} signedIn={signedIn} initial={p.wishlisted} />
              </>
            ) : (
              // the same three keys, each as its bone (inside the kit's Waiting): Preview album, Buy, Save
              <>
                <PlayKey job="action" state="idle" verb={surface === "app" ? "Preview" : "Preview album"} short="Preview" />
                <BuyWaiting />
                <SaveKey saved={false} onPress={nothing} name="" />
              </>
            )}
          </ActionRow></div>
        </div>
      </div>
    </section>
  );
}
