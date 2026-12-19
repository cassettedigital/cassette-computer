"use client";

/**
 * One dropdown menu (P4), its look and its keyboard written once: a real menu button (aria-haspopup,
 * aria-expanded, aria-controls always naming its panel) and a role="menu" panel. Enter, Space, ArrowDown
 * and ArrowUp open it, and opening puts the focus on the item the menu asks for (the current choice, the
 * store it leads with) or the first; the arrow keys move and wrap, Home and End jump, Escape closes and
 * gives the focus back to the button, Tab closes, and a click or tap outside closes. Picking closes it.
 *
 * The panel takes the colour of the button it came out of, not the site's (the founder, 2026-11-18): the
 * masthead's dark pill opens a dark panel, the near-black glass; a button on the paper (Buy, a head's word, the
 * records' sort) opens a panel of the paper, its raised stock in the same ink. And it stays attached to that
 * button: it hangs from the button's own edge, never from the row it sits in, opening inward (from its right
 * edge when the button is in the window's right half), and only slides along to stay inside the window.
 *
 * One panel (the founder, 2026-11-16): made of the masthead's pill, its near-black glass on either paper,
 * with concentric corners (menu.module.css). Group heads in the label type, items in the masthead's
 * typewriter caps; the current choice is the masthead's lift: no dot, no tick. It grows out of its
 * trigger when it opens.
 *
 * The trigger is one of the set's own parts: `trigger` "label" is the arrow link's underlined label, and
 * "button" the outlined Button, one word and the chevron, nothing else (Buy: the founder, 2026-10-21,
 * "keep the top level simple as possible"; what each store offers is the menu's to say); both carry the
 * one chevron. "text" is a small line of text in the label type with the chevron, nothing drawn around it,
 * sat right after a section head's text on the head's baseline (the records' sort: "Newest first"); `title`
 * is the text, and its spoken name is `buttonLabel`. "word" is a word in a section head, the last word of its
 * sentence: the player kit's answer face (italic, 500) in the record's colour with the chevron (the artist
 * page's "If you like Radiohead for their *sound*"); it needs the head's row to set `inline`. "avatar" is the
 * masthead's round account key,
 * the person's own face (`face`) in it; its spoken name is `buttonLabel`. "menu" is the masthead's corner key:
 * the menu's two lines and, after them, `face` (the person's face, or the empty face for no one), the lines evenly
 * between the pill's edge and the face. Its menu is the grown form (round Account, the founder 2026-12-06: "we have the
 * top right button expand instead of a pane open below it, then the user name can just appear left of the current
 * avatar"): the key's own glass grows from its corner into the menu, one motion on the panel's move, and its top row is
 * the key's row, the two lines become the close glyph riding the growing edge, the face stays exactly where it was, and
 * MenuPerson puts the name left of it. One inset, the face's own distance from the corner, for the top row, the rows
 * and the lines (10, the rows' lift 4 in, the corner 25), in the glass's ink on either paper. "split" is a split button (Buy): `primary` is its main half (a link
 * the page draws, with `splitMainClass`), and the menu opens from the chevron half beside it. "cover" is a key over a
 * picture (Buy on a record's cover): the glass key (`look`, or a host's own fill, or the quiet line a song row's keys
 * are) with its word and the chevron, its
 * panel the dark glass a dark key opens (or `stock`), hung off the page itself so nothing on the page can cover or
 * cut it, under the key or over it when the window has no room below. `align` is which edge the panel
 * hangs from; under 760 a start-aligned panel hangs from the whole row the page puts the menu in (the
 * page makes that row the positioned box), so a long line never wraps. "row" hangs it from the start of
 * that row at every width (Buy: the last of a row of buttons, its menu opens under the whole row, never
 * past the window's edge).
 *
 * `held` draws the panel alone, open where it sits in the page, without its key: a menu shown beside the key it comes
 * out of (a station's pitch shows Buy's stores this way, so they're seen without a click). Its rows are live, the
 * keyboard walks them, and nothing moves the focus to it. `away` is the other half: the key alone, its panel held
 * elsewhere on the page. The page holds the two together with `open` and `onOpenChange`, so the key's chevron says
 * whether its stores are showing, and pressing it closes and opens them in place (never a second panel over the page).
 *
 * Items: MenuRadio (one choice of several), MenuLink (a store), MenuFold (a store whose rows fold under it),
 * MenuItem (a plain place or action: the account's Apps, Settings, Sign out), MenuPerson (the signed-in person at the
 * top of the masthead's menu), MenuLine (a line between kinds of rows).
 */

import { Children, createContext, Fragment, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode } from "react";
import type { Give } from "./Button";
import { buttonClass } from "./button-class";
import m from "./menu.module.css";
import t from "./taste.module.css";
import { Glyph, type GlyphName, ICON } from "./Glyph";
import { useKitMenu } from "./KitProvider";
import { Bone, useWaiting } from "./Bone";
import { Alone, Brief } from "./Brief";
import { Marked, markedWords } from "./Marks";

import { LIST_MIN, panelUp } from "./menu-side";
/** the first thing inside a panel that scrolls on its own: the list that gives up height when the window is short */
const scrollsIn = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>("*")).find((n) => /auto|scroll/.test(getComputedStyle(n).overflowY)) ?? null;

const Ctx = createContext<{ close: (refocus: boolean) => void } | null>(null);
function usePanel() {
  const v = useContext(Ctx);
  if (!v) throw new Error("A menu item outside a Menu");
  return v;
}

