"use client";

/**
 * The page holds still while it steps aside (the founder, 2026-12-14: "Do you think it's possible the song they had
 * highlighted could stay at the exact same vertical positioning the entire time?"). When the player opens or closes
 * (its rail down the right of a wide window or its bar along the top of a narrower one, PlayerDock; a station's rail,
 * RadioRail), the page re-lays itself: beside the rail it narrows or widens, the record's cover shrinks or grows and
 * everything under it rides up or down; under the bar it moves down or up by the bar's height. While it does, this
 * scrolls the window every frame, before the frame is painted, by exactly how far the thing pressed has moved, so it
 * stays at its height the whole time and the page re-lays itself around it. Sideways it moves with the page (the
 * founder chose the page stepping aside, 2026-11-24).
 *
 * What it holds: the thing pressed, noted at the press (a click in the capture phase, which a key's press sends too),
 * or, if that leaves the page (a song in the album's previews, which move into the rail), the nearest box round it
 * that stays. A press outside the page (the rail's Close) or no press at all (a shared song arriving) holds the song
 * playing in the page (a song list's row shows itself pressed) if it is on screen, else what is at the window's middle.
 *
 * It can only take back what has been scrolled away: a page can't scroll above its top, so on a page not scrolled the
 * first songs still rise by what the page has no room to take back (the founder's call, the study's option A). Under
 * the bar along the top, a thing the bar would cover rides down just under its edge instead.
 *
 * It holds only for the player opening or closing on a page, never for a page arriving or leaving with the player
 * already on (useOnPage), and it never fights anyone else for the page: it lets go the moment the window is scrolled
 * anywhere but where it last put it (the person's wheel, scroll bar or keys, Find, the router taking a new page to its
 * top), the moment the address changes, and when nothing it was holding is left in the page. Otherwise it stops once
 * the step is done. For that time it turns off the browser's own scroll anchoring and the site's smooth scrolling
 * (globals.css), so nothing corrects twice and no correction glides, and its own corrections aren't taken for a scroll
 * (heldScroll: the masthead neither comes in nor goes for them). Plain measuring and scrolling: the same in every
 * browser (scripts/ci/rail-hold.mjs holds it to a pixel, and to letting go).
 */

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

type Mark = { el: Element; top: number };

/** A press this recent is the one that opened or closed the player. */
const FRESH_MS = 1000;
/** How long past the step's own time the hold keeps watching: the frame it lands on, and one more. */
const SETTLE_MS = 150;
/** Room left between the bar along the top and a thing it would cover. */
const UNDER_BAR = 8;

let pressed: { at: number; marks: Mark[] } | null = null;
type Hold = {
  root: Element;
  marks: Mark[];
  until: number;
  floor: (() => number) | null;
  frame: number;
  /** Where it last put the window (scrollY): anywhere else is someone else's scroll. */
  at: number;
  /** The address it began on: a new one is a new page. */
  href: string;
  undo: () => void;
};
let hold: Hold | null = null;
/** After someone else took the page, the hold stays away until the step it was holding is over. */
let quietUntil = 0;
/** Where a hold that ran its course last put the window, and when: a scroll seen a moment later to there is its own. */
let own: { y: number; at: number } | null = null;
/** How long after a hold's last correction a scroll to that place is still its own (the frame after, at the slowest). */
const OWN_MS = 100;
/** Moved this far from where the hold put it, the window was scrolled by someone else. */
const MOVED_PX = 1;

const pageOf = (el: Element) => el.closest("main");

/** The thing and each box round it inside the page, where each sits now. Never the page itself: <main> is the shared
 *  layout's and outlives a page change, so holding it would hold the next page. */
function marksOf(el: Element): Mark[] {
  const page = pageOf(el);
  if (!page) return [];
  const out: Mark[] = [];
  for (let at: Element | null = el; at && at !== page; at = at.parentElement) out.push({ el: at, top: at.getBoundingClientRect().top });
  return out;
}

const onScreen = (r: DOMRect) => r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;

