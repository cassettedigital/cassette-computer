/**
 * The links, shared by the taste pages, and the one Button, which lives in the kit (design wave 4:
 * packages/cassette-kit/src/Button.tsx, one key at both densities). Never a second line of detail under a key's label
 * (the founder, 2026-10-21: the two-line Buy and "Hear it / Paranoid Android" were copy over copy). The masthead's
 * pill is the one exception to the key, and it lives with the masthead.
 *
 * ArrowLink (P2): the underlined label with its arrow, the gap opening on the spring, drawn by the kit (ARROW, design
 * wave 5 stop 3b: the windows and the kit's NextStepCard draw the same). A link that leaves
 * the site shows the up-and-out arrow, one inside it the right arrow: that is what the link does, not a
 * look. ArrowButton is the same label on a button ("+12 more songs"), with no arrow. InlineLink is a link
 * inside a sentence: the sentence's own letter, underlined; quiet, a name standing on its own that opens its page,
 * its line showing only when pointed at. InlinePress is InlineLink's look on a button, for words in a line that do a
 * thing rather than go somewhere (the disc page's "Find lyrics").
 *
 * `plain` draws a plain <a> rather than next/link, for a link that leaves the app or stays on the page;
 * a link off the site or to an anchor is always plain.
 */

import type { ComponentPropsWithRef, ReactNode } from "react";
import Link from "next/link";
import b from "./button.module.css";
import { Glyph } from "@discovery/cassette-kit";
import { ARROW } from "@discovery/cassette-kit/arrow-class";

// The one Button is the kit's (design wave 4): one key at the website's and the compact density, no class or style.
// Its class list comes from its own file, which has no "use client", so the server pages can call it.
export { Button, type Give } from "@discovery/cassette-kit/button";
export { buttonClass, type ButtonLook } from "@discovery/cassette-kit/button-class";

const external = (href: string) => /^https?:\/\//i.test(href);
const plainHref = (href: string) => external(href) || href.startsWith("#");

type LinkProps = { href: string; plain?: boolean; className?: string; children: ReactNode } & Omit<
  ComponentPropsWithRef<"a">,
  "href" | "className" | "children"
>;

/** The arrow link: inside the app next/link, or a plain <a> off the site, to an anchor or with `plain`. */
export function ArrowLink({ href, plain, className, children, ...rest }: LinkProps) {
  const cls = className ? `${ARROW} ${className}` : ARROW;
  const body = (
    <>
      {children}
      <Glyph name={external(href) ? "out" : "arrow"} size={13} />
    </>
  );
  return plain || plainHref(href) ? (
    <a className={cls} href={href} {...rest}>
      {body}
    </a>
  ) : (
    <Link className={cls} href={href} {...rest}>
      {body}
    </Link>
  );
}

/** The arrow link's label on a button ("+12 more songs"): it opens something here, so no arrow. */
export function ArrowButton({ className, children, type = "button", ...rest }: Omit<ComponentPropsWithRef<"button">, "className" | "children"> & { className?: string; children: ReactNode }) {
  return (
    <button type={type} className={className ? `${ARROW} ${className}` : ARROW} {...rest}>
      {children}
    </button>
  );
}

/** A link inside a sentence: the sentence's own letter and colour, underlined. With `out` (a link that leaves the
 *  site, in a line of details: a station's own site), underlined only when pointed at, the out arrow sliding in. With
 *  `quiet` (a name standing on its own that opens its page: the artist page's open record, its name under its cover),
 *  in the name's own type and underlined only when pointed at (C-pointer: a link's line appears): the out form's line,
 *  without its arrow, staying in the site. It wears the out class rather than a rule of its own: any change to
 *  button.module.css regroups the website's stylesheets (the speed check, card 1732). */
export function InlineLink({ href, plain, className, children, out, quiet, ...rest }: LinkProps & { out?: boolean; quiet?: boolean }) {
  const cls = [b.inline, out || quiet ? b.out : null, className].filter(Boolean).join(" ");
  if (out)
    return (
      <a className={cls} href={href} target="_blank" rel="noopener noreferrer" {...rest}>
        {children}
        <span className={b.outIcon} aria-hidden="true">
          <Glyph name="out" size={12} />
        </span>
      </a>
    );
  return plain || plainHref(href) ? (
    <a className={cls} href={href} {...rest}>
      {children}
    </a>
  ) : (
    <Link className={cls} href={href} {...rest}>
      {children}
    </Link>
  );
}

/** InlineLink's look on a button: words inside a line that do a thing here rather than go somewhere (the disc page's
 *  "Find lyrics" and its Stop). A host that draws its own line's links (the kit's Hero) draws this one too. */
export function InlinePress({ className, children, type = "button", ...rest }: Omit<ComponentPropsWithRef<"button">, "className" | "children"> & { className?: string; children: ReactNode }) {
  return (
    <button type={type} className={className ? `${b.inline} ${className}` : b.inline} {...rest}>
      {children}
    </button>
  );
}
