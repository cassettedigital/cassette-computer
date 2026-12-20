/** The review count's browser half: lib/reviews/click.ts says what it sends and why this file stays this small. */

export const REVIEW_CLICK_PATH = "/api/review/click";

export function countReviewClick(outlet: string, href: string): void {
  try {
    const first = (performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined)?.name || location.href;
    const from = /[?&]from=android(?:[&#]|$)/.test(first) ? "android" : undefined;
    const body = JSON.stringify({ outlet, href, page: window.location.pathname, from });
    if (navigator.sendBeacon?.(REVIEW_CLICK_PATH, body)) return;
    void fetch(REVIEW_CLICK_PATH, { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {}
}
