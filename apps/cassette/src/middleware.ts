/**
 * Cassette middleware.
 *
 * Uses NextAuth + @discovery/auth's middleware factory for route protection.
 *
 * TWO shapes ship from this one file, chosen once at server start:
 *
 *  - WEB / CLOUD mode (no CASSETTE_PLAYER_TOKEN): the historical behavior,
 *    `auth(createAuthMiddleware({ rules }))`. UNCHANGED and byte-identical — the
 *    same middleware.ts is what Vercel deploys, so the cloud must keep exactly
 *    today's rules AND matcher.
 *
 *  - DESKTOP TOKEN mode (CASSETTE_PLAYER_TOKEN set — run-token-mode.sh / the
 *    shipped desktop standalone): the local server holds a per-device bearer and
 *    NO DATABASE_URL, so `auth()` is the DB-less stub (always null) and wrapping
 *    it is pointless. The token IS the identity, so this path simply skips the
 *    session gate: the gated surfaces render locally and their cloud DATA arrives
 *    over the bearer via the /api/cloud-proxy proxy (wired in next.config.ts as
 *    an isDesktop-only rewrite → app/api/cloud-proxy/[...path]/route.ts). The matcher is
 *    deliberately left UNCHANGED — broadening it here would regress the cloud
 *    (e.g. /api/follows would newly match the /api/follow rule) and a computed
 *    matcher is not honored by Next (it degrades to match-all). The /api proxy
 *    therefore lives in next.config, not in a broadened matcher here.
 *
 * Both shapes hand a let-through /dashboard request's address to the dashboard layout
 * (withLibraryPath, lib/desk/library-path-header). What they allow and block is unchanged.
 *
 * On the website, an artist or album address with a character no address has is answered here, before any page
 * is built (board card 1456): to the not-found page, or to the page's own address (the query kept) when decoding
 * makes it one. The pages are built once an hour and kept, so otherwise each such address would be built and
 * stored as well. The matcher brings only those addresses here; a page's own address never runs this. A capital
 * letter alone doesn't come here: Vercel matches without regard to case, so the page's layout answers it (a 308).
 *
 * On the website, a label pitch page asked for with the old pitch_access cookie (it held the password itself until
 * 2026-12-16, card #1659) goes on to its page with that cookie cleared (lib/pitch-old-cookie.ts). The matcher brings
 * only requests that carry it, so every other pitch visit never runs this.
 *
 * Rules (lib/web-middleware.ts, where the website's shape is made, so the paired app's copy carries none of
 * the website's sign-in):
 * - /dashboard/* → requires authentication (isCreator checked in page component)
 * - /account/* → requires authentication (the website's account window; its layout meets an unconfirmed email)
 * - /studio/* → requires authentication (here, so sign-in comes back to the page asked for, not Studio's front)
 * - /api/creator/* → requires authentication
 * - /api/upload/* → requires authentication
 * - /api/webhooks/* → allowed through (Stripe signature verified in handler)
 * - /admin/* → requires admin role
 * - /api/admin/* → requires admin role
 * - /claim/* → public (claiming is an email we receive; account made at grant)
 * - /download → public (get-the-apps index); /download/[saleId] → requires auth (purchase verification)
 * - /purchase/* → requires authentication
 * - /mixtape/* → retired (dev-only in lib/routes/visibility.ts, 2026-11-08); the feed checks sign-in itself on a
 *   dev server, and /mixtape forwards to /desk since the AI maker behind it was retired (2026-12-13; its route
 *   api/playlist/generate answers 410)
 * - /api/playlist/* → requires authentication
 * - /api/library/* → requires authentication
 * - /api/taste-profile/* → requires authentication
 * - /api/follow/* → requires authentication
 * - /api/feed/* → requires authentication
 */

import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { withLibraryPath } from "@/lib/desk/library-path-header";
import { localRequestRefusal } from "@/lib/desktop-local-guard";
import { webMiddleware } from "@/lib/web-middleware";
import { entityAddressFix } from "@/lib/routes/entity-pages";
import { isSlug } from "@/app/_taste/links";
import { dropOldPitchCookie } from "@/lib/pitch-old-cookie";

// Presence of a per-device bearer (set at RUNTIME by run-token-mode.sh / the
// shipped shell — read here at module load, i.e. server start) flips this
// server into a token-authenticated desktop client with no local database.
const IS_TOKEN_MODE = !!process.env.CASSETTE_PLAYER_TOKEN?.trim();

const ENTITY_PAGE = /^\/(artist|album)\//;
const PITCH_PAGE = /^\/pitch(?:\/|$)/;

/** An artist or album address that isn't a page's own, answered before any page is built (lib/routes/entity-pages.ts). */
function entityAddress(req: NextRequest): NextResponse {
  const fix = entityAddressFix(req.nextUrl.pathname, isSlug);
  if (!fix) return NextResponse.next();
  const url = req.nextUrl.clone();
  if (fix === "missing") {
    // the site's own not-found, built once with the site, never per address
    url.pathname = "/_not-found";
    return NextResponse.rewrite(url);
  }
  url.pathname = fix.to;
  return NextResponse.redirect(url, 308);
}

const web: ((req: NextRequest, ev: NextFetchEvent) => unknown) | null = IS_TOKEN_MODE ? null : webMiddleware();

export default IS_TOKEN_MODE
  ? // Token IS the identity: skip the (stubbed) session gate on every matched
    // surface. Cloud data for these routes arrives via the /api/cloud-proxy
    // (next.config.ts rewrite). Never calls auth() — it is the DB-less stub here.
    // A rebinding site's Host is refused here (BUG-774). Host only: the splash
    // hands off to the first page from tauri://, a cross-site navigation. The
    // origin checks live in the two proxies, where every write lands.
    withLibraryPath(function tokenModeMiddleware(req: NextRequest) {
      if (localRequestRefusal(req.headers, { checkOrigin: false })) {
        return new NextResponse("forbidden", { status: 403 });
      }
      return NextResponse.next();
    })
  : function middleware(req: NextRequest, ev: NextFetchEvent) {
      if (PITCH_PAGE.test(req.nextUrl.pathname)) return dropOldPitchCookie(req);
      return ENTITY_PAGE.test(req.nextUrl.pathname) ? entityAddress(req) : web!(req, ev);
    };

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/settings/:path*",
    "/account/:path*",
    "/studio/:path*",
    "/api/creator/:path*",
    "/api/upload/:path*",
    "/api/playlist/:path*",
    "/api/library/:path*",
    "/api/taste-profile/:path*",
    "/api/follow/:path*",
    "/api/feed/:path*",
    "/api/webhooks/:path*",
    "/admin/:path*",
    "/api/admin/:path*",
    "/download/:path+",
    "/purchase/:path*",
    "/api/user/:path*",
    // an artist or album address that isn't a page's own (lib/routes/entity-pages.ts NOT_OWN_SEGMENT)
    "/artist/:slug([^/]*[^a-zA-Z0-9/-][^/]*)",
    "/album/:slug([^/]*[^a-zA-Z0-9/-][^/]*)",
    // a pitch page asked for with the old pitch_access cookie, only (lib/pitch-old-cookie.ts)
    { source: "/pitch/:path*", has: [{ type: "cookie", key: "pitch_access" }] },
  ],
};
