"use client";

/**
 * ProfileHead's covers (ProfileHead.tsx), the one piece of it that answers a pointer.
 */

import { useState } from "react";
import Link from "next/link";
import { AlbumCover } from "@/app/components/AlbumCover";
import { STACK_BACK, STACK_FRONT } from "./frame-sizes";
import { coverClass } from "./Cover";
import { CoverGlow } from "./CoverGlow";
import { albumHref } from "./links";
import type { ProfileCover } from "./ProfileHead";
import k from "./taste.module.css";
import h from "./profile-head.module.css";

/**
 * The covers, front first, fanned, lit by the front cover's glow; each a door into its record. Pointing at one (or
 * focusing it) names it and its year in the caption line under the stack, which is kept whether or not anything is
 * named, so nothing below it moves. A cover that fails leaves the stack. Each is resized for the fan by the image
 * optimizer, never the original upload.
 */
export function ProfileStack({ covers }: { covers: ProfileCover[] }) {
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  // the cover named last, kept so its caption can fade out, and whether it is pointed at now
  const [named, setNamed] = useState<{ c: ProfileCover; on: boolean } | null>(
    null,
  );
  const drop = (slug: string) =>
    setGone((g) => (g.has(slug) ? g : new Set(g).add(slug)));
  const shown = covers.filter((c) => !gone.has(c.slug)).slice(0, 3);
  if (shown.length === 0) return null;
  const front = shown[0];
  const name = (c: ProfileCover) => () => setNamed({ c, on: true });
  const unname = (c: ProfileCover) => () =>
    setNamed((n) => (n && n.c.slug === c.slug ? { c, on: false } : n));
  return (
    <div className={h.stackBox}>
      <div className={h.stack} data-n={shown.length} data-anchor="stack">
        {front.small && <CoverGlow src={front.small} soft />}
        {/* front first, so the front cover is the first door in tab order; the CSS lays them back to front */}
        {shown.map((c, i) => (
          <Link
            key={c.slug}
            href={albumHref(c.slug)}
            className={`${coverClass} ${h.stackCover}`}
            data-at={i}
            aria-label={c.year ? `${c.title}, ${c.year}` : c.title}
            onPointerEnter={name(c)}
            onPointerLeave={unname(c)}
            onFocus={name(c)}
            onBlur={unname(c)}
          >
            <AlbumCover
              bare
              imageUrl={c.src}
              title=""
              sizes={i === 0 ? STACK_FRONT : STACK_BACK}
              priority={i === 0}
              loading="eager"
              onError={() => drop(c.slug)}
            />
          </Link>
        ))}
      </div>
      <p
        className={h.stackCap}
        data-on={named?.on || undefined}
        aria-hidden="true"
      >
        {named && (
          <>
            <span className={`${k.caption} ${h.stackTitle}`}>
              {named.c.title}
            </span>
            {named.c.year && (
              <span className={`${k.meta} ${h.stackYear}`}>{named.c.year}</span>
            )}
          </>
        )}
      </p>
    </div>
  );
}
