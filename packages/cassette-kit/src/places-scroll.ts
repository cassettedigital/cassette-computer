/** A rail's places on a phone, a strip scrolled sideways (BUG-1135). Kept apart from Pages.tsx so it reads with no stylesheet. */

/** Scrolls the strip a rail's places sit in sideways, only as far as it takes to show the current place whole, with a
 *  little of what's beside it. A rail that doesn't scroll sideways is left alone. */
export function showCurrentPlace(places: HTMLElement | null): void {
  const here = places?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!here) return;
  let strip: HTMLElement | null = places;
  while (strip && !(strip.scrollWidth > strip.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(strip).overflowX))) strip = strip.parentElement;
  if (!strip) return;
  const sb = strip.getBoundingClientRect();
  const hb = here.getBoundingClientRect();
  const room = 24;
  if (hb.left < sb.left) strip.scrollLeft -= sb.left - hb.left + room;
  else if (hb.right > sb.right) strip.scrollLeft += hb.right - sb.right + room;
}
