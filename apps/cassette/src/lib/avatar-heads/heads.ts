/**
 * Avatar heads: what a person can wear (a spec), the maker's choices, and the rules that keep a head readable. The
 * drawing and the checker are in ./engine, the scenes Shuffle deals from in ./scenes; everything here is plain data and
 * small functions.
 *
 * A person's own pick always goes on, even when it fights something: they see it, and `hintFor` says what in plain
 * words. Shuffle and the scenes' covers only ever use heads the checker passes.
 *
 * Skin is the person's own and its own choice (the Face tab); the ground behind the head is Backdrop. Neither ever
 * changes the other, and nothing but the hair colour row changes the hair colour (2026-11-27).
 */

import { headEngine } from "./engine";

export type HeadSpec = {
  k: Record<string, unknown>;
  shape: string;
  ground: string;
  skin: string;
  hairC: string;
  hair: string | null;
  eye: string;
  eyeS: number;
  eyeC: { pop: string };
  lashes: string | null;
  hat: string | null;
  hatC: { hat: string; hat2: string; gold: string };
  face: string | null;
  mouth: string | null;
  wear: string | null;
  ear: string | null;
  /** worn at the neck: a choker */
  neck: string | null;
};

/** Skin: real tones first, then the poster colours the heads were born with (a ghost white and a grey lilac among them). */
export const SKINS = {
  real: ["#fbd9c6", "#f2c09b", "#dca27a", "#b77a4f", "#8a5536", "#5c3826", "#3a241c"],
  poster: ["#fcab4d", "#3f62a3", "#00f0c4", "#ff1e00", "#9f00d9", "#006fff", "#ece6f2", "#b8b0c8", "#121012"],
};
/** The grounds a head can sit on (Backdrop). */
export const GROUNDS = ["#7e576a", "#2f6f73", "#f4d9b8", "#93c7e8", "#e8d9c0", "#ef5a3c", "#e6e7e8", "#004dff", "#000000", "#fff200", "#ff1e00", "#4ae1ff", "#a3238e", "#ffcb05"];
export const HAIR_INKS = ["#2a1d24", "#3c1f19", "#1c1b38", "#7a2e1f", "#16393b", "#f1e3c6", "#d0602f", "#f2b84b", "#800450", "#58595b", "#111111", "#e04734", "#ffffff", "#4b8cff"];
export const HAT_INKS: [string, string][] = [
  ["#2f6f73", "#e8503a"], ["#1d1418", "#e8503a"], ["#e8503a", "#f2b84b"], ["#3b3a6b", "#f2b84b"], ["#f6f0e4", "#800450"], ["#4f7a3a", "#f6f0e4"], ["#0d4c9e", "#f2b84b"], ["#800450", "#f6f0e4"],
];

const NAMES: Record<string, Record<string, string>> = {
  hair: { crop: "Crop", fringe: "Fringe", bob: "Bob", long: "Long", mullet: "Mullet", curly: "Curls", bun: "Bun", afro: "Afro", mohawk: "Mohawk", quiff: "Quiff", ponytail: "Ponytail", swoop: "Swept fringe", teased: "Teased" },
  eye: { reel: "Cassette eye", vinyl: "Record", x: "Cross", liner: "Winged liner" },
  face: { tache: "Moustache" },
  mouth: { sing: "Open" },
  shape: { classic: "Square", soft: "Soft", petite: "Petite" },
  lashes: { lashes: "Lashes" },
  hat: { tophat: "Top hat", bucket: "Bucket hat", cat: "Cat ears" },
  ears: { ear: "Ear", earbud: "Earbud", hoop: "Hoop", cross: "Cross earring", phones: "Headphones" },
  neck: { choker: "Choker" },
};
export function nameOf(key: string, v: string | number | null): string {
  if (v === null) return "None";
  const s = String(v);
  return NAMES[key]?.[s] ?? s[0]!.toUpperCase() + s.slice(1);
}

/**
 * One row of the maker. `swatch` rows are colours (a pair for the hat's two inks); `cols` is how many sit on a line, so
 * every row ends whole (12 in sixes, 10 in fives, 14 in sevens); `hatOff` previews with the hat off so every cut shows.
 */
