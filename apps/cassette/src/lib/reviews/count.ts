/**
 * The browser's half of the review count (lib/reviews/click.ts says what a click holds and why): the beacon a review's
 * link out (src/app/_taste/ReviewLink.tsx) sends.
 *
 * It imports nothing, on purpose: borrowing the Buy count's helpers (lib/buy/click.ts) pulled them out of the Buy
 * button's own bundle into a shared one, 130 bytes heavier on every page that draws a Buy (pnpm speed all,
 * 2026-12-18). So a click says only what the page knows (the outlet, the link, the page), and the server adds the
 * rest: the link's host, the record from the page, the app from the request, signed in, the country.
 */

export const REVIEW_CLICK_PATH = "/api/review/click";

/** Count one click on a review's link out: a beacon the browser sends even as the page goes. Never waits, never
 *  throws, never navigates. */
export function countReviewClick(outlet: string, href: string): void {
  try {
    const body = JSON.stringify({ outlet, href, page: window.location.pathname });
    if (navigator.sendBeacon?.(REVIEW_CLICK_PATH, body)) return;
    void fetch(REVIEW_CLICK_PATH, { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    // a count is never worth an error in front of a person
  }
}
