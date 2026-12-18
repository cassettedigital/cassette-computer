import type { Metadata, Viewport } from "next";
import { shareCard } from "@/lib/share-card";
import type { Session } from "next-auth";
import { APP_SURFACE_SCRIPT } from "@/lib/app-surface";
import { WHO_PAINT } from "@/lib/who-face";
import { DESKTOP_LINKS_SCRIPT, DESKTOP_SHELL_SCRIPT } from "@/lib/desktop-shell";
import { COVERS_LAND } from "@/lib/covers-land";
import localFont from "next/font/local";
import { TABLE_STAND_INS } from "@/fonts/stand-ins";
import { Analytics } from "@vercel/analytics/next";
import { RealVisitor } from "@/app/components/RealVisitor";
import { Providers } from "./providers";
import { PaidLinksProvider } from "@/lib/affiliates/paid-links";
import { storeLinksEarn } from "@/lib/affiliates/physical-stores";
import { isTokenMode } from "@/lib/player-client";
import { loadDashboardShell } from "@/lib/desktop-session";
import { IMAGE_HOST } from "@discovery/cassette-kit/images";
import { siteUrl } from "@/lib/urls";
import { ServiceWorkerRegister } from "@/app/components/ServiceWorkerRegister";
// the note box loads the first time a door opens it (board #1454)
import { ReportProblemDoor } from "@/app/components/ReportProblemDoor";
// the corner Feedback key loads for someone signed in (board #1454)
import { FeedbackCornerDoor } from "@/app/components/FeedbackCornerDoor";
import { AppSurface } from "@/app/components/AppSurface";
import { InPageLinks } from "@/app/components/InPageLinks";
import "./globals.css";
// the design system's scales as custom properties (design wave 3): the one spacing list, layout, rhythm, keys by
// density, motion and layers. New names only; nothing draws from them on its own.
import "@discovery/cassette-kit/system.css";
// the one rise: a data-reveal section comes up the last few pixels on the scroll as it enters (round reveal, 12-09)
import "@discovery/cassette-kit/rise.css";
// the one play key's looks every page shares: the calm wash, the paper glass, the press, the ring, the loading arc and a
// track number's triangle (round play, 12-09; the key's own room and drawing stay in PlayKey's stylesheets)
import "@discovery/cassette-kit/play.css";
// every row of keys' bar, Buy always a menu and fill (card 1566: C-row-bar, C-buy-menu, C-record-panel-fill), read off the
// row's data attributes; loaded once here so the row's own sheet keeps its size and the shared sheets their grouping
import "@discovery/cassette-kit/bar.css";
import { ROW_FIT_SCRIPT } from "@discovery/cassette-kit";

/**
 * Fonts from files in the repo (src/fonts) through next/font/local: self-hosted, zero external requests, zero render
 * blocking. CSS variables are injected onto <html> via className. They are the very files and letter ranges Google
 * served next/font/google, fetched once by scripts/fonts-from-google.mjs: asking Google during the build failed it
 * whenever Google answered with a link next/font can't read (three Vercel builds in a row on 2026-12-11), and the speed
 * check now refuses next/font/google.
 *
 * Every face below is drawn somewhere (a census of 45 pages on 2026-12-09, then the old library's own rules for the
 * rest), so all of them stay. What changed (board #1454): a page preloads only the faces its first screen draws (the
 * site's heads and names in the display face at 700 and 800, the labels in mono at 400 and 500, the body in the serif's
 * upright), 5 files instead of 12. Next 15 names a family by its real name, so the calls for one family below are one
 * family to the browser: the faces a page asks for are matched exactly as before, and a face that isn't preloaded is
 * fetched the moment something on the page draws it.
 */
/**
 * The display face's stand-in, drawn until Barlow Condensed has arrived (a first visit, on a slow line), sized so it takes
 * the room the face will (board card 1310: next/font's own stand-in, Arial sized for lower-case text, set the site's
 * capitals about a tenth wider, then every heading jumped as the face arrived). Measured 2026-12-09 in Safari and Chrome
 * on 1,869 artist names and the site's heads, in capitals at 700 and 800: Barlow is this share of each stand-in's width.
 * The first one this computer has is drawn: Helvetica Neue Condensed Bold (every Mac and iPhone), Arial Narrow Bold
 * (Windows with Office), Arial Bold. Their height is held to Barlow's own (ascent 1, descent 0.2, no gap), so a line
 * stands where it will. Wider text or narrower, any one line is within about 2.5% of the face.
 */
