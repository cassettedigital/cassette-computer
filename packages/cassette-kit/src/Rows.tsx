"use client";

/**
 * Rows: a list of TrackRows. Its rules share TrackRow's sheet (.rows .row).
 *
 * Its rules are its own sheet's (rows.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { ReactNode } from "react";
import s from "./rows.module.css";

/** `short`: rows at the window's song-table height (52) with a smaller cover, for songs listed beside other results
 *  (the account window's search), where the phone cell's 76 pushed the records below the fold (BUG-1114). */
export function Rows({ children, label, short }: { children: ReactNode; label?: string; short?: boolean }) {
  return (
    <ol className={s.rows} aria-label={label} data-short={short || undefined}>
      {children}
    </ol>
  );
}
