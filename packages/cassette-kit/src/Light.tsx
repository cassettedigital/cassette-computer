/**
 * Light: the small "!" that says something needs a look (the merch maker's Info tab, a product in a set that isn't
 * ready to launch, a layer whose print is cut off, the warning on the picked thing's bar). Alone it sits inline after
 * a word; holding a key (`children`) it sits on the key's top corner, so a folded panel's key still says there is
 * something to see. Its tone is the warning's or the danger's; its spoken name says what needs a look (none when the
 * words beside it already do). Its own file and sheet, so only an editor that lights something carries it.
 */

import type { ReactNode } from "react";
import l from "./light.module.css";

export function Light({
  tone = "warning",
  label = "Needs a look",
  size = "regular",
  children,
}: {
  tone?: "warning" | "danger";
  /** what a screen reader hears; "" when the words beside it say it */
  label?: string;
  /** "small": in a tab or a chip's line; a light on a key is always small */
  size?: "regular" | "small";
  /** the key it lights, on whose top corner it sits */
  children?: ReactNode;
}) {
  const said = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  const mark = (
    <b className={l.light} data-tone={tone} data-size={children ? "small" : size} {...said}>
      !
    </b>
  );
  if (!children) return mark;
  return (
    <span className={l.on}>
      {children}
      {mark}
    </span>
  );
}
