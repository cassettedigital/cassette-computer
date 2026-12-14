"use client";

/**
 * A station's square: its picture (the show's, the song's cover, or the station's own art), or with none,
 * or one that fails to load, the station's tile: its colour blended half into the raised stock with its
 * initials in the ink (the phone's RadioTile). Never the browser's broken-image mark.
 *
 * The picture comes through the image ladder at the size of its frame (docs/reference/CASSETTE_IMAGES.md):
 * the stations' own hosts are on the ladder's list, and anything not on it falls back to the stored address.
 */

import { useState, type CSSProperties } from "react";
import { Picture } from "@discovery/cassette-kit/picture";
import { picture } from "@/lib/images/picture";
import a from "./station-art.module.css";

export function initials(s: string): string {
  const parts = s.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || s.slice(0, 2).toUpperCase();
}

/**
 * `glass`: the station's own mark (not a show's picture or a song's cover worn in its place) under the
 * station glass (globals.css, data-station-glass); the picture then sits in a box of `className` that
 * clips it, since a picture can't draw over itself.
 *
 * Without `className` it draws its own box, `size` square, the app icon's shape with the cover's shadow (a station
 * pitch's picture of the station's page on Cassette), so a new host never has to hand it a class.
 *
 * `sizes`: a box `className` sizes by the page's width (a station page's opener) says its width as for any <img>
 * (frame-sizes.ts), so the picture is the size it is drawn at; else `size` is the frame. `priority`: above the fold, it
 * loads at once and first (the station page's mark, board #1457).
 */
export function StationArt({
  src,
  name,
  size,
  className,
  glass,
  sizes,
  priority,
}: {
  src: string | null;
  name: string;
  size: number;
  className?: string;
  glass?: boolean;
  sizes?: string;
  priority?: boolean;
}) {
  const [gone, setGone] = useState(false);
  const own = className === undefined;
  const box = own ? a.own : className;
  const sized = own ? ({ "--art-size": `${size}px` } as CSSProperties) : undefined;
  const pic = src && !gone ? picture(src, "station") : null;
  const frame = sizes ? { sizes } : { frame: size };
  if (pic && (pic.image || pic.original)) {
    if (glass) {
      return (
        <span className={box} data-station-glass="" style={{ overflow: "hidden", ...sized }}>
          <Picture {...pic} {...frame} priority={priority} fill width={size} height={size} alt="" style={{ objectFit: "cover" }} onError={() => setGone(true)} />
        </span>
      );
    }
    return <Picture {...pic} {...frame} priority={priority} className={box} style={sized} width={size} height={size} alt="" onError={() => setGone(true)} />;
  }
  return (
    <span className={box} style={sized} data-tile="" data-station-glass={glass ? "" : undefined} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
