"use client";

/**
 * WordArt, a station with no picture (CarPlayStyle phoneWordArt): its colour run into the dark at 140 degrees, its
 * name set on it.
 *
 * Its rules are its own sheet's (wordart.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { CSSProperties } from "react";
import { wordInitials } from "./word-initials";
import s from "./wordart.module.css";

export function WordArt({ name, accent }: { name: string; accent: string }) {
  return (
    <span className={s.wordArt} style={{ "--word": accent } as CSSProperties}>
      {/* in a tile too small to read a name (wordart.module.css), the full name hides and the initials show */}
      <span className={s.wordFull}>{name}</span>
      <span className={s.wordInitials} aria-hidden="true">
        {wordInitials(name)}
      </span>
    </span>
  );
}
