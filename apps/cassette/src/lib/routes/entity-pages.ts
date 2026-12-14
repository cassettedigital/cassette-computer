/**
 * Which copy of an artist or album page a request gets (board card 1456).
 *
 * Both pages are built once an hour and served from the CDN to everyone, like the homepage, so nothing in the
 * shared copy may depend on who is asking. The few requests that need something else are sent to their own copy
 * by the address and the user agent, before the CDN looks: next.config.ts turns these into rewrites, which Vercel
 * runs at its edge without starting a function, and the address in the browser stays /artist/x or /album/x.
 *
 *   /artist/x, /album/x        the website's copy, built hourly                        (page.tsx)
 *   …/app                      the iPhone app's copy, CassetteApp/2 and up, hourly      (app/page.tsx)
 *   …/fresh                    drawn for its one request, never kept:                   (fresh/page.tsx)
 *                                - an artist's own unpublished draft (?preview=1)
 *                                - a shared song or a search pick (?song=, albums only), whose link preview
 *                                  names the song and whose page opens on it
 *                                - the oldest iPhone apps, CassetteApp/0 and 1, which carry no previews
 *
 * The user-agent tests mirror lib/app-surface.ts (surfaceOf, previewsOff); entity-pages.test.ts holds them to it.
 * No imports: next.config.ts loads this file as it starts.
 */

/** The iPhone app's copy, a folder beside each page. */
export const APP_COPY = "app";
/** The copy drawn for one request, a folder beside each page. */
export const FRESH_COPY = "fresh";

/** lib/app-surface.ts APP_UA_TOKEN. */
const UA_TOKEN = "CassetteApp";

/** An app too old to hand the sound over (CassetteApp/0 or /1): previewsOff. Next matches a value against the whole
 *  user agent; each of these also says the same thing matched anywhere inside it, should an edge not anchor it. */
export const OLD_APP_UA = `.*${UA_TOKEN}/[01]([^0-9].*|$)`;
/** Any later app (CassetteApp/2 and up): surfaceOf "app", previews on. */
export const APP_UA = `.*${UA_TOKEN}/([2-9]|[1-9][0-9]).*`;

export type Condition = { type: "header" | "query"; key: string; value?: string };
export type Rewrite = { source: string; destination: string; has?: Condition[]; missing?: Condition[] };

const DRAFT: Condition = { type: "query", key: "preview", value: "1" };
const SONG: Condition = { type: "query", key: "song" };

/** The rewrites, in order; each is written so that no two send one request to different copies. */
export function entityPageRewrites(): Rewrite[] {
  const out: Rewrite[] = [];
  for (const kind of ["artist", "album"] as const) {
    const source = `/${kind}/:slug`;
    const fresh = `/${kind}/:slug/${FRESH_COPY}`;
    // what only the copy drawn per request can show
    const own = kind === "album" ? [DRAFT, SONG] : [DRAFT];
    for (const cond of own) out.push({ source, has: [cond], destination: fresh });
    out.push({ source, has: [{ type: "header", key: "user-agent", value: OLD_APP_UA }], destination: fresh });
    out.push({
      source,
      has: [{ type: "header", key: "user-agent", value: APP_UA }],
      missing: own,
      destination: `/${kind}/:slug/${APP_COPY}`,
    });
  }
  return out;
}

/**
 * An artist or album address with a character no address has (/album/a_b, an encoded space, an accent). Each copy
 * is kept for the hour once built, so such an address would be built and stored too, as a not-found the size of
 * the page's frame. src/middleware.ts answers it first, before any page is built: the site's prebuilt not-found,
 * or the page's own address (query kept) when decoding and lower-casing make it one. A capital letter alone is not
 * this: Vercel matches addresses without regard to case, so the matcher can't single it out there, and the page's
 * own layout answers it with a 308 instead ((taste)/artist/[slug]/layout.tsx, album likewise). Null for a page's
 * own address (and for anything else). `isSlug` is app/_taste/links.ts's, passed in so this file stays import-free.
 */
export function entityAddressFix(pathname: string, isSlug: (s: string) => boolean): { to: string } | "missing" | null {
  const m = pathname.match(/^\/(artist|album)\/([^/]+)\/?$/);
  if (!m || isSlug(m[2])) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(m[2]);
  } catch {
    return "missing";
  }
  const own = slug.toLowerCase();
  return isSlug(own) ? { to: `/${m[1]}/${own}` } : "missing";
}

/** The middleware matcher's test (src/middleware.ts), for reading and the tests: a segment with a character
 *  outside letters, digits and the hyphen. Both cases are named so it means the same where case counts (next
 *  start) and where it doesn't (Vercel): written as a-z alone, Vercel read it as a-z and A-Z and let every
 *  capital-letter address past, which a local production server never showed. */
export const NOT_OWN_SEGMENT = "[^/]*[^a-zA-Z0-9/-][^/]*";

/**
 * The copy a request reaches, worked out the way the rewrites match (Next: a value is a whole-string regular
 * expression; a condition with no value asks only that the key be there). `anchored: false` matches a value
 * anywhere inside, as an edge might. For the tests, and for reading.
 */
export function copyFor(
  kind: "artist" | "album",
  query: Record<string, string>,
  userAgent: string | null,
  { anchored = true }: { anchored?: boolean } = {},
): "shared" | "app" | "fresh" {
  const matches = (c: Condition): boolean => {
    const v = c.type === "query" ? query[c.key] : c.key === "user-agent" ? userAgent : undefined;
    if (v == null) return false;
    return c.value == null || new RegExp(anchored ? `^(?:${c.value})$` : c.value).test(v);
  };
  for (const r of entityPageRewrites()) {
    if (!r.source.startsWith(`/${kind}/`)) continue;
    if ((r.has ?? []).every(matches) && !(r.missing ?? []).some(matches)) {
      return r.destination.endsWith(`/${FRESH_COPY}`) ? "fresh" : "app";
    }
  }
  return "shared";
}