/** With nothing pressed in the page: the song playing in it, if it is on screen, else what is at the window's middle. */
function steadyMarks(): Mark[] {
  const page = document.querySelector("main");
  if (!page) return [];
  // a song list's row is the wide key that shows itself pressed (Tracklist, SongList); a pressed Save is small
  const playing = [...page.querySelectorAll('button[aria-pressed="true"]')].find((b) => {
    const r = b.getBoundingClientRect();
    return r.width >= 240 && onScreen(r);
  });
  if (playing) return marksOf(playing);
  const r = page.getBoundingClientRect();
  const middle = document.elementFromPoint(r.left + r.width / 2, window.innerHeight / 2);
  return middle && page.contains(middle) ? marksOf(middle) : [];
}

function onPress(e: Event) {
  const el = e.target instanceof Element ? e.target : null;
  if (!el) return;
  pressed = { at: performance.now(), marks: pageOf(el) ? marksOf(el) : steadyMarks() };
}

let noting = 0;
/** Note every press on the page while a player is on it (PlayerDock, RadioRail call it once each); undone by the return. */
export function notePresses(): () => void {
  if (noting++ === 0) document.addEventListener("click", onPress, true);
  return () => {
    if (--noting === 0) document.removeEventListener("click", onPress, true);
  };
}

/** The frame is still stepping aside: its own move (the page's padding) is running. */
const stepping = (root: Element) => root.getAnimations().some((a) => a.playState === "running");

/** The step's time: the longest of `el`'s transitions (the page's padding, the kit's panel motion), in ms. */
export function stepMs(el: Element): number {
  const s = getComputedStyle(el);
  const secs = (v: string) => v.split(",").map((x) => (x.trim().endsWith("ms") ? parseFloat(x) / 1000 : parseFloat(x)) || 0);
  const d = secs(s.transitionDuration);
  const w = secs(s.transitionDelay);
  return Math.max(0, ...d.map((x, i) => x + (w[i % w.length] ?? 0))) * 1000;
}

/** The hold ends: its step done (`ran`: where it last put the window stays its own a moment), or let go. */
function end(ran: boolean) {
  const h = hold;
  if (!h) return;
  cancelAnimationFrame(h.frame);
  h.undo();
  hold = null;
  own = ran ? { y: h.at, at: performance.now() } : null;
}

/** Someone else has the page now (the person, Find, the router): the hold lets go and stays away until its step is over. */
function letGo() {
  if (hold) quietUntil = hold.until;
  end(false);
}

/** The window was moved by someone else, or the page is a new one. */
function taken(h: Hold): boolean {
  if (location.href !== h.href) return true;
  const y = window.scrollY;
  if (Math.abs(y - h.at) < MOVED_PX) return false;
  // the page grew shorter under a window scrolled to its foot, so the browser moved it up: nobody took the page
  const foot = document.documentElement.scrollHeight - window.innerHeight;
  if (y < h.at && Math.abs(y - foot) < MOVED_PX) {
    h.at = y;
    return false;
  }
  return true;
}
function onScroll() {
  if (hold && taken(hold)) letGo();
}
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
function onKey(e: KeyboardEvent) {
  if (!SCROLL_KEYS.has(e.key)) return;
  // a space on a key presses it, it doesn't scroll
  if (e.key === " " && e.target instanceof Element && e.target.closest("button, a, input, textarea, select, [contenteditable]")) return;
  letGo();
}

function tick() {
  const h = hold;
  if (!h) return;
  if (taken(h)) return letGo();
  // the thing held, or the nearest box round it still in the page; none left (the page itself changed): nothing to hold
  const m = h.marks.find((x) => x.el.isConnected && pageOf(x.el) && x.el.getBoundingClientRect().height > 0);
  if (!m) return letGo();
  const top = m.el.getBoundingClientRect().top;
  // the bar's edge only bounds a thing that was in the window: a box round it that began above stays where it was
  const floor = h.floor && m.top >= 0 ? h.floor() : -Infinity;
  const by = top - Math.max(m.top, floor);
  if (Math.abs(by) >= 0.5) {
    window.scrollTo(window.scrollX, window.scrollY + by);
    h.at = window.scrollY;
  }
  // on until the step has run its course (however slowly it runs) and the frame it lands on is held
  if (performance.now() >= h.until && !stepping(h.root)) end(true);
  else h.frame = requestAnimationFrame(tick);
}

