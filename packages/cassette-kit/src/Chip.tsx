"use client";

/**
 * A chip (design wave 4: Chip moves into the kit): a short choice drawn as a small outlined capsule in the label type,
 * at the frame's chip step (36 on the website, the compact 34 in the panes and windows). A link when it has `href` (a
 * suggested search, a nearby vibe; `pressed` marks the one in force, as aria-current); a toggle when it has `onPress`
 * (a genre to leave out, your library on or off), lit in the paper's ink while `pressed`. `label` names it for a
 * screen reader when its words alone are ambiguous. Never a sentence (W2: the label role holds none).
 *
 * FilterBar sets a set of them under their caps label: a row of keys in its chips form (ActionRow, D44), wrapping onto
 * more lines rather than giving way.
 */

import type { ReactNode } from "react";
import { ActionRow } from "./ActionRow";
import { useKitLink } from "./KitProvider";
import c from "./chip.module.css";

export function Chip({
  href,
  pressed,
  onPress,
  label,
  children,
}: {
  href?: string;
  pressed?: boolean;
  onPress?: () => void;
  label?: string;
  children: ReactNode;
}) {
  const Link = useKitLink();
  if (href) {
    return (
      <Link className={c.chip} href={href} aria-current={pressed ? "true" : undefined} aria-label={label}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={c.chip} aria-pressed={!!pressed} aria-label={label} onClick={onPress}>
      {children}
    </button>
  );
}

/** A set of chips under their caps label: pick or filter. */
export function FilterBar({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className={c.group}>
      {label ? <p className={c.label}>{label}</p> : null}
      <ActionRow form="chips" label={label}>
        {children}
      </ActionRow>
    </div>
  );
}
