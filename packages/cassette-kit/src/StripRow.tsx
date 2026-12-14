"use client";

/**
 * StripRow, Settings' StripRow: 46pt covers that fade out from 78% of the width.
 *
 * Its rules are its own sheet's (strip.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { ReactNode } from "react";
import { useKitLink } from "./KitProvider";
import s from "./strip.module.css";

export function StripRow({ covers, label }: { covers: Array<{ key: string; art: ReactNode; href?: string; title: string }>; label: string }) {
  const Link = useKitLink();
  return (
    <ol className={s.strip} aria-label={label}>
      {covers.map((c) => (
        <li key={c.key}>
          {c.href ? (
            <Link href={c.href} className={s.stripCover} title={c.title}>
              {c.art}
            </Link>
          ) : (
            <span className={s.stripCover} title={c.title}>
              {c.art}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