export type HeadRow = {
  key: string;
  label: string;
  opts: (string | number | null)[];
  cols?: number;
  swatch?: "colour" | "pair";
  hatOff?: boolean;
  /** only picked while a hat is on; shown faded without one, so the rows below never move */
  withHat?: boolean;
};
/** The maker's tabs, each a few rows. */
export const HEAD_TABS: { id: string; label: string; rows: HeadRow[] }[] = [
  {
    id: "face",
    label: "Face",
    rows: [
      { key: "shape", label: "Shape", opts: ["classic", "soft", "petite"] },
      { key: "skin", label: "Skin", opts: SKINS.real, cols: 7, swatch: "colour" },
      { key: "skin", label: "Poster colours", opts: SKINS.poster, cols: 9, swatch: "colour" },
    ],
  },
  {
    id: "hair",
    label: "Hair",
    rows: [
      { key: "hair", label: "Cut", opts: [null, "crop", "fringe", "swoop", "bob", "long", "mullet", "curly", "bun", "afro", "mohawk", "teased", "quiff", "ponytail"], cols: 7, hatOff: true },
      { key: "hairC", label: "Colour", opts: HAIR_INKS, cols: 7, swatch: "colour" },
      { key: "face", label: "Beard and moustache", opts: [null, "beard", "stubble", "goatee", "tache"] },
    ],
  },
  {
    id: "eye",
    label: "Eyes",
    rows: [
      { key: "eye", label: "Eyes", opts: ["dot", "almond", "liner", "goggle", "shut", "happy", "star", "x", "heart", "spiral", "reel", "vinyl"], cols: 6 },
      { key: "lashes", label: "Lashes", opts: [null, "lashes"] },
      { key: "wear", label: "Glasses", opts: [null, "glasses", "shades", "visor"] },
    ],
  },
  {
    id: "extras",
    label: "Extras",
    rows: [
      { key: "hat", label: "On the head", opts: [null, "bowler", "tophat", "beanie", "cap", "beret", "fedora", "bucket", "crown", "bow", "cat", "halo"], cols: 6 },
      { key: "hatInk", label: "Hat colour", opts: HAT_INKS.map((_, i) => i), cols: 8, swatch: "pair", withHat: true },
      // headphones sit on the ears: picking them is one choice with a hat, never a fight between two rows
      { key: "ears", label: "On the ears", opts: [null, "ear", "earbud", "hoop", "cross", "phones"] },
      { key: "neck", label: "At the neck", opts: [null, "choker"] },
      { key: "mouth", label: "Mouth", opts: [null, "sing"] },
    ],
  },
  { id: "backdrop", label: "Backdrop", rows: [{ key: "ground", label: "Backdrop", opts: GROUNDS, cols: 7, swatch: "colour" }] },
];

/**
 * The rows a tab shows: always the same rows, so picking a hat or taking it off never moves anything on the page
 * (the founder, 2026-11-27: "I wish the hat color didn't bounce the page all up and down").
 */
export function rowsFor(tab: string, _s?: HeadSpec): HeadRow[] {
  return (HEAD_TABS.find((x) => x.id === tab) ?? HEAD_TABS[0]!).rows;
}
/** A row that can't be picked from on this head yet: a hat's colours with no hat on. */
export const rowOff = (r: HeadRow, s: HeadSpec): boolean => Boolean(r.withHat && !(s.hat && s.hat !== "phones"));

export const dE = (a: string, b: string): number => headEngine().LAB.dE(a, b);

export function baseHead(o: Partial<HeadSpec> = {}): HeadSpec {
  return {
    k: {}, shape: "classic", lashes: null, ground: "#7e576a", skin: "#dca27a", hairC: "#2a1d24", hair: "crop", eye: "dot", eyeS: 0.28, eyeC: { pop: "#e8503a" },
    hat: null, hatC: { hat: "#2f6f73", hat2: "#e8503a", gold: "#f2b84b" }, face: null, mouth: null, wear: null, ear: null, neck: null, ...o,
  };
}

/** Do a hat's two inks read against this head's ground, skin, hair and each other? */
export const hatFits = (n: HeadSpec, a: string, b: string) =>
  dE(a, n.ground) >= 20 && dE(a, n.skin) >= 22 && dE(a, n.hairC) >= 18 && dE(b, a) >= 24 && dE(b, n.hairC) >= 18 && dE(b, n.skin) >= 20;
/** The hat keeps its colours while they still read; only when they stop does it move to the first pair that does. */
function pickHat(n: HeadSpec) {
  if (hatFits(n, n.hatC.hat, n.hatC.hat2)) return n.hatC;
  const h = HAT_INKS.find(([a, b]) => hatFits(n, a, b));
  return h ? { hat: h[0], hat2: h[1], gold: "#f2b84b" } : n.hatC;
}