export function Menu({
  trigger,
  align,
  label,
  title,
  face,
  primary,
  brief,
  alone,
  buttonLabel,
  focusOnOpen,
  onWarm,
  give,
  look = "glass",
  stock = "dark",
  held = false,
  away = false,
  open: openAsked,
  onOpenChange,
  children,
}: {
  trigger: "label" | "button" | "text" | "avatar" | "word" | "menu" | "split" | "cover";
  align: "start" | "end" | "row";
  /** The menu's spoken name. */
  label: string;
  /** trigger "split": the main half, drawn by the page (a link with `splitMainClass`). */
  primary?: ReactNode;
  /** trigger "split": the glyph the key keeps where its row's bar is down to glyphs (card 1566, row-fit.ts): the menu's
      half stands for the whole key (Buy's bag). */
  brief?: ReactNode;
  /** trigger "split": the key's word on the menu's half where the key is always a menu (Buy on the website, card 1566):
      "Buy". */
  alone?: ReactNode;
  /** The button's word ("Buy"), the small text of a "text" trigger, the word of a "word" one. */
  title?: ReactNode;
  /** trigger "avatar" or "menu": the person's photo or initial (or, for "menu", the empty face). */
  face?: ReactNode;
  /** The button's spoken name, when it should say more than its word. */
  buttonLabel?: string;
  /** Which item takes the focus on opening; the first when this gives none. */
  focusOnOpen?: (items: HTMLElement[]) => HTMLElement | undefined;
  /** Runs when a person points at, focuses or opens the button: the moment to fetch what the menu shows
   *  (Buy asks for Apple's price then, never at render, so a crawler never sets it off). */
  onWarm?: () => void;
  /** trigger "button" in a row of keys (ActionRow): how it gives way, as every key in a row says (Button's `give`). */
  give?: Give;
  /** trigger "cover": the key's look, the glass every key over a picture is made of, or a host's own `fill` (a
      partner's page dresses it in its look through the key tokens around it), or the quiet `line` of a song row's keys. */
  look?: "glass" | "fill" | "line";
  /** trigger "cover": the panel's stock. A glass key opens the dark glass, as a dark key does; a host's own fill key
      opens its page's paper ("light", "dark", or "auto" to follow the device). */
  stock?: "dark" | "light" | "auto";
  /** The panel alone, open where it sits in the page, without its key (the menu shown beside its key). */
  held?: boolean;
  /** The key alone, its panel `held` elsewhere on the page; the page holds the two together with `open`. */
  away?: boolean;
  /** Open or closed, held by the page (a `held` panel and its `away` key); left out, the menu holds it itself. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  // inside the Mac and Windows apps the key opens the system's own menu, made from these same lines (D16)
  const native = useKitMenu();
  // inside a waiting set (Bone.tsx) a split key draws its waiting form: its own two halves, its words held unseen, the
  // kit's one bone for a face, so a loading state's Buy is as wide as the Buy it stands for and gives way as it does
  const waiting = useWaiting();
  const [openHere, setOpenHere] = useState(false);
  const asked = openAsked !== undefined;
  const open = asked ? openAsked : openHere;
  const setOpen = (to: boolean | ((was: boolean) => boolean)) => {
    const next = typeof to === "function" ? to(open) : to;
    if (asked) onOpenChange?.(next);
    else setOpenHere(next);
  };
  // shown in place (a held panel, or the key that answers for one): never placed on the window, never takes the focus
  const inPlace = held || away;
  // which edge it hangs from, worked out as it opens: inward, toward the middle of the window, so a menu at the
  // page's right (Buy, at the end of a row) opens leftward and never runs off (the founder, 2026-11-18)
  const [side, setSide] = useState<"start" | "end">(align === "end" ? "end" : "start");
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // the panel's own scrolling list (Buy's stores), and its height while whole: shortened when the window hasn't room
  const scroller = useRef<HTMLElement | null>(null);
  const whole = useRef(0);
  // the side, over or under its key, the panel took as it opened, kept while it stays open (menu-side.ts)
  const upNow = useRef<boolean | null>(null);
  const focusRef = useRef(focusOnOpen);
  focusRef.current = focusOnOpen;
  // a key over a cover hangs its panel off the page itself, in the browser's top layer (a popover): inside the cover
  // the next record along would paint over it, and a cover that clips, or a shelf that scrolls sideways, would cut it
  // off. It stays where it is in the page's order, after its key, so it keeps the page's colours and Tab moves on.
  // The split key (Buy) does the same: drawn in place, a later section of the page painted over its stores (the
  // artist page's record panel, cut off by the songs under it; the founder, 2026-12-17: "this dropdown not working")
  const page = (trigger === "cover" || trigger === "split") && !inPlace;

  // the items the keys walk: never one a page has hidden (Buy's chips leave stores out)
  const items = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []).filter((el) => !el.hidden);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  // on open, the focus lands on the asked-for item; a click or tap outside closes
  useEffect(() => {
    if (!open || inPlace) return;
    const list = items();
    // a pointer's press never scrolls the page: the button it pressed would slide out from under it (card 1119). A key
    // opened it when the button still shows its focus ring; only then may taking the focus scroll to the row
    (focusRef.current?.(list) ?? list[0])?.focus({ preventScroll: !button.current!.matches(":focus-visible") });
    const away = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!wrap.current?.contains(at) && !panel.current?.contains(at)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    // while it's open the page says so on its root (data-menu, a count): one row lit at a time, the one holding the
    // menu, so a song row pointed at meanwhile stays dark (cover-actions.module.css; the founder, 2026-12-18)
    const root = document.documentElement;
    root.dataset.menu = String(Number(root.dataset.menu ?? 0) + 1);
    return () => {
      document.removeEventListener("pointerdown", away);
      const left = Number(root.dataset.menu ?? 1) - 1;
      if (left > 0) root.dataset.menu = String(left);
      else delete root.dataset.menu;
    };
  }, [open]);

  // off the page (a cover's key, a split key): the panel is placed on the window itself, hung from the key's own edge,
  // under it or, when the window has no room below, over it; it follows the key as the page or a shelf scrolls, grows
  // with what it holds (Buy's chips), and closes once the key has left the window. A split key's panel hangs from the
  // whole key, both halves, from the edge toward the window's middle (`side`), as it did drawn in place
  useLayoutEffect(() => {
    const el = panel.current;
    const key = trigger === "split" ? button.current?.parentElement : button.current;
    if (!open || !page || !el || !key) return;
    scroller.current?.style.removeProperty("max-height");
    scroller.current = null;
    upNow.current = null;
    let frame = 0;
    // the top layer where the browser has one; elsewhere the panel is fixed to the window from where it sits
    const top = "showPopover" in el;
    if (top && !el.matches(":popover-open")) el.showPopover();
    const place = () => {
      const b = key.getBoundingClientRect();
      if (b.bottom < 0 || b.top > window.innerHeight) return setOpen(false);
      const room = 12;
      const gap = 6;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // from the key's own left edge (a split key's right edge when it sits in the window's right half), so it stays
      // under its own key (a cover's slides back only as far as the window needs); a cover's grows out of the key's middle, a split
      // key's out of the edge it hangs from, wherever along its top (or foot) the key ends up
      const split = trigger === "split";
      // a split key tucked under the round play key beside it (the bar, card 1566) hangs from where it shows, the
      // play key's far edge, not from its own edge hidden under the circle: hung from that, it sat under nothing
      // (the founder, 2026-12-17: "awkwardly aligned, not centered, not left or right aligned")
      // When the window has no room for it there, it lines up with the whole row's own edge on that side, and failing
      // that it sits centred under the row, and failing that it lines up with the row's other edge, so it always
      // shares a line with something above it
      const { start, end } = shown(key, b);
      const toEnd = split && side === "end";
      const row = split ? rowSpan(key) : null;
      const fits = (x: number) => x >= room - 0.5 && x + w <= window.innerWidth - room + 0.5;
      const spots = [toEnd ? end - w : start];
      if (row) spots.push(toEnd ? row.end - w : row.start, (row.start + row.end - w) / 2, toEnd ? row.start : row.end - w);
      const edge = toEnd ? end : start;
      const left = spots.find(fits) ?? Math.max(room, Math.min(spots[0], window.innerWidth - room - w));
      // under the key, or over it when only there has room; with room on neither side it stays under its key, and the
      // panel's own scrolling list gives up what the window hasn't got, so its last row is always in reach (BUG-1537,
      // card 1776; the founder, 2026-12-18: "users should always be able to get to the bottom of the buy menu ... the
      // buy menu should just land a bit shorter")
      const below = window.innerHeight - room - (b.bottom + gap);
      const above = b.top - gap - room;
      const list = scroller.current ?? (scroller.current = scrollsIn(el));
      // its list's own height with nothing held back, kept while it's whole, is as tall as it ever grows back to
      if (list && !list.style.maxHeight) whole.current = list.clientHeight;
      // the side it opened on it keeps while open, its list giving up height first; it changes side only when that
      // side can't hold it with its list at two rows, its last row out of reach (menu-side.ts; the founder, 2026-12-18:
      // "VERY quick to pick a different side ... make it a bit less eager")
      const least = list ? h - list.clientHeight + Math.min(LIST_MIN, whole.current) : h;
      const was = upNow.current;
      const up = panelUp({ was, h, least, below, above, list: list !== null });
      upNow.current = up;
      const over = h - (up ? above : below);
      if (list) {
        if (over > 0 || list.style.maxHeight) {
          const fit = Math.floor(list.clientHeight - over);
          if (fit >= whole.current) list.style.removeProperty("max-height");
          else list.style.maxHeight = `${Math.max(LIST_MIN, fit)}px`;
        }
      }
      // the height it has now its list may have given some up, so a panel over its key sits right on it
      const tall = list ? el.offsetHeight : h;
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(up ? b.top - gap - tall : b.bottom + gap)}px`;
      el.style.transformOrigin = `${Math.round((split ? Math.min(Math.max(edge, left), left + w) : b.left + b.width / 2) - left)}px ${up ? "100%" : "0"}`;
      if (up) el.dataset.up = "";
      else delete el.dataset.up;
      // a change of side is never a jump: it grows out of its key on the new side as it opened
      if (was !== null && was !== up) regrow(el);
    };
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    place();
    const grows = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(soon);
    grows?.observe(el);
    window.addEventListener("scroll", soon, true);
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      grows?.disconnect();
      window.removeEventListener("scroll", soon, true);
      window.removeEventListener("resize", soon);
      // it leaves the top layer once it has gone back into its key (menu.module.css: closing takes the quick move),
      // unless it opened again meanwhile
      if (top && el.matches(":popover-open")) {
        const ms = motionMs(el, "--motion-quick");
        if (ms)
          window.setTimeout(() => {
            if (el.isConnected && el.hidden && el.matches(":popover-open")) el.hidePopover();
          }, ms);
        else el.hidePopover();
      }
    };
  }, [open, page, side]);

  // attached: the panel hangs from its button's edge and only slides along it to stay inside the window
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el || page || inPlace) return;
    el.style.removeProperty("--menu-slide");
    // its laid-out box, not its drawn one: it opens from a slightly smaller scale, which a bounding box would read.
    // Measured from the box it actually hangs from, which isn't always its own button: on a phone the masthead
    // stretches its menu across the whole bar, and measuring from the button there threw it off the left edge
    const from = el.offsetParent;
    if (!from) return;
    const left = from.getBoundingClientRect().left + from.clientLeft + el.offsetLeft;
    const right = left + el.offsetWidth;
    const room = 12;
    let dx = 0;
    if (right > window.innerWidth - room) dx = window.innerWidth - room - right;
    if (left + dx < room) dx = room - left;
    if (dx) el.style.setProperty("--menu-slide", `${Math.round(dx)}px`);
  }, [open, side]);

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") setOpen(false);
  };

  // Enter and Space open it as a click does; the arrows open it too
  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      if (native) native(entriesOf(children), belowOf(button.current));
      else setOpen(true);
    }
  };

  const menuId = `${id}-menu`;
  // the corner key's menu grows out of the key itself (the grown form)
  const grown = trigger === "menu";
  const hasPerson = grown && Children.toArray(children).some((c) => isValidElement(c) && c.type === MenuPerson);
  // the masthead's keys are on its dark pill, so their panel is the dark glass; every other trigger sits on the paper
  const ink = trigger === "avatar" || trigger === "menu" || (trigger === "cover" && stock === "dark");
  const buttonProps = {
    ref: button,
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
    "aria-controls": menuId,
    "aria-label": buttonLabel,
    onClick: () => {
      onWarm?.();
      if (native) {
        native(entriesOf(children), belowOf(button.current));
        return;
      }
      if (!open && align !== "end") {
        const r = wrap.current?.getBoundingClientRect();
        if (r) setSide(r.left + r.width / 2 > window.innerWidth / 2 ? "end" : "start");
      }
      setOpen((o) => !o);
    },
    onKeyDown: onButtonKey,
    ...(onWarm ? { onPointerEnter: onWarm, onFocus: onWarm } : {}),
  };
  const chevron = (
    <span className={m.chev} aria-hidden="true">
      <Glyph name="chevron" size={12} />
    </span>
  );

  return (
    <Ctx.Provider value={{ close }}>
      {/* rows: apart (one trigger of these is drawn, never two side by side) */}
      <div ref={wrap} className={m.wrap} data-align={align} data-side={side} data-open={open || undefined}>
        {held ? null : trigger === "text" ? (
          <button type="button" className={m.text} data-open={open || undefined} {...buttonProps}>
            {title}
            {chevron}
          </button>
        ) : trigger === "avatar" ? (
          <button type="button" className={m.avatar} data-open={open || undefined} {...buttonProps}>
            {face}
          </button>
        ) : trigger === "split" && waiting ? (
          <span className={m.split} data-split="" data-waiting="" aria-hidden="true">
            <Bone shape="fill" />
            {primary}
            <span className={m.splitMore} data-split-more="">
              {alone && <Alone>{alone}</Alone>}
              {brief && <Brief>{brief}</Brief>}
              <Glyph name="chevron" size={ICON.small} />
            </span>
          </span>
        ) : trigger === "split" ? (
          <span className={m.split} data-split="" data-open={open || undefined}>
            {primary}
            <button type="button" className={m.splitMore} data-split-more="" {...buttonProps}>
              {alone && <Alone>{alone}</Alone>}
              {brief && <Brief>{brief}</Brief>}
              <Glyph name="chevron" size={12} />
            </button>
          </span>
        ) : trigger === "menu" ? (
          <button type="button" className={m.menuKey} data-open={open || undefined} {...buttonProps}>
            <Glyph name="menu" size={ICON.control} />
            {face}
          </button>
        ) : trigger === "word" ? (
          <button type="button" className={m.word} data-open={open || undefined} {...buttonProps}>
            <span className={m.wordText}>{title}</span>
            {chevron}
          </button>
        ) : trigger === "cover" ? (
          <button type="button" className={buttonClass(look, m.cover)} data-open={open || undefined} {...buttonProps}>
            {title}
            {chevron}
          </button>
        ) : trigger === "label" ? (
          <button type="button" className={`${m.arrow} ${m.label}`} {...buttonProps}>
            {title}
            {chevron}
          </button>
        ) : (
          <button type="button" className={buttonClass("line", m.button)} data-give={give} {...buttonProps}>
            {title}
            {chevron}
          </button>
        )}
        {away ? null : (
        <div
          ref={panel}
          id={menuId}
          role="menu"
          aria-label={label}
          className={[ink ? t.dark : trigger === "cover" && stock === "light" ? t.light : "", m.panel].filter(Boolean).join(" ")}
          data-tone={ink ? "ink" : "paper"}
          data-layer={page ? "page" : undefined}
          data-held={held || undefined}
          data-grown={grown || undefined}
          popover={page ? "manual" : undefined}
          hidden={held ? asked && !open : !open}
          // open, it is what Escape closes first (a Dialog around it waits its turn: Pages.tsx Dialog)
          data-escape={open || undefined}
          onKeyDown={onMenuKey}
        >
          {grown ? (
            <>
              {/* the key's two lines, become the close glyph where the key's row starts: a pointer's close (the key
                  itself and Escape are the menu's own), so it stays out of the list the keys walk */}
              <button type="button" className={m.growClose} tabIndex={-1} aria-hidden="true" onClick={() => close(true)}>
                <Glyph name="close" size={ICON.control} />
              </button>
              {/* no one signed in: the key's empty face stays where it was */}
              {hasPerson ? null : (
                <span className={m.growFace} aria-hidden="true">
                  {face}
                </span>
              )}
            </>
          ) : null}
          {children}
        </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

/** One of the kit's motion durations as this element reads it, in ms: 0 for someone who asks for less motion, as
    system.css stills every one of them. */
function motionMs(el: HTMLElement, name: string): number {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  const n = parseFloat(v);
  return Number.isFinite(n) ? (v.endsWith("ms") ? n : n * 1000) : 0;
}

/** A panel changing side grows out of its key there as it does opening (menu.module.css .panel: in on the quick
    move, settling on the move), so it never jumps from one side to the other. */
function regrow(el: HTMLElement) {
  const fade = motionMs(el, "--motion-quick");
  const move = motionMs(el, "--motion-move");
  if (!move || typeof el.animate !== "function") return;
  const easing = getComputedStyle(el).getPropertyValue("--curve-move").trim() || "ease-out";
  const from = "up" in el.dataset ? "0 6px" : "0 -6px";
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing });
  el.animate([{ scale: "0.96", translate: from }, { scale: "1", translate: "0 0" }], { duration: move, easing });
}

/** The class for a split trigger's main half (the page draws the link itself). */
export const splitMainClass = m.splitMain;

/** A labelled group of items; its head is for the eye, the group's label for the ear. */
export function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={m.group}>
      <span className={m.head} aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}

