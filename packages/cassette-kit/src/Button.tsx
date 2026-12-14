"use client";

/**
 * The one Button (design wave 4, board #1154): one thing you press, a key with a word, a glyph or both, on the website,
 * in the account panes and in the Mac and Windows windows. It folds in the website's printed key (P1) and the kit's
 * Key, Pill, ShufflePill and SavePill.
 *
 * One look per job, never a size: `fill` (the one thing to do: the paper's ink as the fill, its paper as the label),
 * `line` (a line of the ink at the key's line alpha), `word` (just the word, a wash when pointed at) or `glass` (a key
 * over a picture, made of what a cover's play disc is made of: a record's Save and Buy on its cover); `tone="danger"`
 * for a key that removes something. Its height, its letters, its side room and the gap to its glyph come from the
 * frame's density (`data-density`, stamped by PageFrame and the compact frames): 48 on the website, the compact 34 in
 * the panes and windows (tokens.json, control.steps.action and control.letters). Round everywhere (R-round): a capsule,
 * or with `round` a circle holding the glyph alone.
 *
 * It takes no class and no style (the system's second law: a part's props are its whole contract); where it sits is
 * its parent's business. With `href` it draws a link (the app's own, through KitProvider), `opens` "tab" for one that
 * leaves in a new tab, "download" for a file.
 *
 * In a row of keys (ActionRow) every key says how it gives way (`give`): "play" (the play key, to its short word then
 * its glyph), "name" (a name with a short form), "word" (a word beside a glyph, to the glyph) or "keep" (never).
 *
 * A key whose words change with its state names every one of them in `states` (Save and Saved, Save the password and
 * Saving): it is always as wide as the widest, its glyph and words now centred as one in that room, so nothing beside
 * it moves when its state changes (the founder, 2026-12-04: "we should have them reach their maximum state size
 * so they're not constantly bouncing in size on interactions"; the play key's model, PlayKey.tsx).
 *
 * Inside a waiting set (Bone.tsx's Waiting) it draws its waiting form: its own box with its words and glyph held unseen
 * and the kit's one bone for a face, inert, so a loading state's row of keys is the row it will be (round skeletons).
 */

import { Fragment, type AnchorHTMLAttributes, type ComponentPropsWithRef, type ReactNode } from "react";
import { Bone, useWaiting } from "./Bone";
import { useKitLink } from "./KitProvider";
import { buttonClass, waitingKeyClass, type ButtonLook } from "./button-class";
import b from "./button.module.css";

/** How a key gives way in a row of keys (ActionRow, row-fit.ts). Every key in a row says one. */
export type Give = "play" | "name" | "word" | "keep";


type Own = {
  look: ButtonLook;
  /** A key that removes or ends something: its line and word in the danger colour. */
  tone?: "danger";
  /** How it gives way in a row of keys (ActionRow). */
  give?: Give;
  /** A leading glyph. */
  icon?: ReactNode;
  /** A trailing piece after the words (a menu's chevron, the out arrow): its gap opens on the spring when pointed at. */
  trail?: ReactNode;
  /**
   * The glyph alone in a circle at the key's height, for a key whose glyph says it all and which must not change size
   * as its state changes (a live stream's mute). It still needs an aria-label.
   */
  round?: boolean;
  /** Waiting on something: the leading glyph turns (the loading ring), and the key says so to a screen reader. */
  busy?: boolean;
  /** Something of this key's is playing: its leading glyph in the live orange. */
  live?: boolean;
  /**
   * Not known yet (whether you follow an artist, before the page has asked): the key keeps its room, unseen, unread
   * and out of the tab order, so the row never moves when it arrives (E-eyeline).
   */
  holds?: boolean;
  /**
   * The words of every state the key can be in, each as its children would be (`["Save", "Saving"]`, or `[<Say
   * whole="Save" />, <Say whole="Saved" />]` in a row that gives way): drawn unseen in the same place as the words now,
   * giving way with the row as they do, so the key is always the widest one's width.
   */
  states?: ReactNode[];
  children?: ReactNode;
};

type AsButton = Own & Omit<ComponentPropsWithRef<"button">, "className" | "style" | "children"> & { href?: undefined; opens?: undefined };
type AsLink = Own &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "style" | "children" | "href"> & {
    href: string;
    /** "tab": it leaves in a new tab; "download": it saves a file. */
    opens?: "tab" | "download";
    disabled?: undefined;
    type?: undefined;
  };

export type ButtonProps = AsButton | AsLink;

export function Button(props: ButtonProps) {
  const Link = useKitLink();
  const waiting = useWaiting();
  const { look, tone, give, icon, trail, round, busy, live, holds, states, children, ...rest } = props;
  const marks = {
    "data-tone": tone,
    "data-give": give ?? (round ? "keep" : undefined),
    "data-round": round || undefined,
    "data-live": live || undefined,
    "aria-busy": busy || undefined,
    ...(holds ? { "data-holds": "", "aria-hidden": true, tabIndex: -1 } : {}),
  };
  const body = states?.length ? (
    <>
      <KeyStates
        now={
          <>
            {icon}
            {children}
          </>
        }
        held={states.map((other, i) => (
          <Fragment key={i}>
            {icon}
            {other}
          </Fragment>
        ))}
      />
      {trail}
    </>
  ) : (
    <>
      {icon}
      {children}
      {trail}
    </>
  );
  if (waiting) {
    return (
      <span className={waitingKeyClass} data-give={marks["data-give"]} data-round={marks["data-round"]} data-waiting="" aria-hidden="true">
        <Bone shape="fill" />
        {body}
      </span>
    );
  }
  if (rest.href !== undefined) {
    const { href, opens, ...link } = rest as Omit<AsLink, keyof Own>;
    const away = opens === "tab" ? { target: "_blank", rel: "noopener noreferrer" } : opens === "download" ? { download: "" } : {};
    // a link off the site, to an anchor or to a file is a plain <a>; inside the app it is the app's own link
    if (opens || /^(?:https?:|mailto:|#)/i.test(href)) {
      return (
        <a {...marks} {...link} {...away} className={buttonClass(look)} href={href}>
          {body}
        </a>
      );
    }
    return (
      <Link {...marks} {...link} className={buttonClass(look)} href={href}>
        {body}
      </Link>
    );
  }
  const { type = "button", ...button } = rest as Omit<AsButton, keyof Own>;
  return (
    // the part's marks first, so a caller's own data-give, data-live or aria-busy still says its piece
    <button type={type} {...marks} {...button} className={buttonClass(look)}>
      {body}
    </button>
  );
}

/**
 * A key's glyph and words in every state it can be in, held in one cell (Button's `states`, and a key a page draws
 * itself: Buy's split half, a station's Support or Shop): `now` drawn, every one of `held` unseen in the same place, so
 * the key is the widest one's width and the shown one sits centred in it (E-eyeline; the founder, 2026-12-04). Each
 * gives way with its row as the shown one does.
 */
export function KeyStates({ now, held }: { now: ReactNode; held: ReactNode[] }) {
  return (
    <span className={b.states}>
      <span className={b.state}>{now}</span>
      {held.map((other, i) => (
        <span key={i} className={`${b.state} ${b.held}`} aria-hidden="true">
          {other}
        </span>
      ))}
    </span>
  );
}
