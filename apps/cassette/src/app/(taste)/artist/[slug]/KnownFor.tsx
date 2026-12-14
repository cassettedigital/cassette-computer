/**
 * 4. Known for: what their sound is made of, by weight, as the Known For picker ranks it, with up to
 * three of the records that show each trait most; every cover is a door into that record's page here, and
 * pointed at, names its record in a small label above it (the masthead's own key label; the founder,
 * 2026-11-17: "so I can see what album I'm hovering on").
 * The weight is the shared measured bar (the album meter's own), in the lead record's colour. The bars
 * are the page's one focal motion: each row rises on the scroll as it comes in (the kit's one rise) and
 * its bar fills with it; they stand full and still for anyone who asks for less motion.
 */

import type { CSSProperties } from "react";
import Link from "next/link";
import { Measure } from "@/app/_taste/Measure";
import { SectionHead } from "@discovery/cassette-kit";
import { Sleeve } from "@/app/_taste/Sleeve";
import k from "@/app/_taste/taste.module.css";
import { albumHref } from "@/app/_taste/links";
import type { KnownRow } from "../_lib/types";
import s from "./artist.module.css";

export function KnownFor({ rows }: { rows: KnownRow[] }) {
  return (
    <section className={s.ownSec} aria-labelledby="known-title">
      <div className={k.wrap}>
        <SectionHead id="known-title">
          Known for
        </SectionHead>
        <ol className={s.known} style={{ "--rows": Math.ceil(rows.length / 2) } as CSSProperties}>
          {rows.map((row) => (
            <li key={row.id} data-reveal>
              <span className={s.trait}>
                {row.label}
                <small>{row.category}</small>
              </span>
              {row.exemplars.length > 0 && (
                <span className={s.exemplars}>
                  {row.exemplars.map((e) => (
                    <span key={e.slug} className={s.ex} data-tip={e.title}>
                      <Link href={albumHref(e.slug)} aria-label={e.title}>
                        <Sleeve src={e.cover} title={e.title} small sizes="28px" />
                      </Link>
                    </span>
                  ))}
                </span>
              )}
              <span className={s.weight}>
                <Measure to={row.weight} />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