/**
 * A menu's head line: what the rows are for, quietly, and at its end one Tip saying once what's true of every row
 * (Buy: where the money goes and who sets the prices; the founder, 2026-11-25: "This should be a tooltip"), so the
 * panel never closes on a paragraph.
 */
export function MenuHead({
  children,
  tip,
  to,
  overTrack,
}: {
  children: ReactNode;
  tip?: ReactNode;
  /** a track's edge comes right under it (Buy's chips): its words and keys sit midway between the panel's top and that
      edge (the founder, 2026-12-17: the ? and sliders were "closer to the bar below than the top") */
  overTrack?: boolean;
  /** the one way from the menu to where its rows are set (Buy's ≡ to your Stores page, card 1739: the founder, 2026-12-17,
      "a single hamburger menu that took you to the customize page"): a glyph key the size of the Tip's "?", last on the line */
  to?: { href: string; label: string; glyph?: GlyphName; onOpen?: (e: MouseEvent<HTMLAnchorElement>) => void };
}) {
  return (
    <div className={`${m.head} ${m.headRow}`} data-over-track={overTrack ? "" : undefined}>
      <span className={m.headWords}>{children}</span>
      {tip}
      {to && <HeadKey href={to.href} label={to.label} glyph={to.glyph ?? "sliders"} onOpen={to.onOpen} />}
    </div>
  );
}

