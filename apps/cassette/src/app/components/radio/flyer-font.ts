import localFont from "next/font/local";

/**
 * The test card's letters (the event page's own, app/radio/tonight/tele-font.ts), for the flyer's clock: display swap
 * and not preloaded, as the flyer loads only once the night is on. From files in the repo (src/fonts; root layout.tsx
 * says why), as Google split them: one call per subset under the family's own name, so to the browser they are one
 * family and a page fetches a subset's file only for its letters. Latin comes last, as in Google's order.
 */
const vietnamese = localFont({
  src: [{ path: "../../../fonts/vt323/400-vietnamese.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'VT323'" },
    { prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["'VT323 Fallback'"],
});
const latinExt = localFont({
  src: [{ path: "../../../fonts/vt323/400-latin-ext.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'VT323'" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["'VT323 Fallback'"],
});
// names the family's stand-in, 'VT323 Fallback', as next/font/google drew it (src/fonts/stand-ins.ts, which the root
// layout draws), like the calls above
const latin = localFont({
  src: [{ path: "../../../fonts/vt323/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'VT323'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["'VT323 Fallback'"],
});

/** Its class sets the face (each subset's class sets the same family); its family names it for a canvas or a font load. */
export const tele = { className: [vietnamese, latinExt, latin].map((f) => f.className).join(" "), style: latin.style };
