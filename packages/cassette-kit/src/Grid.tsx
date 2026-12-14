"use client";

/**
 * Grid, the Library grid: tiles filling the width. Its rules share the tiles' sheet (.grid .tile and friends).
 *
 * Its rules are its own sheet's (tile.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { CSSProperties, ReactNode } from "react";
import { TileWaiting } from "./Tile";
import s from "./tile.module.css";

export function Grid({ children, min = 150, waiting }: { children?: ReactNode; min?: number; /** Its waiting form (inside Bone.tsx's Waiting): this many record tiles, each its own cover, name and line as bones. */ waiting?: number }) {
  return (
    <ol className={s.grid} style={{ "--min": `${min}px` } as CSSProperties}>
      {waiting ? Array.from({ length: waiting }, (_, i) => <TileWaiting key={i} n={i} />) : null}
      {children}
    </ol>
  );
}