/** MenuHead's way out: a menu item the keys walk to, drawn as the "?" is (a 20px key, a 44px touch, the quiet ink lit when
 *  pointed at), so the head line keeps its height. */
function HeadKey({ href, label, glyph, onOpen }: { href: string; label: string; glyph: GlyphName; onOpen?: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const { close } = usePanel();
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    onOpen?.(e);
    close(false);
  };
  return (
    <a role="menuitem" tabIndex={-1} className={m.headKey} href={href} aria-label={label} title={label} onClick={open}>
      <Glyph name={glyph} size={ICON.small} />
    </a>
  );
}

/** One choice of several: the current one is a lit row. Picking closes the menu and gives the focus back to the button. */
export function MenuRadio({ checked, onPick, children }: { checked: boolean; onPick: () => void; children: ReactNode }) {
  const { close } = usePanel();
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      tabIndex={-1}
      className={m.item}
      onClick={() => {
        onPick();
        close(true);
      }}
    >
      {children}
    </button>
  );
}

/**
 * One store (Buy): its name, and at the right its price when the store gave us one. Pointing at it swaps the
 * price for its way out (`go`: "Buy" for our own checkout, drawn in the orange, or "Open" for a store that
 * leaves the site). `what` says what you get there, quietly, under the name (the founder, 2026-10-21: "what each store
 * offers is the menu's to say"). `chosen` is the store the person's Buy button goes to: the lift. Picking follows the
 * link and closes the menu; a pick that starts something of its own first (a checkout) stops the link
 * through the click it is handed. `sponsored` marks a store link that can earn us a commission. `hidden`
 * leaves it out while the menu's chips narrow the stores.
 */
