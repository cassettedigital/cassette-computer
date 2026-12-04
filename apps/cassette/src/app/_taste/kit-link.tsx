"use client";

/**
 * The website's link for the kit's parts (KitProvider): next/link, so a kit Button or Chip with an `href` moves
 * inside the site without reloading the page. PageFrame gives it to every website page (design wave 4).
 */

import Link from "next/link";
import { forwardRef, type AnchorHTMLAttributes } from "react";
import type { KitLinkProps } from "@discovery/cassette-kit";

export const SiteLink = forwardRef<HTMLAnchorElement, KitLinkProps>(function SiteLink({ href, ...rest }, ref) {
  return <Link ref={ref} href={href} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} />;
});