const DISPLAY_STAND_INS: Array<{ family: string; src: string; at700: number; at800: number }> = [
  { family: "cassette-display-hn", src: 'local("HelveticaNeue-CondensedBold"),local("Helvetica Neue Condensed Bold")', at700: 87.5, at800: 89.2 },
  { family: "cassette-display-an", src: 'local("ArialNarrow-Bold"),local("Arial Narrow Bold")', at700: 82.8, at800: 84.4 },
  { family: "cassette-display-ar", src: 'local("Arial-BoldMT"),local("Arial Bold")', at700: 67.8, at800: 69.2 },
];
const DISPLAY_STAND_IN_FACES = DISPLAY_STAND_INS.flatMap(({ family, src, at700, at800 }) =>
  ([[100, 749, at700], [750, 1000, at800]] as const).map(
    ([lo, hi, adjust]) =>
      `@font-face{font-family:${family};src:${src};font-weight:${lo} ${hi};size-adjust:${adjust}%;` +
      `ascent-override:${((100 * 100) / adjust).toFixed(2)}%;descent-override:${((20 * 100) / adjust).toFixed(2)}%;line-gap-override:0%}`,
  ),
).join("");

/**
 * The homepage's "your taste." is set in Playfair Display 900 italic (proto/home-taste/home.tsx, its `didone`), and
 * the heading takes the width of its wider line, so that face needs a stand-in that takes its room too: Georgia Bold
 * Italic (every Mac, iPhone and Windows computer) at 87.6%, measured on that line in Safari and Chrome at 1440 and 390
 * (2026-12-09), its height held to Playfair's own (ascent 1.082, descent 0.251). The face's call names it. A computer
 * without Georgia (Android) falls through to the stylesheet's next choice, as it did before.
 */
const DIDONE_STAND_IN =
  '@font-face{font-family:cassette-didone-stand-in;src:local("Georgia-BoldItalic"),local("Georgia Bold Italic");' +
  "font-style:italic;font-weight:100 1000;size-adjust:87.6%;ascent-override:123.52%;descent-override:28.65%;line-gap-override:0%}";

/*
 * Each family's letters beyond latin (a Czech or Polish name, a Vietnamese one), in the files and ranges Google splits
 * the family into. They carry the family's own name, so to the browser they and the latin calls further down are one
 * family, and a page fetches one of these files only when it draws one of their letters. Never preloaded. Declared
 * ahead of latin, in Google's order, so where two ranges share a letter (the combining accents) latin's file answers,
 * as before. Each says its family's variable with the same value, so its class goes on <html> with the rest.
 */
