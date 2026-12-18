"use client";

/**
 * Albums like this one: studio albums by other artists that sit beside it (the live album page's own
 * neighbours, one per artist), as the shared covers with the one caption (the title and "ARTIST · YEAR")
 * under them, each into its album page inside the prototype. The same cover, size and spacing as More by
 * above it, so the two line up cover for cover.
 *
 * The page asks for more than it shows and the shelf shows whole rows only (the founder, 2026-11-06: one
 * short row says that's all there is; a short second row says we stopped in the wrong place): see .shelf.
 * A cover that fails to load takes its tile out of the list, so the rows still count whole, and a shelf
 * with nothing left goes.
 */

import { useState } from "react";
import { AlbumCover } from "@/app/components/AlbumCover";
import { KitProvider, RecordTile, tokens as kit } from "@discovery/cassette-kit";
import { SiteLink } from "@/app/_taste/kit-link";
import { SectionHead } from "@discovery/cassette-kit";
import k from "@/app/_taste/taste.module.css";
import { albumHref } from "@/app/_taste/links";
import type { AlbumPage } from "./types";
import { BAND_COVER } from "./MoreBy";
import a from "./album.module.css";
import { named } from "@discovery/cassette-kit/names";

export function Further({ p }: { p: AlbumPage }) {
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const shown = p.further.filter((f) => !gone.has(f.slug));
  if (shown.length === 0) return null;
  return (
    <section className={`${a.section} ${a.further}`} aria-labelledby="further-head">
      <div className={k.wrap}>
        <SectionHead id="further-head" answer={p.title}>
          Albums like
        </SectionHead>
        {/* each record holds the mark's room (here={false}), as in More by, so the names of the two rows sit at one height */}
        <KitProvider link={SiteLink}>
          <ul className={`${a.shelf} ${kit.kit} ${kit.follow}`}>
            {shown.map((f) => (
              <RecordTile
                key={f.slug}
                art={<AlbumCover bare imageUrl={f.cover} title="" {...BAND_COVER} onError={() => setGone((s) => new Set(s).add(f.slug))} />}
                title={f.title}
                line={[named(f.artist), f.year].filter(Boolean).join(" · ")}
                href={albumHref(f.slug)}
                here={false}
              />
            ))}
          </ul>
        </KitProvider>
      </div>
    </section>
  );
}