export function MenuLink({
  href,
  external,
  sponsored = false,
  chosen,
  name,
  price,
  go,
  hidden,
  store,
  what,
  icon,
  picture,
  onPick,
}: {
  href: string;
  external: boolean;
  /** A store copy's own picture leading the row (a copy in Buy's Rough Trade fold, special or standard), drawn by the kit's Picture
      at the frame bar.css gives it (data-store-picture), with no shadow: one of the row's words, not an object. */
  picture?: ReactNode;
  sponsored?: boolean;
  chosen: boolean;
  /** What you get there ("New CD or vinyl"), a quiet line under the store's name. */
  what?: ReactNode;
  /** A glyph leading the row, for a row that isn't a store (a station's own support page). */
  icon?: GlyphName;
  /** The store's key, for the page to find its row (the focus on opening). */
  store?: string;
  name: ReactNode;
  price: ReactNode | null;
  go: "Buy" | "Open";
  hidden?: boolean;
  onPick: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { close } = usePanel();
  return (
    <a
      role="menuitem"
      tabIndex={-1}
      className={icon ? `${m.item} ${m.store} ${m.withIcon}` : `${m.item} ${m.store}`}
      data-lit={chosen || undefined}
      data-store={store}
      hidden={hidden}
      href={href}
      {...(external
        ? {
            target: "_blank",
            // A store link that can earn never drops the referrer: the network has to see
            // the click came from our page (the Amazon closure, BUG-335; Sovrn's site check).
            rel: sponsored ? "noopener nofollow sponsored" : "noopener noreferrer nofollow",
          }
        : {})}
      onClick={(e) => {
        onPick(e);
        close(false);
      }}
    >
      {icon ? <Glyph name={icon} size={ICON.control} /> : null}
      {picture ? <span data-store-picture="">{picture}</span> : null}
      <span className={m.storeName}>
        {name}
        {what ? <span className={m.storeWhat}>{what}</span> : null}
      </span>
      <span className={m.storeEnd}>
        {price != null && <span className={m.price}>{price}</span>}
        {go === "Open" && (
          <span className={m.rest} aria-hidden="true">
            <Glyph name="out" size={ICON.small} />
          </span>
        )}
        <span className={m.go} data-ours={go === "Buy" || undefined} aria-hidden="true">
          {go}
          {go === "Open" && <Glyph name="out" size={11} />}
        </span>
      </span>
    </a>
  );
}

/** A line between kinds of rows (the masthead's menu: you above it, the places below). */
export function MenuLine({ hidden }: { hidden?: boolean }) {
  return <div className={m.line} role="separator" hidden={hidden} />;
}

/** The signed-in person, in the grown corner menu's top row: their name left of their one picture, which stays exactly
 *  where it sat in the key; pressing either goes to their account (round Account: no second picture, no caption).
 *  `place` names where it goes, read after the name ("Riley, Account"), since the row shows only the name. */
export function MenuPerson({ href, face, name, place }: { href: string; face: ReactNode; name: string; place: string }) {
  const { close } = usePanel();
  return (
    <a role="menuitem" tabIndex={-1} className={`${m.item} ${m.person}`} href={href} aria-label={`${name}, ${place}`} onClick={() => close(false)}>
      <span className={m.personName}>{name}</span>
      <span className={m.personFace} aria-hidden="true">
        {face}
      </span>
    </a>
  );
}

/**
 * A store that folds (Buy's Rough Trade, the founder 2026-12-18: "tucked into an accordion with sticky open/close memory"):
 * one row says the store, what it has and its prices, with a chevron; pressing it opens or closes the rows it holds,
 * under it and set in from it, and the panel stays open with the focus where it was. The page keeps open or closed (Buy
 * remembers it in the browser). `hidden` leaves the row and what it holds out while the menu's chips narrow the stores;
 * `chosen` is the lift, as on MenuLink. Its price stays while it's pointed at: it goes nowhere, so there's no Open to show
 * (bar.css, read off data-fold).
 */
export function MenuFold({
  name,
  what,
  price,
  open,
  onToggle,
  store,
  chosen = false,
  hidden,
  children,
}: {
  name: ReactNode;
  what?: ReactNode;
  price?: ReactNode | null;
  open: boolean;
  onToggle: () => void;
  store?: string;
  chosen?: boolean;
  hidden?: boolean;
  /** The rows it holds, drawn while it's open: MenuLinks. */
  children: ReactNode;
}) {
  const body = useId();
  return (
    <>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        aria-expanded={open}
        aria-controls={body}
        className={`${m.item} ${m.store}`}
        data-fold=""
        data-lit={chosen || undefined}
        data-store={store}
        hidden={hidden}
        onClick={onToggle}
      >
        <span className={m.storeName}>
          {name}
          {what ? <span className={m.storeWhat}>{what}</span> : null}
        </span>
        <span data-fold-end="">
          {price != null && (
            <span className={m.price} data-fold-price="">
              {price}
            </span>
          )}
          <Glyph name={open ? "chevronUp" : "chevronDown"} size={ICON.small} />
        </span>
      </button>
      <div id={body} role="group" data-folded="" hidden={hidden || !open}>
        {open && !hidden ? children : null}
      </div>
    </>
  );
}

/**
 * A plain item: a place (`href`, a plain link, so it can leave this app for the dashboard) or an action
 * (`onPick` alone, a button). Picking closes the menu; an action gives the focus back to the button.
 * `icon` leads the row with its glyph (the masthead's menu, where each place wears the icon it has in the
 * pill); `current` marks the page you are on (a lit row, and aria-current). `className` lets a page show or
 * hide a row by its own rules.
 */
export function MenuItem({
  href,
  onPick,
  icon,
  current,
  children,
}: {
  href?: string;
  onPick?: () => void;
  icon?: GlyphName;
  current?: boolean;
  children: ReactNode;
}) {
  const { close } = usePanel();
  const cls = icon ? `${m.item} ${m.withIcon}` : m.item;
  const body = icon ? (
    <>
      <Glyph name={icon} size={ICON.control} />
      <span>{children}</span>
    </>
  ) : (
    children
  );
  return href ? (
    <a
      role="menuitem"
      tabIndex={-1}
      className={cls}
      data-lit={current || undefined}
      aria-current={current ? "page" : undefined}
      href={href}
      onClick={() => {
        onPick?.();
        close(false);
      }}
    >
      {body}
    </a>
  ) : (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={cls}
      onClick={() => {
        onPick?.();
        close(true);
      }}
    >
      {body}
    </button>
  );
}


/* ── the system's own menu, inside the apps (D16): the lines a menu holds, as the app's menu takes them ── */

/** Where a menu opened from the keyboard or a key hangs: under the key's start edge, in the window's points. */
/** Where a key shows: its own edges, less any round play key beside it that sits over its end (the bar's tuck). */
function shown(key: HTMLElement, b: DOMRect): { start: number; end: number } {
  let start = b.left;
  let end = b.right;
  const play = '[data-give="play"], [data-round]';
  let at: Element | null = key;
  for (let i = 0; at && i < 4; i++, at = at.parentElement) {
    const before = at.previousElementSibling;
    const after = at.nextElementSibling;
    if (before?.matches(play)) start = Math.max(start, Math.min(before.getBoundingClientRect().right, end));
    if (after?.matches(play)) end = Math.min(end, Math.max(after.getBoundingClientRect().left, start));
  }
  return { start, end };
}

/** The row of keys a key sits in, as far as its keys reach (not the row's own box, which may run wider). */
function rowSpan(key: HTMLElement): { start: number; end: number } | null {
  const row = key.parentElement?.closest("[data-form]");
  if (!row) return null;
  const boxes = Array.from(row.children)
    .map((k) => k.getBoundingClientRect())
    .filter((r) => r.width > 0);
  if (!boxes.length) return null;
  return { start: Math.min(...boxes.map((r) => r.left)), end: Math.max(...boxes.map((r) => r.right)) };
}

function belowOf(el: HTMLElement | null): { x: number; y: number } | undefined {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.bottom + 4 };
}
/** A right click's menu opens where the pointer is; a key's (its ···, pressed or reached from the keyboard) hangs under
    the key, as a Mac pull-down does. */
