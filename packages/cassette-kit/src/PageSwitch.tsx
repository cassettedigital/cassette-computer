"use client";

/**
 * The switch between a place's pages (an artist's Profile, Releases and Merch; Stats' months): Segmented's look, its
 * choices links, so the address says which page is lit and Back goes back. The caller says which is current. The lit
 * page wears Segmented's own thumb, standing still. A file and sheet of its own, so the public pages that draw
 * Segmented never carry it.
 */

import { useKitLink } from "./KitProvider";
import d from "./segmented.module.css";
import s from "./pageswitch.module.css";

export function PageSwitch({ label, items }: { label: string; items: Array<{ href: string; label: string; current?: boolean }> }) {
  const Link = useKitLink();
  return (
    <nav className={`${d.seg} ${s.pages}`} aria-label={label}>
      {items.map((it) => (
        <Link key={it.href} href={it.href} aria-current={it.current ? "page" : undefined}>
          {it.current && <i className={d.segThumb} aria-hidden="true" />}
          <span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
