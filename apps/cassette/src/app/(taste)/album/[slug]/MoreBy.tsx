"use client";

/**
 * More by <Artist>: the main way onward in a click-through. The artist's studio albums, oldest first, as
 * one row of covers at every width (a prolific artist scrolls sideways instead of stacking a wall); this
 * record marked by the shared marker, a bar in its colour under the cover, never on it, and not a link.
 * Every other cover goes to its album page inside the prototype, so the dock keeps playing. The covers,
 * the marker and the captions are the shared cover's, at the size and spacing Albums like shares, so the
 * two rows line up cover for cover (the founder, 2026-11-06: they read uneven).
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlbumCover } from "@/app/components/AlbumCover";
import { BAND_TILE } from "@/app/_taste/frame-sizes";
import { AsWritten, KitProvider, RecordTile, SectionHead, tokens as kit } from "@discovery/cassette-kit";
import { SiteLink } from "@/app/_taste/kit-link";
import { Sleeve } from "@/app/_taste/Sleeve";
import k from "@/app/_taste/taste.module.css";
import { albumHref } from "@/app/_taste/links";
import type { AlbumPage, MoreByItem } from "./types";
import a from "./album.module.css";

/** The covers' size for both rows of the band (More by, Albums like): its column, a few columns to the page. */
export const BAND_COVER = { size: 160, sizes: BAND_TILE };

/** A record's art in the band: its cover at the band's size, else its name typeset in its sleeve. */
function Art({ m }: { m: MoreByItem }) {
  return m.cover ? <AlbumCover bare imageUrl={m.cover} title="" {...BAND_COVER} /> : <Sleeve src={null} title={m.title} />;
}

export function MoreBy({ p }: { p: AlbumPage }) {
  const listRef = useRef<HTMLOListElement>(null);
  // a row wider than the page fades at the edge it continues past, so it reads as one you can scroll
  const [edge, setEdge] = useState<"start" | "end" | "both" | null>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const read = () => {
      const more = list.scrollWidth > list.clientWidth + 1;
      const atStart = list.scrollLeft <= 2;
      const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
      setEdge(!more ? null : atStart ? "end" : atEnd ? "start" : "both");
    };
    read();
    list.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(list);
    return () => {
      list.removeEventListener("scroll", read);
      ro.disconnect();
    };
  }, []);

  // when the row scrolls, start it with this record in view (set, not animated; sideways only)
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || list.scrollWidth <= list.clientWidth + 1) return;
    const cur = list.querySelector<HTMLElement>("[data-here]");
    if (!cur) return;
    const pad = parseFloat(getComputedStyle(list).paddingLeft) || 0;
    if (cur.offsetLeft + cur.offsetWidth > list.clientWidth) list.scrollLeft = cur.offsetLeft - pad;
  }, [p.slug]);

  return (
    <section className={a.section} aria-labelledby="more-by-head">
      <div className={k.wrap}>
        <SectionHead id="more-by-head">
          More by <AsWritten>{p.artist}</AsWritten>
        </SectionHead>
        <KitProvider link={SiteLink}>
          <ol ref={listRef} className={`${a.mb} ${kit.kit} ${kit.follow}`} data-fade={edge ?? undefined}>
            {p.moreBy.map((m) => (
              <RecordTile key={m.slug} art={<Art m={m} />} title={m.title} line={m.year ?? undefined} href={m.current ? undefined : albumHref(m.slug)} here={m.current} shelf />
            ))}
          </ol>
        </KitProvider>
      </div>
    </section>
  );
}
