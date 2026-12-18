/**
 * The record against the artist's other studio albums, as numbers only: up to five tags, each on the
 * shared measured bar (the one Known for uses), the tick for their usual and the dot in the record's
 * colour for this one; MORE or LESS past the threshold, else IN STEP (the bar unlit). No sentence. The
 * baseline is the artist's visible, enriched studio albums (the kit's rule M1). Each row rises on the
 * scroll as it comes in (the kit's one rise), and its bar fills with it: the page's focal motion.
 */

import { Measure } from "@/app/_taste/Measure";
import { AsWritten, SectionHead } from "@discovery/cassette-kit";
import k from "@/app/_taste/taste.module.css";
import type { AlbumPage } from "./types";
import a from "./album.module.css";

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function Meter({ p }: { p: AlbumPage }) {
  return (
    <section className={a.section} aria-labelledby="meter-head">
      <div className={k.wrap}>
        <SectionHead id="meter-head" lead={p.title}>
          {/* the possessive is the name's ("Metsatöll’s"), never our capitals' ("Metsatöll’S") */}
          next to <AsWritten>{`${p.artist}’s`}</AsWritten> other albums
        </SectionHead>
        <ol className={a.meterRows}>
          {p.meter.map((r, i) => (
            <li key={`${r.dim}-${r.tag}`} className={a.meterRow} data-word={r.word === "IN STEP" ? "step" : "off"} data-reveal>
              <span className={a.mDim}>{r.dim}</span>
              <span className={a.mTag}>{r.tag}</span>
              <span className={a.mScale}>
                <Measure
                  from={r.artist}
                  to={r.album}
                  dot
                  tick={r.artist}
                  tickLabel={i === 0 ? "their usual" : undefined}
                  lit={r.word !== "IN STEP"}
                  label={`${r.tag}: this record ${pct(r.album)}, their usual ${pct(r.artist)}`}
                />
              </span>
              <span className={a.mWord}>{r.word}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
