"use client";

/**
 * Shelf, AlbumCarousel: one row of 150pt tiles, 12pt apart, that scrolls sideways. Its rules share the tiles' sheet:
 * the shelf's tiles are drawn by its own selectors (.shelf .tile), so the two can't be parted.
 *
 * Its rules are its own sheet's (tile.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { ReactNode } from "react";
import { TileWaiting } from "./Tile";
import s from "./tile.module.css";

export function Shelf({ children, label, waiting }: { children?: ReactNode; label?: string; /** Its waiting form (inside Bone.tsx's Waiting): this many record tiles as bones. */ waiting?: number }) {
  return (
    <ol className={s.shelf} aria-label={label}>
      {waiting ? Array.from({ length: waiting }, (_, i) => <TileWaiting key={i} n={i} />) : null}
      {children}
    </ol>
  );
}