function placeOf(e: MouseEvent): { x: number; y: number } | undefined {
  if (e.type === "contextmenu") return undefined;
  return belowOf(e.currentTarget as HTMLElement);
}
/** A line's words, read out of what it draws. */
function wordsOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(wordsOf).join("");
  // a row's words and marks (Buy's second lines) say what they show
  if (isValidElement(node) && node.type === Marked) return markedWords(node.props as Parameters<typeof markedWords>[0]);
  if (isValidElement(node)) return wordsOf((node.props as { children?: ReactNode }).children);
  return "";
}
/** Follow a link the way a click on it would, so the app's own link catcher decides where it goes. */
function follow(href: string, away?: boolean) {
  const a = document.createElement("a");
  a.href = href;
  if (away) {
    a.target = "_blank";
    a.rel = "noopener";
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
}
/** The click a store row's pick is handed when the system's menu picks it: a pick that starts something of its own
    (Buy inside the apps opens the store in the person's browser) stops the link through it, as it does on the page,
    so the store opens once, not twice. */
function pickEvent() {
  let stopped = false;
  const e = {
    preventDefault() {
      stopped = true;
    },
    stopPropagation() {},
    get defaultPrevented() {
      return stopped;
    },
  } as unknown as MouseEvent<HTMLAnchorElement>;
  return { e, stopped: () => stopped };
}
/** A store row as one line of the system's menu, which draws one line of words: its name, then what you get there and
    its price, as the house row shows them (the name, the quiet line under it, the price at its end). */
function storeWords(p: Record<string, unknown>): string {
  return [p.name, p.what, p.price].map((part) => wordsOf(part as ReactNode).trim()).filter(Boolean).join(" · ");
}
/** The flyout's lines as menu lines: a group's head or a menu's head as a caption, a choice checked (the store a
    person's Buy goes to, too), a line between kinds, and a line of small print (a menu's `<p>`) as a caption at its
    place. A row the page has hidden stays out. Before 2026-12-13 a store row handed its children, which it has none
    of, so Buy inside the Mac and Windows apps opened a menu of blank lines (the founder: "a tall empty sliver"). */
export function entriesOf(children: ReactNode): MenuEntry[] {
  const out: MenuEntry[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<Record<string, unknown>>;
    const p = el.props;
    if (el.type === Fragment) out.push(...entriesOf(p.children as ReactNode));
    else if (el.type === MenuGroup) {
      if (out.length && out[out.length - 1] !== "separator") out.push("separator");
      out.push({ caption: String(p.label) }, ...entriesOf(p.children as ReactNode));
    } else if (el.type === MenuRadio) out.push({ label: wordsOf(p.children as ReactNode), checked: !!p.checked, onSelect: () => (p.onPick as () => void)() });
    else if (el.type === MenuHead) {
      const words = wordsOf(p.children as ReactNode).trim();
      if (words) out.push({ caption: words });
    } else if (el.type === MenuLink) {
      if (p.hidden) return;
      out.push({
        label: storeWords(p),
        checked: p.chosen ? true : undefined,
        onSelect: () => {
          const pick = pickEvent();
          (p.onPick as ((e: MouseEvent<HTMLAnchorElement>) => void) | undefined)?.(pick.e);
          if (!pick.stopped()) follow(String(p.href), /^https?:/i.test(String(p.href)));
        },
      });
    } else if (el.type === MenuFold) {
      // the system's menu can't fold: the store's name heads the rows it holds, every one of them
      if (p.hidden) return;
      const words = wordsOf(p.name as ReactNode).trim();
      if (words) out.push({ caption: words });
      out.push(...entriesOf(p.children as ReactNode));
    } else if (el.type === "p") {
      const words = wordsOf(p.children as ReactNode).trim();
      if (words) {
        if (out.length && out[out.length - 1] !== "separator") out.push("separator");
        out.push({ caption: words });
      }
    }
    else if (el.type === MenuItem)
      out.push({
        label: wordsOf(p.children as ReactNode),
        onSelect: () => {
          (p.onPick as (() => void) | undefined)?.();
          if (p.href) follow(String(p.href));
        },
      });
    else if (el.type === MenuLine) {
      if (!p.hidden && out.length && out[out.length - 1] !== "separator") out.push("separator");
    } else if (el.type === MenuPerson) out.push({ caption: String(p.name) });
    else out.push(...entriesOf(p.children as ReactNode));
  });
  return out;
}

