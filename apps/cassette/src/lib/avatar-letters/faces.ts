/**
 * The letter-sticker faces: thirteen retro display faces in four packs.
 *
 * Loaded through next/font/local from files in the repo (src/fonts; root layout.tsx says why), so they are served from
 * our own site (no request to Google, from a person's browser or from the build) and only on the page that imports this
 * file, the avatar picker. Each is Google's latin file alone: a sticker is only ever an initial from A to Z
 * (draw.ts initialOf), so no other subset could be drawn. Each draws its own stand-in, as before. They are never
 * shipped to the phones or the computer apps: a chosen letter is saved once as a picture, and that picture is what
 * every surface shows (see draw.ts).
 */

import localFont from "next/font/local";

const righteous = localFont({
  src: [{ path: "../../fonts/righteous/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Righteous'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const shrikhand = localFont({
  src: [{ path: "../../fonts/shrikhand/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Shrikhand'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const bowlby = localFont({
  src: [{ path: "../../fonts/bowlby-one/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Bowlby One'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const titan = localFont({
  src: [{ path: "../../fonts/titan-one/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Titan One'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const abril = localFont({
  src: [{ path: "../../fonts/abril-fatface/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Abril Fatface'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const lobster = localFont({
  src: [{ path: "../../fonts/lobster/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Lobster'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const yeseva = localFont({
  src: [{ path: "../../fonts/yeseva-one/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Yeseva One'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const luckiest = localFont({
  src: [{ path: "../../fonts/luckiest-guy/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Luckiest Guy'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const lilita = localFont({
  src: [{ path: "../../fonts/lilita-one/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Lilita One'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const bagel = localFont({
  src: [{ path: "../../fonts/bagel-fat-one/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Bagel Fat One'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const audiowide = localFont({
  src: [{ path: "../../fonts/audiowide/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Audiowide'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const zenDots = localFont({
  src: [{ path: "../../fonts/zen-dots/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Zen Dots'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});
const bungee = localFont({
  src: [{ path: "../../fonts/bungee/400-latin.woff2", weight: "400", style: "normal" }],
  declarations: [
    { prop: "font-family", value: "'Bungee'" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
  display: "block",
  preload: false,
});

export type LetterPack = "groovy" | "fancy" | "silly" | "space";

export const LETTER_PACKS: { id: LetterPack; label: string }[] = [
  { id: "groovy", label: "Groovy" },
  { id: "fancy", label: "Fancy" },
  { id: "silly", label: "Silly" },
  { id: "space", label: "Space age" },
];

export type LetterFace = { id: string; pack: LetterPack; family: string };

export const LETTER_FACES: LetterFace[] = [
  { id: "righteous", pack: "groovy", family: righteous.style.fontFamily },
  { id: "shrikhand", pack: "groovy", family: shrikhand.style.fontFamily },
  { id: "bowlby", pack: "groovy", family: bowlby.style.fontFamily },
  { id: "titan", pack: "groovy", family: titan.style.fontFamily },
  { id: "abril", pack: "fancy", family: abril.style.fontFamily },
  { id: "lobster", pack: "fancy", family: lobster.style.fontFamily },
  { id: "yeseva", pack: "fancy", family: yeseva.style.fontFamily },
  { id: "luckiest", pack: "silly", family: luckiest.style.fontFamily },
  { id: "lilita", pack: "silly", family: lilita.style.fontFamily },
  { id: "bagel", pack: "silly", family: bagel.style.fontFamily },
  { id: "audiowide", pack: "space", family: audiowide.style.fontFamily },
  { id: "zendots", pack: "space", family: zenDots.style.fontFamily },
  { id: "bungee", pack: "space", family: bungee.style.fontFamily },
];

/** Letters a face draws badly at avatar size borrow the same letter from a sister face in its pack. */
const BORROW: Record<string, Record<string, string>> = {
  lobster: { I: "abril" },
  bagel: { B: "lilita" },
};

export function faceFor(faceId: string, letter: string): LetterFace {
  const borrowed = BORROW[faceId]?.[letter];
  const id = borrowed ?? faceId;
  return LETTER_FACES.find((f) => f.id === id) ?? LETTER_FACES[0]!;
}

/** Resolves once every face is ready for the canvas (a face only loads when something asks for it). */
export function loadLetterFaces(): Promise<unknown> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  return Promise.all(
    LETTER_FACES.map((f) => document.fonts.load(`400 60px ${f.family}`, "ABCDEFGHIJKLMNOPQRSTUVWXYZ")),
  );
}
