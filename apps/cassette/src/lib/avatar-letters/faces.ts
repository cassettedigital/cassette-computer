/**
 * The letter-sticker faces: thirteen retro display faces in four packs.
 *
 * Loaded through next/font so they are served from our own site (no request to Google from a person's
 * browser) and only on the page that imports this file, the avatar picker. They are never shipped to the
 * phones or the computer apps: a chosen letter is saved once as a picture, and that picture is what every
 * surface shows (see draw.ts).
 */

import {
  Abril_Fatface,
  Audiowide,
  Bagel_Fat_One,
  Bowlby_One,
  Bungee,
  Lilita_One,
  Lobster,
  Luckiest_Guy,
  Righteous,
  Shrikhand,
  Titan_One,
  Yeseva_One,
  Zen_Dots,
} from "next/font/google";

const righteous = Righteous({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const shrikhand = Shrikhand({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const bowlby = Bowlby_One({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const titan = Titan_One({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const abril = Abril_Fatface({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const lobster = Lobster({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const yeseva = Yeseva_One({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const luckiest = Luckiest_Guy({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const lilita = Lilita_One({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const bagel = Bagel_Fat_One({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const audiowide = Audiowide({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const zenDots = Zen_Dots({ weight: "400", subsets: ["latin"], display: "block", preload: false });
const bungee = Bungee({ weight: "400", subsets: ["latin"], display: "block", preload: false });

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