/* ── the pointer menu (a right click, a key's ···): the house drawing off the apps, the system's own inside them ── */

/** A menu's line: an action (`checked` for one choice of several, ticked in the system's menu), a quiet caption that isn't one (an account's address at its head), or a rule.
 *  A tick line (`ticked`, `onTick`) is the pick-several mode (round Save, 12-05: a song onto several playlists at once,
 *  the founder's ask): the menu stays open while the person ticks, each tick or un-tick acts at once, and the house draws
 *  the tick itself on every platform, so a menu with one is never handed to the system's menu, which closes on a pick.
    Or lines still being asked about (a song's Copy Link while the cloud says whether it can be sent):
    `until` shows at once, and the answer's lines take their place when `later` settles, menu open.
    Or a line that opens a submenu of its own lines beside it ("Add to playlist" and every playlist, the
    founder 2026-11-21: one line instead of the whole list in the menu). */
export type MenuEntry =
  | { label: string; onSelect: () => void; disabled?: boolean; checked?: boolean }
  | { label: string; ticked: boolean; onTick: (on: boolean) => unknown; disabled?: boolean }
  | { label: string; submenu: MenuEntry[]; disabled?: boolean }
  | { caption: string }
  | { later: Promise<MenuEntry[]>; until: MenuEntry[] }
  | "separator";
type Line = Exclude<MenuEntry, { later: Promise<MenuEntry[]> }>;
type SubLine = Extract<MenuEntry, { submenu: MenuEntry[] }>;
const isLater = (it: MenuEntry): it is Extract<MenuEntry, { later: Promise<MenuEntry[]> }> => typeof it === "object" && "later" in it;
const isSub = (it: Line): it is SubLine => typeof it === "object" && "submenu" in it;
type TickLine = Extract<MenuEntry, { ticked: boolean }>;
const isTick = (it: Line): it is TickLine => typeof it === "object" && "ticked" in it;
/** a menu with a tick line anywhere in it picks several, so the house draws it (the system's menu closes on a pick) */
const picksSeveral = (list: MenuEntry[]): boolean =>
  list.some((it) => typeof it === "object" && ("ticked" in it || ("submenu" in it && picksSeveral(it.submenu)) || ("until" in it && picksSeveral(it.until))));
const settledLines = (list: MenuEntry[]): Line[] => list.flatMap((it) => (isLater(it) ? settledLines(it.until) : [it]));
/** the lines one level of a menu moves through with the arrows (not its submenu's) */
const linesOf = (el: HTMLElement | null, level: string) => Array.from(el?.querySelectorAll<HTMLElement>(`[data-level="${level}"]:not([disabled])`) ?? []);

/**
 * The menu at the pointer: a right click, or a key's ··· (the 11-21 submenus among its lines). Inside the Mac and
 * Windows apps, where the app gives the kit its own menus (KitProvider's `menu`), it is the system's real menu (D16;
 * the founder: "Right clicking on a mac and getting something other than a mac right click menu SUCKS."); anywhere
 * else the house draws it, kept inside the window.
 */
export function useMenu() {
  const native = useKitMenu();
  const [at, setAt] = useState<{ x: number; y: number; items: MenuEntry[]; n: number } | null>(null);
  const open = useCallback((e: MouseEvent, items: MenuEntry[]) => {
    e.preventDefault();
    if (native && !picksSeveral(items)) {
      native(items, placeOf(e));
      return;
    }
    // a fresh menu each time, so an answer meant for the last one never lands in this one
    setAt((was) => ({ x: e.clientX, y: e.clientY, items, n: (was?.n ?? 0) + 1 }));
  }, [native]);
  const close = useCallback(() => setAt(null), []);
  const menu = at ? <ContextMenu key={at.n} x={at.x} y={at.y} items={at.items} onClose={close} /> : null;
  return { open, menu };
}

