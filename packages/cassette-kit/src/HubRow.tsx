"use client";

/**
 * HubRow, Settings' HubRow: a 36pt tile with the machine's glyph, its name, a line, a chevron.
 *
 * Its rules are its own sheet's (hub.module.css), so a page waits only for the parts it draws (board #1479).
 */

import { Glyph, type Concept, ICON } from "./Glyph";
import { useKitLink } from "./KitProvider";
import s from "./hub.module.css";

export function HubRow({ glyph, name, line, href, light }: { glyph: Concept; name: string; line: string; href?: string; light?: "live" | "idle" | "offline" }) {
  const Link = useKitLink();
  const body = (
    <>
      <span className={s.hubTile}>
        <Glyph name={glyph} size={ICON.control} />
        {light && <i className={s.hubLight} data-light={light} aria-hidden="true" />}
      </span>
      <span className={s.hubText}>
        <span className={s.hubName}>{name}</span>
        <span className={s.hubLine}>{line}</span>
      </span>
      {href && (
        <span className={s.hubChev} aria-hidden="true">
          <Glyph name="chevronRight" size={ICON.row} />
        </span>
      )}
    </>
  );
  return <li>{href ? <Link href={href} className={s.hub}>{body}</Link> : <span className={s.hub}>{body}</span>}</li>;
}