/** `s` with one choice changed. Your hair colour is yours: nothing but the hair colour row changes it. */
export function applyHead(s: HeadSpec, key: string, v: string | number | null): HeadSpec {
  const n: HeadSpec = { ...s };
  if (key === "skin" || key === "ground" || key === "hairC") {
    n[key] = String(v);
    if (n.hat) n.hatC = pickHat(n);
  } else if (key === "hat") {
    n.hat = v as string | null;
    if (v) n.hatC = pickHat(n);
  } else if (key === "ears") {
    // headphones are worn in the hat's place; any other choice here is the ear and what hangs from it
    if (v === "phones") {
      n.hat = "phones";
      n.ear = null;
      n.hatC = pickHat(n);
    } else {
      n.ear = v as string | null;
      if (n.hat === "phones") n.hat = null;
    }
  } else if (key === "shape") {
    n.shape = String(v);
    n.k = headEngine().PARTS.SHAPES[String(v)];
  } else if (key === "hatInk") {
    const [a, b] = HAT_INKS[Number(v)]!;
    n.hatC = { hat: a, hat2: b, gold: "#f2b84b" };
  } else (n as Record<string, unknown>)[key] = v;
  return n;
}

/** Is `v` the current choice for `key`? */
export function isOn(s: HeadSpec, key: string, v: string | number | null): boolean {
  if (key === "ears") return v === "phones" ? s.hat === "phones" : s.hat !== "phones" && (s.ear ?? null) === v;
  if (key === "hat") return s.hat === "phones" ? v === null : (s.hat ?? null) === v;
  if (key === "hatInk") return s.hatC.hat === HAT_INKS[Number(v)]![0] && s.hatC.hat2 === HAT_INKS[Number(v)]![1];
  return ((s as Record<string, unknown>)[key] ?? null) === v;
}

let roundId = 0;
/**
 * The head cut to a circle inside the drawing itself, for showing it: the edge is drawn, never a square clipped by
 * the browser (Safari left rough pixels and a pale ring round a square clipped to a circle, 2026-11-27).
 */
export function headSvgRound(s: HeadSpec): string {
  const id = "rc" + roundId++;
  return headSvg(s).replace(/(<svg[^>]*>)/, `$1<clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath><g clip-path="url(#${id})">`).replace(/<\/svg>$/, "</g></svg>");
}

/** The head as SVG markup on its ground, scaled to fill whatever holds it. */
export function headSvg(s: HeadSpec): string {
  const { LAB } = headEngine();
  return LAB.full(LAB.compose(s), s.ground).replace('width="200" height="200"', 'width="100%" height="100%"');
}

const verdicts = new Map<string, Promise<string[]>>();
/** What the checker finds wrong with `s` (empty when it holds together). Remembered, so asking twice is free. */
export function headFails(s: HeadSpec): Promise<string[]> {
  const key = JSON.stringify([s.k, s.ground, s.skin, s.hairC, s.hair, s.eye, s.eyeS, s.hat, s.hatC, s.face, s.mouth, s.wear, s.ear, s.lashes, s.neck]);
  let v = verdicts.get(key);
  if (!v) {
    v = headEngine().LAB.audit(s).then((r: { fails: string[] }) => r.fails);
    verdicts.set(key, v!);
  }
  return v!;
}

const SAY: [RegExp, string][] = [
  [/poking through the hat|perched/, "The hair is pushing through the hat."],
  [/crowds the eye|eye covered/, "The hair is crowding the eye."],
  [/ear hidden/, "The headphones cover the ear."],
  [/hat over the glasses/, "The hat is sitting on the glasses."],
  [/eye peeks/, "The eye pokes out round the glasses."],
  [/too close|lost in/, "Two colours here are hard to tell apart."],
  [/mouth/, "The mouth is fighting the face here."],
];
/**
 * The checker's findings as one plain sentence, or null when the head holds together. Bits of an edge breaking off
 * are never said: the person sees the face bigger here than anywhere, so it's theirs to judge (the founder,
 * 2026-11-27). Shuffle still keeps those faces out.
 */
export async function hintFor(s: HeadSpec): Promise<string | null> {
  const fails = (await headFails(s)).filter((f) => !/gap|crumbs/.test(f));
  if (!fails.length) return null;
  const said = SAY.find(([re]) => fails.some((f) => re.test(f)));
  return said ? said[1] : "Something here doesn't quite hold together.";
}

/** The head drawn once at 512px as a picture to keep (WebP, or PNG where the browser can't make WebP). */
export async function headPicture(s: HeadSpec): Promise<Blob> {
  const svg = headSvg(s).replace('width="100%" height="100%"', 'width="512" height="512"');
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  c.getContext("2d")!.drawImage(img, 0, 0, 512, 512);
  const webp = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.92));
  if (webp && webp.type === "image/webp") return webp;
  return new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("no picture"))), "image/png"));
}