function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  // the answers that have come in, by the place of the line that asked
  const [settled, setSettled] = useState<ReadonlyMap<number, MenuEntry[]>>(() => new Map());
  useEffect(() => {
    let open = true;
    items.forEach((it, i) => {
      if (isLater(it)) it.later.then((got) => open && setSettled((m) => new Map(m).set(i, got)), () => {});
    });
    return () => {
      open = false;
    };
  }, [items]);
  const lines = settledLines(items.flatMap((it, i) => (isLater(it) ? (settled.get(i) ?? it.until) : [it])));
  // the line whose submenu is open. Pointing at another line closes it after a moment, so the pointer can
  // cross a line or two on its way into the submenu without losing it; pointing into it keeps it.
  const [sub, setSub] = useState<number | null>(null);
  // opened from the keys (the right arrow, Enter): its first line takes them as it's drawn
  const [subKeys, setSubKeys] = useState(false);
  const leaving = useRef<number | undefined>(undefined);
  const point = (i: number | null) => {
    window.clearTimeout(leaving.current);
    setSubKeys(false);
    if (i !== null) setSub(i);
    else leaving.current = window.setTimeout(() => setSub(null), 260);
  };
  useEffect(() => () => window.clearTimeout(leaving.current), []);
  // kept inside the window: flip left or up when it would run off the edge (again if an answer grows it)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      left: x + r.width > window.innerWidth - 8 ? Math.max(8, x - r.width) : x,
      top: y + r.height > window.innerHeight - 8 ? Math.max(8, y - r.height) : y,
    });
  }, [x, y, lines.length]);
  useLayoutEffect(() => {
    linesOf(ref.current, "top")[0]?.focus();
  }, [x, y]);
  useEffect(() => {
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    // a long submenu scrolls on its own; any other scroll closes the menu
    const scrolled = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("blur", onClose);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("blur", onClose);
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = linesOf(ref.current, "top");
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setSub(null);
      list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
    }
  };
  return (
    <div ref={ref} role="menu" className={m.cmenu} data-escape="" data-ticks={lines.some((it) => it !== "separator" && isTick(it)) || undefined} style={{ left: pos.left, top: pos.top }} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      <MenuLines
        lines={lines}
        level="top"
        onClose={onClose}
        openSub={sub}
        point={point}
        renderSub={(it, i) => (
          <Submenu
            items={it.submenu}
            takeKeys={subKeys}
            onClose={onClose}
            onStay={() => point(i)}
            onBack={() => {
              setSub(null);
              linesOf(ref.current, "top").find((el) => el.dataset.line === String(i))?.focus();
            }}
          />
        )}
        openWithKey={(i) => {
          window.clearTimeout(leaving.current);
          setSubKeys(true);
          setSub(i);
        }}
      />
    </div>
  );
}

/** One level of a menu's lines. A line with a submenu holds it beside itself while it's open. */
function MenuLines({
  lines,
  level,
  onClose,
  openSub = null,
  point,
  renderSub,
  openWithKey,
}: {
  lines: Line[];
  level: "top" | "sub";
  onClose: () => void;
  openSub?: number | null;
  point?: (i: number | null) => void;
  renderSub?: (it: SubLine, i: number) => ReactNode;
  openWithKey?: (i: number) => void;
}) {
  // a tick shows the moment it's pressed, and goes back if what it does fails
  const [ticks, setTicks] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  const tick = (it: TickLine, i: number) => {
    const on = !(ticks.get(i) ?? it.ticked);
    setTicks((m) => new Map(m).set(i, on));
    Promise.resolve()
      .then(() => it.onTick(on))
      .catch(() => setTicks((m) => new Map(m).set(i, !on)));
  };
  return (
    <>
      {lines.map((it, i) =>
        it === "separator" ? (
          <hr key={`sep-${i}`} className={m.cmenuSep} />
        ) : "caption" in it ? (
          <p key={`cap-${i}`} className={m.cmenuCaption}>
            {it.caption}
          </p>
        ) : isTick(it) ? (
          <button
            key={`tick-${i}-${it.label}`}
            type="button"
            role="menuitemcheckbox"
            aria-checked={ticks.get(i) ?? it.ticked}
            data-level={level}
            className={`${m.cmenuItem} ${m.cmenuTick}`}
            disabled={it.disabled}
            onMouseEnter={() => point?.(null)}
            onClick={() => tick(it, i)}
          >
            <span className={m.cmenuMark} aria-hidden="true">
              {(ticks.get(i) ?? it.ticked) ? <Glyph name="check" size={ICON.small} /> : null}
            </span>
            <span>{it.label}</span>
          </button>
        ) : isSub(it) ? (
          <div key={`sub-${i}-${it.label}`} className={m.cmenuHas} onMouseEnter={() => !it.disabled && point?.(i)} onMouseLeave={() => point?.(null)}>
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openSub === i}
              data-level={level}
              data-line={i}
              data-open={openSub === i || undefined}
              className={`${m.cmenuItem} ${m.cmenuOpener}`}
              disabled={it.disabled}
              onClick={() => openWithKey?.(i)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  openWithKey?.(i);
                }
              }}
            >
              <span>{it.label}</span>
              <Glyph name="chevronRight" size={14} />
            </button>
            {openSub === i && renderSub?.(it, i)}
          </div>
        ) : (
          <button
            // two playlists can share a name
            key={`${i}-${it.label}`}
            type="button"
            role="menuitem"
            data-level={level}
            className={m.cmenuItem}
            disabled={it.disabled}
            onMouseEnter={() => point?.(null)}
            onClick={() => {
              onClose();
              it.onSelect();
            }}
          >
            {it.label}
          </button>
        ),
      )}
    </>
  );
}

/**
 * A submenu, beside the line that opened it: to its right, or to its left when the window's edge is near,
 * and lifted when it would run off the bottom; a long one scrolls. The arrows move in it; the left arrow
 * (or Escape) goes back to the line it came from.
 */
function Submenu({ items, takeKeys, onClose, onStay, onBack }: { items: MenuEntry[]; takeKeys: boolean; onClose: () => void; onStay: () => void; onBack: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (takeKeys) linesOf(ref.current, "sub")[0]?.focus();
  }, [takeKeys]);
  const [place, setPlace] = useState<{ flip: boolean; lift: number }>({ flip: false, lift: 0 });
  const lines = settledLines(items);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const flip = r.right > window.innerWidth - 8;
    const lift = Math.max(0, r.bottom - (window.innerHeight - 8));
    setPlace({ flip, lift: Math.min(lift, Math.max(0, r.top - 8)) });
  }, [lines.length]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = linesOf(ref.current, "sub");
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
    } else if (e.key === "ArrowLeft" || e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onBack();
    }
  };
  return (
    <div
      ref={ref}
      role="menu"
      className={`${m.cmenu} ${m.cmenuSub}`}
      data-escape=""
      data-flip={place.flip || undefined}
      style={{ marginTop: -place.lift }}
      onMouseEnter={onStay}
      onKeyDown={onKey}
    >
      <MenuLines lines={lines} level="sub" onClose={onClose} />
    </div>
  );
}

/* ── the song table ── */

