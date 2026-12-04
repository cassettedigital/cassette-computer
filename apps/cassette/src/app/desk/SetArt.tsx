"use client";

/**
 * A set of records' picture (D45: a mix, a shelf of records): four of its covers, two by two, unless it has a drawn
 * cover of its own (the caller draws that). Fewer than four records wear the first one's cover. Each record is
 * its covers best first (albumCovers, trackCovers), so a cover that fails falls to the next as everywhere else.
 */

import { Art } from "./Art";
import d from "./desk.module.css";

export function SetArt({ records, sizes, one }: { records: string[][]; sizes: string; one?: string[] }) {
  if (records.length < 4) return <Art src={one ?? records[0] ?? null} sizes={sizes} />;
  return (
    <span className={d.mixQuad}>
      {records.slice(0, 4).map((covers, i) => (
        <Art key={covers[0] ?? i} src={covers} sizes="120px" />
      ))}
    </span>
  );
}
