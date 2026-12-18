/**
 * The pitch pages' old cookie, pitch_access. Through 2c151c1a6 it held the password itself, at /pitch, for 30 days, and
 * opened every label (BUG-1465, card #1659). Nothing reads it now, but a browser that has it would keep sending the
 * password to every pitch page until it ran out. So the middleware clears it on any /pitch request that carries it
 * (its matcher brings only those: `has` this cookie), and the unlock route clears it on a match. Read nowhere else.
 * Edge-safe (the middleware runs where pitch-lock.ts's node crypto doesn't). src/lib/pitch-old-cookie.test.ts.
 */
import { NextResponse, type NextRequest } from "next/server";

export const PITCH_OLD_COOKIE = "pitch_access";

/** The Set-Cookie that clears it: at its own path (/pitch), at once. */
export const PITCH_OLD_COOKIE_GONE = { name: PITCH_OLD_COOKIE, value: "", path: "/pitch", maxAge: 0 } as const;

/** The middleware's answer to a /pitch request: on through to the page, the old cookie cleared when it came along.
 *  Written as a header, not through res.cookies: that API also hands the cookie to the page's render
 *  (x-middleware-set-cookie), and a page that redirects (a locked bundle, to the card) sends it again without its
 *  Max-Age, which left an empty pitch_access for the rest of the session (seen on the speed build, 12-16). */
export function dropOldPitchCookie(req: NextRequest): NextResponse {
  const res = NextResponse.next();
  if (req.cookies.has(PITCH_OLD_COOKIE)) {
    res.headers.append("Set-Cookie", `${PITCH_OLD_COOKIE}=; Path=${PITCH_OLD_COOKIE_GONE.path}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`);
  }
  return res;
}
