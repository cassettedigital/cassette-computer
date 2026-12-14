/**
 * The name in the window's toolbar, shown once a page's big title has scrolled away (DeskShell's Toolbar): the page's
 * own <title> without " · Cassette" ("Albums", "OK Computer by Radiohead", "Portishead").
 *
 * Board card #1104 (BUG-1100): the toolbar called every album and artist page "Home". It read the title once on a
 * route change plus once 120 ms later, and watched only the <title> element that was there first. A page that looks
 * its name up (a record, an artist, a playlist) streams its <title> in after the page (Next's streamed metadata): as a
 * new element in the head on a click, inside a hidden block in the body on a fresh load. Neither reached the toolbar,
 * and with no name it fell back to "Home".
 */

import { DESK } from "./types";

/** A page's own name in its title ("Albums · Cassette" is "Albums"), or "" while it has none: the root layout's "Cassette". */
export function ownName(documentTitle: string): string {
  const own = documentTitle.replace(/\s*·\s*Cassette$/, "").trim();
  return own === "Cassette" ? "" : own;
}

const isHome = (pathname: string) => pathname === DESK || pathname === `${DESK}/`;

/** The toolbar's name for a page: its own title, or nothing until that arrives. Only Home is ever called Home. */
export function toolbarName(documentTitle: string, pathname: string): string {
  const own = ownName(documentTitle);
  if (own) return own;
  // Home has no title of its own (the root layout's "Cassette")
  return isHome(pathname) ? "Home" : "";
}

/**
 * How long a page's body is watched for its title at most. On Home 5 s: its title stays "Cassette", so no name is
 * coming. Elsewhere longer than the window ever waits on the cloud for a page (6 s, Discover 25 s: desk/source.ts,
 * lib/offline-copies.ts), since a fresh load's title streams in with the page; the watch ends sooner, when the name
 * arrives.
 */
export const HOME_BODY_WATCH_MS = 5_000;
export const BODY_WATCH_MS = 30_000;
export const bodyWatchFor = (pathname: string) => (isHome(pathname) ? HOME_BODY_WATCH_MS : BODY_WATCH_MS);

/**
 * Calls `on` with the document's title now and every time it changes, wherever the page's <title> lands. Returns the
 * stop.
 *
 * Two watches, so the window isn't watched whole for as long as a page is open (the playing time, a list scrolling,
 * Home's shelves would each wake it): the head for good, where every title lands after a click (React moves a page's
 * <title> into the head) and where a later rename lands; the body only until the page's own name has arrived, or for
 * `bodyFor` at most. A fresh load is the one time a title lands in the body: Next streams it into a hidden block
 * there, after the page.
 *
 * "Arrived" means a name other than `stale`, the title the last page's watch saw last: right after a click the
 * document's title can still be the last page's. A title already in place that isn't the last page's is this page's
 * own (a page whose title comes with it, like Albums), and so is any title on a fresh load, where there was no last
 * page (`stale` null): the body watch then ends at once rather than at its cap.
 */
export function watchTitle(doc: Document, on: (title: string) => void, bodyFor = BODY_WATCH_MS, stale: string | null = null): () => void {
  const win = doc.defaultView;
  const Observer = win?.MutationObserver;
  let last: string | null = null;
  let body: MutationObserver | null = null;
  let cap: number | undefined;
  const stopBody = () => {
    body?.disconnect();
    body = null;
    if (cap !== undefined) win?.clearTimeout(cap);
    cap = undefined;
  };
  const read = () => {
    const t = doc.title;
    if (t !== last) {
      last = t;
      on(t);
    }
    if (t !== stale && ownName(t)) stopBody();
  };
  if (!win || !Observer) {
    read();
    return () => {};
  }
  const all = { childList: true, subtree: true, characterData: true };
  const head = new Observer(read);
  head.observe(doc.head, all);
  body = new Observer(read);
  body.observe(doc.body, all);
  cap = win.setTimeout(stopBody, bodyFor);
  read();
  return () => {
    head.disconnect();
    stopBody();
  };
}
