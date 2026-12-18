"use client";

/**
 * Artists as rows: a face (ArtistPicture: their photo, or with no photo their best-known cover, always a circle,
 * D46), their name, and one line under it (what they share with someone, or their genre). Each
 * row is a door to their page. Promoted from the artist page's "Artists like them".
 *
 * One column on a phone, two from 760, three from 1100, and by default never a short last row (the
 * founder, 2026-10-21): at each column count the list shows the most that fill whole rows. The cut is
 * worked out here for every count at once, and the CSS hides the extras at the width that uses it.
 * `wholeRows={false}` (results: search) shows every artist. `single` keeps one column at every width, for a
 * narrow column (the claim page's artist). `twoLines` lets the line under the name wrap to a second line (the
 * Sounds like shelf's reasons) instead of cutting off. `big` is the focal size, for a list that is a section's
 * whole point rather than a note beside it (the artist page's "If you like X for their ___"): bigger faces and
 * names. No rules between rows, as everywhere in the kit (the 2026-11-04 ruled rows were taken out 2026-11-06).
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { Bone, WithNames } from "@discovery/cassette-kit";
import { ArtistPicture } from "./ArtistPicture";
import { artistHref } from "./links";
import { fullRows } from "./rows";
import { ARTIST_FACE_BIG } from "./frame-sizes";
import type { PhotoSize } from "@/lib/images/picture";
import a from "./artists.module.css";

/** `end`: a page's own keys after the row (Saved's bookmark that takes the save out, round Save); the row's press stays its link. */
export type ArtistRow = { slug: string; name: string; photo: string | null; photoSize?: PhotoSize | null; cover?: string | null; line?: string; end?: ReactNode };

/** A face's box (artists.module.css .face, 56px; `big`, .rows.big .face, frame-sizes ARTIST_FACE_BIG). */
function Face({ r, big }: { r: ArtistRow; big: boolean }) {
  return (
    <span className={a.face}>
      <ArtistPicture name={r.name} photo={r.photo} photoSize={r.photoSize} cover={r.cover} sizes={big ? ARTIST_FACE_BIG : "56px"} />
    </span>
  );
}

// bones: own slots (with no rows, each row's face and name a bone in its slot)
export function ArtistRows({
  rows,
  waiting = 12,
  wholeRows = true,
  single = false,
  twoLines = false,
  big = false,
}: {
  /** None inside the kit's Waiting: the rows on their way (an artist's Artists like while the server works it out),
      `waiting` of them, each face and name a bone, so the list lands where they stood. */
  rows?: ArtistRow[];
  waiting?: number;
  wholeRows?: boolean;
  single?: boolean;
  twoLines?: boolean;
  big?: boolean;
}) {
  const n = rows ? rows.length : waiting;
  const in2 = wholeRows && !single ? fullRows(n, 2) : n;
  const in3 = wholeRows && !single ? fullRows(n, 3) : n;
  return (
    <ul className={[a.rows, single && a.single, big && a.big].filter(Boolean).join(" ")} aria-hidden={rows ? undefined : true}>
      {rows
        ? rows.map((r, i) => (
            <li key={r.slug} className={r.end ? a.withEnd : undefined} data-past2={i >= in2 || undefined} data-past3={i >= in3 || undefined}>
              <Link className={a.link} href={artistHref(r.slug)}>
                <Face r={r} big={big} />
                <span className={a.text}>
                  <span className={a.name}>{r.name}</span>
                  {r.line ? <span className={a.line} data-two={twoLines || undefined}><WithNames text={r.line} /></span> : null}
                </span>
              </Link>
              {r.end ? <span className={a.end}>{r.end}</span> : null}
            </li>
          ))
        : Array.from({ length: waiting }, (_, i) => (
            <li key={i} data-past2={i >= in2 || undefined} data-past3={i >= in3 || undefined}>
              <span className={a.link}>
                <span className={a.face} data-waiting="">
                  <Bone shape="circle" w="100%" />
                </span>
                <span className={a.text}>
                  <span className={a.name}>
                    <Bone shape="text" w={`${[62, 48, 70, 55, 66, 44][i % 6]}%`} />
                  </span>
                </span>
              </span>
            </li>
          ))}
    </ul>
  );
}