/**
 * The window is where the hold itself put it: the masthead, which slips away on a scroll down and comes back on a
 * scroll up, doesn't answer the hold's own corrections (Masthead.tsx). Anyone else's scroll, even during a hold (which
 * then lets go), is answered as ever.
 */
export function heldScroll(): boolean {
  const y = window.scrollY;
  if (hold) return Math.abs(y - hold.at) < MOVED_PX;
  return !!own && performance.now() - own.at < OWN_MS && Math.abs(y - own.y) < MOVED_PX;
}

/**
 * For the player's frame (PlayerDock, RadioRail), which arrives and leaves with each page frame: whether its layout
 * effect is running for the player opening or closing on the page (hold) rather than for the frame itself arriving or
 * going with a page (a page change, Back, Forward: never hold, so the router's own scroll stands). Call it before the
 * layout effect that steps the page aside; ask it inside that effect and its going.
 */
export function useOnPage(): () => boolean {
  const settled = useRef(false);
  const going = useRef(false);
  // declared before the stepping effect, so on the way out its going runs first
  useLayoutEffect(() => {
    going.current = false;
    return () => {
      going.current = true;
    };
  }, []);
  // a passive effect: it runs after the arriving commit's layout effects, so those see the frame still arriving
  useEffect(() => {
    settled.current = true;
    return () => {
      settled.current = false;
    };
  }, []);
  return useCallback(() => settled.current && !going.current, []);
}

/**
 * Hold the page in place for the step about to start: call it just before the page's frame changes (the rail's
 * [data-rail] set or taken off, the bar's [data-topdock]). `root` is the frame that steps aside, whose transition times
 * the step. `floor`, along the top: how high the thing held may sit (the bar's edge). `pressed`: hold only for a press
 * just made (a station's rail, which nothing but a press opens or closes). A hold already running is made longer, never
 * moved. It runs until the frame's own move has finished, and at least the step's time, unless it lets go first.
 */
export function holdInPlace(root: Element, { floor, pressed: only = false }: { floor?: () => number; pressed?: boolean } = {}): void {
  const now = performance.now();
  const until = now + stepMs(root) + SETTLE_MS;
  const under = floor ? () => floor() + UNDER_BAR : null;
  if (now < quietUntil) return;
  if (hold) {
    hold.until = Math.max(hold.until, until);
    if (under) hold.floor = under;
    return;
  }
  const fresh = pressed && now - pressed.at < FRESH_MS ? pressed.marks : null;
  pressed = null;
  const marks = fresh ?? (only ? [] : steadyMarks());
  if (!marks.length) return;
  const html = document.documentElement.style;
  const was = { anchor: html.getPropertyValue("overflow-anchor"), behavior: html.getPropertyValue("scroll-behavior") };
  html.setProperty("overflow-anchor", "none");
  html.setProperty("scroll-behavior", "auto");
  window.addEventListener("wheel", letGo, { passive: true });
  window.addEventListener("touchmove", letGo, { passive: true });
  window.addEventListener("keydown", onKey);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("popstate", letGo);
  own = null;
  hold = {
    root,
    marks,
    until,
    floor: under,
    frame: requestAnimationFrame(tick),
    at: window.scrollY,
    href: location.href,
    undo: () => {
      window.removeEventListener("wheel", letGo);
      window.removeEventListener("touchmove", letGo);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", letGo);
      if (was.anchor) html.setProperty("overflow-anchor", was.anchor);
      else html.removeProperty("overflow-anchor");
      if (was.behavior) html.setProperty("scroll-behavior", was.behavior);
      else html.removeProperty("scroll-behavior");
    },
  };
}
