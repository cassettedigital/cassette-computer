"use client";

/**
 * A review's link out, counted (lib/reviews/click.ts says what a click holds and why). The one byline
 * (./Quote.tsx Byline) draws every review's link out with this, so a review shown anywhere is counted with no work of
 * its own. A plain click, a click that asks for a new tab, or a middle click sends one beacon (lib/reviews/count.ts)
 * and does nothing else: the link stays the outlet's own address, opened by the browser in a new tab. It is drawn as
 * the byline's link (quote.module.css .byLink), so it takes no class or style of its own.
 *
 * It lives on the link, not in a listener on every page, so only pages that draw a review carry it: some pages had
 * as little as 26 bytes of first-load script to spare (pnpm speed all, 2026-12-18).
 */

import type { MouseEvent, ReactNode } from "react";
import { countReviewClick } from "@/lib/reviews/count";
import q from "./byline.module.css";

export function ReviewLink({
  outlet,
  href,
  title,
  label,
  children,
}: {
  /** The review's outlet; null draws the same link counting nothing (a quote's source that isn't a review). */
  outlet: string | null;
  href: string;
  title?: string;
  /** What the link says to a screen reader when its words alone don't (the arrow-only link). */
  label?: string;
  children: ReactNode;
}) {
  // button 0 is a click (plain or asking for a new tab), button 1 the middle click; a right click opens no review
  const count = (e: MouseEvent<HTMLAnchorElement>) => {
    if (outlet && e.button < 2) countReviewClick(outlet, e.currentTarget.href);
  };
  return (
    <a className={q.byLink} href={href} target="_blank" rel="noopener noreferrer nofollow" title={title} aria-label={label} onClick={count} onAuxClick={count}>
      {children}
    </a>
  );
}