const displayVietnamese = localFont({
  src: [
    { path: "../fonts/barlow-condensed/300-vietnamese.woff2", weight: "300", style: "normal" },
    { path: "../fonts/barlow-condensed/400-vietnamese.woff2", weight: "400", style: "normal" },
    { path: "../fonts/barlow-condensed/600-vietnamese.woff2", weight: "600", style: "normal" },
    { path: "../fonts/barlow-condensed/700-vietnamese.woff2", weight: "700", style: "normal" },
    { path: "../fonts/barlow-condensed/800-vietnamese.woff2", weight: "800", style: "normal" },
    { path: "../fonts/barlow-condensed/900-vietnamese.woff2", weight: "900", style: "normal" },
    { path: "../fonts/barlow-condensed/800-italic-vietnamese.woff2", weight: "800", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'Barlow Condensed'" },
    { prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" },
  ],
  variable: "--font-display",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["cassette-display-hn", "cassette-display-an", "cassette-display-ar"],
});
const displayLatinExt = localFont({
  src: [
    { path: "../fonts/barlow-condensed/300-latin-ext.woff2", weight: "300", style: "normal" },
    { path: "../fonts/barlow-condensed/400-latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../fonts/barlow-condensed/600-latin-ext.woff2", weight: "600", style: "normal" },
    { path: "../fonts/barlow-condensed/700-latin-ext.woff2", weight: "700", style: "normal" },
    { path: "../fonts/barlow-condensed/800-latin-ext.woff2", weight: "800", style: "normal" },
    { path: "../fonts/barlow-condensed/900-latin-ext.woff2", weight: "900", style: "normal" },
    { path: "../fonts/barlow-condensed/800-italic-latin-ext.woff2", weight: "800", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'Barlow Condensed'" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
  variable: "--font-display",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["cassette-display-hn", "cassette-display-an", "cassette-display-ar"],
});
const monoLatinExt = localFont({
  src: [
    { path: "../fonts/dm-mono/400-latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../fonts/dm-mono/500-latin-ext.woff2", weight: "500", style: "normal" },
    { path: "../fonts/dm-mono/400-italic-latin-ext.woff2", weight: "400", style: "italic" },
    { path: "../fonts/dm-mono/500-italic-latin-ext.woff2", weight: "500", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'DM Mono'" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
  variable: "--font-mono",
  display: "swap",
  preload: false,
  // the family's stand-in, as next/font/google drew it (src/fonts/stand-ins.ts)
  adjustFontFallback: false,
  fallback: ["'DM Mono Fallback'"],
});
/* Newsreader is one variable file per style and subset, named once for each weight, as Google names it. */
const serifVietnamese = localFont({
  src: [
    { path: "../fonts/newsreader/variable-vietnamese.woff2", weight: "400", style: "normal" },
    { path: "../fonts/newsreader/variable-vietnamese.woff2", weight: "500", style: "normal" },
    { path: "../fonts/newsreader/variable-vietnamese.woff2", weight: "600", style: "normal" },
    { path: "../fonts/newsreader/variable-italic-vietnamese.woff2", weight: "400", style: "italic" },
    { path: "../fonts/newsreader/variable-italic-vietnamese.woff2", weight: "500", style: "italic" },
    { path: "../fonts/newsreader/variable-italic-vietnamese.woff2", weight: "600", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'Newsreader'" },
    { prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" },
  ],
  variable: "--font-serif",
  display: "swap",
  preload: false,
  // the family's stand-in, as next/font/google drew it (src/fonts/stand-ins.ts)
  adjustFontFallback: false,
  fallback: ["'Newsreader Fallback'"],
});
const serifLatinExt = localFont({
  src: [
    { path: "../fonts/newsreader/variable-latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../fonts/newsreader/variable-latin-ext.woff2", weight: "500", style: "normal" },
    { path: "../fonts/newsreader/variable-latin-ext.woff2", weight: "600", style: "normal" },
    { path: "../fonts/newsreader/variable-italic-latin-ext.woff2", weight: "400", style: "italic" },
    { path: "../fonts/newsreader/variable-italic-latin-ext.woff2", weight: "500", style: "italic" },
    { path: "../fonts/newsreader/variable-italic-latin-ext.woff2", weight: "600", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'Newsreader'" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
  variable: "--font-serif",
  display: "swap",
  preload: false,
  // the family's stand-in, as next/font/google drew it (src/fonts/stand-ins.ts)
  adjustFontFallback: false,
  fallback: ["'Newsreader Fallback'"],
});

/* Latin, every call as it was. */
const display = localFont({
  preload: true,
  src: [
    { path: "../fonts/barlow-condensed/700-latin.woff2", weight: "700", style: "normal" },
    { path: "../fonts/barlow-condensed/800-latin.woff2", weight: "800", style: "normal" },
  ],
  declarations: [
    { prop: "font-family", value: "'Barlow Condensed'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: false,
  // DISPLAY_STAND_INS' families, written out: next/font reads its options as literals
  fallback: ["cassette-display-hn", "cassette-display-an", "cassette-display-ar"],
});

/* the display face's other weights: the old kit's 300 and 900 (the library, labels), 400 and 600 (Radio's dial, the
   desk). The same family as `display` and the same variable; not preloaded. */
const displayMore = localFont({
  src: [
    { path: "../fonts/barlow-condensed/300-latin.woff2", weight: "300", style: "normal" },
    { path: "../fonts/barlow-condensed/400-latin.woff2", weight: "400", style: "normal" },
    { path: "../fonts/barlow-condensed/600-latin.woff2", weight: "600", style: "normal" },
    { path: "../fonts/barlow-condensed/900-latin.woff2", weight: "900", style: "normal" },
  ],
  declarations: [
    { prop: "font-family", value: "'Barlow Condensed'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-display",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  // DISPLAY_STAND_INS' families, written out: next/font reads its options as literals
  fallback: ["cassette-display-hn", "cassette-display-an", "cassette-display-ar"],
});

/* the display face's leaning cut (800 italic), a headliner where a page wants one (a station's own band, the
   founder 2026-11-19). Not preloaded: only a page that sets it fetches it. */
const displayItalic = localFont({
  src: [{ path: "../fonts/barlow-condensed/800-italic-latin.woff2", weight: "800", style: "italic" }],
  declarations: [
    { prop: "font-family", value: "'Barlow Condensed'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-display-italic",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  // DISPLAY_STAND_INS' families, written out: next/font reads its options as literals
  fallback: ["cassette-display-hn", "cassette-display-an", "cassette-display-ar"],
});

/* Every DM Mono call names the family's stand-in, 'DM Mono Fallback': Arial sized to the face as next/font/google drew it
   from next's own table (src/fonts/stand-ins.ts, drawn in the head below; board card 1463). */
const mono = localFont({
  preload: true,
  src: [
    { path: "../fonts/dm-mono/400-latin.woff2", weight: "400", style: "normal" },
    { path: "../fonts/dm-mono/500-latin.woff2", weight: "500", style: "normal" },
  ],
  declarations: [
    { prop: "font-family", value: "'DM Mono'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-mono",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["'DM Mono Fallback'"],
});

/* mono's italic (the old library's quiet lines): the same family as `mono`; not preloaded. */
const monoItalic = localFont({
  src: [
    { path: "../fonts/dm-mono/400-italic-latin.woff2", weight: "400", style: "italic" },
    { path: "../fonts/dm-mono/500-italic-latin.woff2", weight: "500", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'DM Mono'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-mono",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["'DM Mono Fallback'"],
});

/* Newsreader is one variable file per style on Google, so each call below is a single file. Every Newsreader call names
   the family's stand-in, 'Newsreader Fallback': Times New Roman sized to the face as next/font/google drew it from next's
   own table (src/fonts/stand-ins.ts, drawn in the head below; board card 1463). */
const serif = localFont({
  preload: true,
  src: [
    { path: "../fonts/newsreader/variable-latin.woff2", weight: "400", style: "normal" },
    { path: "../fonts/newsreader/variable-latin.woff2", weight: "500", style: "normal" },
    { path: "../fonts/newsreader/variable-latin.woff2", weight: "600", style: "normal" },
  ],
  declarations: [
    { prop: "font-family", value: "'Newsreader'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-serif",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["'Newsreader Fallback'"],
});

/* the serif's italic (the answer voice, ledes and quotes): the same family as `serif`; not preloaded, as the
   homepage's and the artist page's first screens don't draw it. */
const serifItalic = localFont({
  src: [
    { path: "../fonts/newsreader/variable-italic-latin.woff2", weight: "400", style: "italic" },
    { path: "../fonts/newsreader/variable-italic-latin.woff2", weight: "500", style: "italic" },
    { path: "../fonts/newsreader/variable-italic-latin.woff2", weight: "600", style: "italic" },
  ],
  declarations: [
    { prop: "font-family", value: "'Newsreader'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  variable: "--font-serif",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["'Newsreader Fallback'"],
});

/** Every font's class for <html>: its faces and its variable. */
const FONT_CLASSES = [
  displayVietnamese,
  displayLatinExt,
  monoLatinExt,
  serifVietnamese,
  serifLatinExt,
  display,
  displayMore,
  displayItalic,
  mono,
  monoItalic,
  serif,
  serifItalic,
]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  // Resolves relative OG/canonical URLs and silences the Next metadataBase warning.
  metadataBase: new URL(siteUrl()),
  // Every page passes a bare title and this adds the site's name, one way everywhere. A layout that sets
  // a plain string title drops the template for its pages, so a layout names itself with { default }.
  title: { default: "Cassette", template: "%s · Cassette" },
  // the homepage's line under the headline (founder, 2026-11-18), for every page without a line of its own
  description: "Music discovery and playback for anyone who wants to own their music again.",
  // The site's share picture (opengraph-image.tsx) for every page without one of its own; a page with a
  // card of its own goes through shareCard too, so it keeps the picture.
  openGraph: shareCard({ type: "website" }),
  twitter: { card: "summary_large_image" },
};

// The browser's own colours (a phone's toolbar, over-scroll) follow the paper the way the pages do: the
// light card stock or the dark paper by the device. The shells that stay dark (the old library, the
// studio, admin, the styleguide) hold dark in their own layouts.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3eadb" },
    { media: "(prefers-color-scheme: dark)", color: "#16110d" },
  ],
};

const IMPACT_SITE_VERIFICATION = "0361857a-ca81-4b9c-9f9b-036d149e1275";

const LIGHT = "background:#f3eadb";
const UNDER_PAGE = [
  "html,body{background:#1c1913}",
  `@media (prefers-color-scheme:light){html:not([data-paper=dark]):has([data-follows]:not([data-paper=dark])),html:not([data-paper=dark]):has([data-follows]:not([data-paper=dark])) body{${LIGHT}}}`,
  `html[data-paper=light]:has([data-follows]:not([data-paper=dark])),html[data-paper=light]:has([data-follows]:not([data-paper=dark])) body{${LIGHT}}`,
  `html:has([data-follows][data-paper=light]),html:has([data-follows][data-paper=light]) body{${LIGHT}}`,
].join("");

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Desktop token mode only: resolve the paired account's identity from the
  // device token server-side and seed SessionProvider with it, so useSession()
  // reads authed without polling the DB-less /api/auth/session stub. On the web
  // isTokenMode() is false → no fetch, and Providers renders SessionProvider
  // exactly as before (byte-identical Vercel deploy).
  const desktopMode = isTokenMode();
  let desktopSession: Session | null = null;
  if (desktopMode) {
    const shell = await loadDashboardShell();
    if (shell) {
      // The custom session fields (id/username/isAdmin/isCreator) live on the
      // packages/auth module augmentation, which isn't in this app's compilation
      // (its auth() is typed `any`), so the app sees the default Session type.
      // Cast to carry the runtime fields useSession() consumers read — this is
      // the exact shape the cloud's NextAuth session callback produces.
      desktopSession = {
        user: {
          id: shell.id,
          name: shell.name,
          email: shell.email,
          image: shell.image,
          username: shell.username,
          isAdmin: shell.isAdmin,
          isCreator: shell.isCreator,
          isBetaTester: shell.isBetaTester,
        },
        // Refetch is disabled in token mode, so this only needs to be a valid
        // future timestamp the client never re-validates.
        expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      } as Session;
    }
  }
  return (
    // the scripts below set data-paper and data-shell on <html> before React starts: expected, not a mismatch
    <html lang="en" className={FONT_CLASSES} suppressHydrationWarning>
      <head>
        {/* Impact's site check for the Barnes & Noble application (2026-11-26). It proves we own the site and
            does nothing else. Written exactly as Impact gives it, name then value, because its checker may
            read the tag as text. */}
        <meta name="impact-site-verification" {...{ value: IMPACT_SITE_VERIFICATION }} />
      </head>
      <body>
        {/* Desktop app cold-start: the external stylesheet (globals.css, which
            sets body{background}) needs a round trip to fetch + parse before it
            can paint, and until then the webview shows ITS OWN default white —
            Tauri's own window backgroundColor fill doesn't reach the webview's
            content area. A same-value inline style tag needs no round trip, so
            it paints on the very first frame regardless. Matches the hex
            tauri.conf.json's window backgroundColor already hardcodes. Under a page whose paper
            follows the device (data-follows: PageFrame, the homepage, the desk, the essays) it is the light card
            stock when the paper is: a light device or the reader's Light in Appearance, unless the
            iPhone app's dark hold or the page's own review link holds it dark. */}
        <style dangerouslySetInnerHTML={{ __html: UNDER_PAGE + DISPLAY_STAND_IN_FACES + DIDONE_STAND_IN + TABLE_STAND_INS }} />
        {/* Appearance: no skins (the founder's D14), so a saved skin ("cs-theme") is left where it is and never
            applied. The light-or-dark choice ("cs-paper", light or dark;
            Auto stores nothing to stamp) goes on as data-paper the same way, ahead
            of the iPhone app's script below, whose dark hold wins. Whether this browser was signed in last
            time ("cs-who", in or out, kept by the Masthead once the session answers) goes on as data-who the
            same way, so the masthead draws for the right person from its first frame instead of showing Sign
            up until the session answers (the founder, 2026-11-17: "I always see a flash of the 'save a seat'
            button"). While it says "in", the face the account key drew last time ("cs-face", lib/who-face.ts) goes on
            too, so the key shows the person from its first frame, not the empty face until the session answers (the
            founder, 2026-11-30). Just after a sign-in, the sign-in's own hand-off ("cs-signed-in") says both first,
            so that first page draws the person too (BUG-1239). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var p=localStorage.getItem("cs-paper");if(p==="light"||p==="dark")document.documentElement.setAttribute("data-paper",p);}catch(e){}' +
              WHO_PAINT,
          }}
        />
        {/* Covers and artist photos land softly (the founder, 2026-11-11: "a gentle and timed fade in"; 2026-12-14: "a
            skeleton loader waiting there for it ... a bit more gently rather than just popping in"): one still on its
            way once it is on screen shows the kit's bone in its frame and fades in over it as it lands, the page's main
            picture included; one already there appears at once (board #1459). The rule and why: lib/covers-land.ts. */}
        <script dangerouslySetInnerHTML={{ __html: COVERS_LAND }} />
        {/* A row of buttons fits itself on one line as the page is read (_taste/row-fit.ts): each row
            calls this from inside itself, so its buttons are drawn at their step from the first frame. */}
        <script dangerouslySetInnerHTML={{ __html: ROW_FIT_SCRIPT }} />
        {/* Inside the iPhone app (lib/app-surface): the app is the frame, so the
            site's menus and footer step aside before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: APP_SURFACE_SCRIPT }} />
        {/* Inside the Mac app (lib/desktop-shell): the window runs to its top edge. A page without a
            top of its own for that starts under this strip, which holds the window's buttons and
            moves the window. */}
        <script dangerouslySetInnerHTML={{ __html: DESKTOP_SHELL_SCRIPT }} />
        {/* Inside the desktop app: a link off the site opens in the browser, not in the window (lib/desktop-shell). */}
        <script dangerouslySetInnerHTML={{ __html: DESKTOP_LINKS_SCRIPT }} />
        <div className="cs-shell-top" data-tauri-drag-region aria-hidden="true" />
        {/* Diagnostics opt-out (Feature A). Mirrors the theme script above: runs
            synchronously during parse and reads localStorage so web-report.ts can
            suppress AUTO reports the instant an error fires — before any React
            hydration. Opt-out model → default true (key absent or storage blocked
            → always-on); an explicit "off" is the only value that disables it.
            The account toggle writes both this key (device-fast) and the DB (the
            cross-device source, read by native clients via /api/sync/account) and
            re-seeds the key from the DB value when the account page mounts. Manual
            "Report a problem" feedback ignores this flag and always sends. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var c=localStorage.getItem("cs-diagnostics-consent");window.__cassetteDiag={consent:c!=="off"};}catch(e){window.__cassetteDiag={consent:true};}',
          }}
        />
        {/* Our own referrer rule, the browser's usual one, said out loud (BUG-847). Safari carries the rule of the
            page that opened a tab into it when the tab's page names none, so a tab opened from a page that sends
            no referrer (a Claude artifact's links) sent YouTube none, and YouTube refused every preview (error
            153). Said here, the YouTube player always says it is on cassette.digital. */}
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        {/* Every picture comes from the image ladder's host (docs/reference/CASSETTE_IMAGES.md): open that connection early. */}
        <link rel="preconnect" href={IMAGE_HOST} />
        <link rel="dns-prefetch" href={IMAGE_HOST} />
        <Providers initialSession={desktopSession} tokenMode={desktopMode}>
          <PaidLinksProvider value={storeLinksEarn()}>{children}</PaidLinksProvider>
          {/* The Feedback key in a corner of every page, for signed-in people (so inside Providers, which knows
              who is signed in); not in the desktop app's window, whose bottom left is its account menu over the
              player bar. */}
          {desktopMode ? null : <FeedbackCornerDoor />}
        </Providers>
        <ServiceWorkerRegister />
        <ReportProblemDoor />
        <AppSurface />
        {/* a jump within the page scrolls there without adding a step to Back that the router ignores */}
        <InPageLinks />
        {/* Vercel Web Analytics is the website's. The desktop app serves its own pages and has no /_vercel/insights script, so loading it there only logs a 404 on every page. */}
        {desktopMode ? null : <Analytics />}
        {/* Counts a visit as a person's once they click, tap, scroll or type: the number crawlers don't inflate. */}
        {desktopMode ? null : <RealVisitor />}
      </body>
    </html>
  );
}
