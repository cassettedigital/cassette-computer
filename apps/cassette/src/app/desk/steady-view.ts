"use client";

/* What a click on the Devices map shows sits under it, and the page holds still around it (the founder, 2026-12-18:
   "It's one thing to be pulled down so you can see what you clicked on (we should keep this as gentle as possible), but
   it's another to keep changing the goal posts on click so not only are your click targets moving, but so is your
   overall horizon. We just need to generally stabilize the rows below + the view of the user").

   - One place to bring into sight, whatever was clicked: every detail (this computer, a device, a pile's list) starts
     at the same place under the map with a head of the same height, so the glide only ever goes to one horizon, and a
     second click goes nowhere.
   - The page never gets shorter under the view when a shorter detail takes a longer one's place (a pile's list of 20,
     then a device): the space under the map is held as long as the part of it on screen, and lets go as the view goes
     back up past it. */

import { useEffect } from "react";

/** How much of what's under the map is brought into sight: its head and its first row */
export const SHOW = 150;
/** Kept between what's brought into sight and the view's edge */
export const MARGIN = 12;

/** How far the view glides to bring the detail under the map into sight, from where its top is (`top`) and the view's
    edges: down until its head and first row show, up to its head when the view is past it, 0 when they're in sight.
    It depends on nothing else, so whatever was clicked, the view lands in the same place. */
export function glideBy(top: number, view: { top: number; bottom: number }) {
  if (top < view.top + MARGIN) return top - (view.top + MARGIN);
  return Math.max(0, Math.round(top + SHOW - (view.bottom - MARGIN)));
}

/** The height to hold under the map before what's there changes: the part of it on screen and above (from its top to
    the view's bottom), or none when it's all below the view */
export function holdFor(top: number, view: { bottom: number }) {
  const need = Math.round(view.bottom - top);
  return need > 0 ? need : 0;
}

/** The view the page scrolls in: the nearest box that scrolls, else the window */
function viewOf(el: HTMLElement) {
  let box: HTMLElement | null = el.parentElement;
  while (box && !(/(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement;
  const r = box ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  return { scroller: box, top: r.top, bottom: r.bottom };
}

/** Glides the view to bring the detail under the map into sight, as little as it takes (`glideBy`) */
export function bringIntoSight(el: HTMLElement | null) {
  if (!el) return;
  const view = viewOf(el);
  const by = glideBy(el.getBoundingClientRect().top, view);
  if (!by) return;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  (view.scroller ?? window).scrollBy({ top: by, behavior });
}

/** Holds the space under the map (`below`) as long as the part of it on screen; call what it returns just before what's
    there changes. The hold eases as the view goes back up past it. */
export function useSteadyBelow(below: { current: HTMLElement | null }) {
  useEffect(() => {
    const ease = () => {
      const el = below.current;
      if (!el?.style.minHeight) return;
      const need = holdFor(el.getBoundingClientRect().top, viewOf(el));
      if (need < parseFloat(el.style.minHeight)) el.style.minHeight = need ? `${need}px` : "";
    };
    // a scroll anywhere: the window's or the pane's (it doesn't bubble, so it's heard on its way down)
    document.addEventListener("scroll", ease, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", ease, { capture: true });
  }, [below]);
  return () => {
    const el = below.current;
    if (!el) return;
    const need = holdFor(el.getBoundingClientRect().top, viewOf(el));
    el.style.minHeight = need ? `${need}px` : "";
  };
}
