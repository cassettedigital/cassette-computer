/**
 * Faces by scene: ten looks, each with its own cuts, eyes, hats and colours, the way each letter style has its own faces
 * and colourways. Shuffle deals another face inside the scene a person is wearing (2026-11-27). Eight are scenes (Punk,
 * Mod, Hip-hop, Folk, Glam, Jazz, Goth, Emo) and the last two are unhinged on purpose (the founder, 2026-11-27): Feral
 * piles on cat ears, wired eyes and a scream; Fever dream deals mostly poster-coloured skin with the hair left at the door.
 *
 * Skin (the founder, 2026-11-27: "until the user has indicated they prefer a color, we should be shuffling EVERYTHING"):
 * - Until a person picks a skin in the maker, every deal picks one too: a real tone, drawn from all of them alike so no
 *   scene leans on one, or now and then a poster colour, at each scene's own chance (most of the time for Fever dream).
 * - Once they pick a skin, every deal and every scene's chip wears theirs.
 * Curls or an afro turn up in every scene that deals real skin, and every scene deals all three face shapes and lashes
 * freely, so no scene stands in for a race or a gender.
 *
 * A scene's cover (its chip) is its clearest look, picked the same way every time for a given skin, so the row holds
 * still. Every deal and cover passes the checker before it is shown.
 */

import { SKINS, applyHead, baseHead, dE, hatFits, headFails, type HeadSpec } from "./heads";

type Chances = [string, number][];
type Look = { hair: string | null; eye: string; lashes?: boolean; wear?: string; hat?: string; ear?: string; face?: string; mouth?: string; shape?: string; neck?: string };
export type Scene = {
  id: string;
  name: string;
  /** cuts it deals (null is no hair); a cut listed twice comes up twice as often */
  hair: (string | null)[];
  eye: string[];
  /** the chance of lashes */
  lashes: number;
  /** each list is one roll: at most one of its things, each at its chance */
  wear: Chances;
  hat: Chances;
  ear: Chances;
  face: Chances;
  neck: Chances;
  /** the chance of the open mouth */
  mouth: number;
  grounds: string[];
  hairC: string[];
  hatInks: [string, string][];
  /** before a person picks a skin: the chance a deal is a poster colour, and which (all of them unless named) */
  skins: { poster: number; pool?: string[] };
  /** how many extras a face wears (hat, glasses, earring, facial hair, choker, open mouth): fewest and most. One to
   *  three everywhere unless a scene says otherwise, so a face has something of its own and still reads at a glance;
   *  the unhinged two wear one or two (the founder, 2026-11-27: "simple and clean weird ones are great... Maybe we just
   *  set an ideal range of ~1-3 accessories") */
  extras?: [number, number];
  /** the scene's clearest look, its chip in the row */
  cover: Look;
};

export const SCENES: Scene[] = [
  {
    id: "punk", name: "Punk",
    hair: ["mohawk", "spikes", "shaved", "crop", "mullet", "afro"], eye: ["x", "star", "dot", "shut", "spiral"], lashes: 0.25,
    wear: [["shades", 0.15]], hat: [["beanie", 0.08], ["cat", 0.06]], ear: [["hoop", 0.3], ["cross", 0.08], ["earbud", 0.1], ["ear", 0.15]], face: [["stubble", 0.12]],
    neck: [["choker", 0.15]], mouth: 0.08,
    grounds: ["#000000", "#fff200", "#ff1e00", "#e6e7e8", "#00d16f", "#ec008c"],
    hairC: ["#f2b84b", "#e04734", "#4b8cff", "#00d16f", "#ec008c", "#ffffff", "#111111", "#fff200"],
    hatInks: [["#1d1418", "#e8503a"], ["#e8503a", "#f2b84b"]],
    skins: { poster: 0.2 },
    cover: { hair: "mohawk", eye: "x", ear: "hoop" },
  },
  {
    id: "mod", name: "Mod",
    hair: ["bob", "fringe", "crop", "quiff", "bun", "curly"], eye: ["almond", "goggle", "dot", "happy"], lashes: 0.45,
    wear: [["shades", 0.15], ["glasses", 0.12]], hat: [["beret", 0.12]], ear: [["hoop", 0.2], ["ear", 0.25]], face: [["tache", 0.06]], neck: [], mouth: 0,
    grounds: ["#f4d9b8", "#e8d9c0", "#93c7e8", "#ef5a3c", "#ffffff", "#0d4c9e", "#2f6f73"],
    hairC: ["#2a1d24", "#111111", "#f1e3c6", "#d0602f", "#3c1f19"],
    hatInks: [["#0d4c9e", "#e8503a"], ["#1d1418", "#e8503a"], ["#f6f0e4", "#800450"]],
    skins: { poster: 0.15 },
    cover: { hair: "bob", eye: "almond", lashes: true, shape: "soft" },
  },
  {
    id: "hiphop", name: "Hip-hop",
    hair: ["flattop", "afro", "curly", "shaved", "crop", "bun", "ponytail"], eye: ["dot", "happy", "goggle", "shut"], lashes: 0.3,
    wear: [["shades", 0.2]], hat: [["cap", 0.22], ["bucket", 0.18], ["beanie", 0.1], ["phones", 0.12], ["crown", 0.04]], ear: [["hoop", 0.3], ["earbud", 0.12]],
    face: [["beard", 0.12], ["goatee", 0.08], ["stubble", 0.06]], neck: [], mouth: 0.05,
    grounds: ["#ffcb05", "#4ae1ff", "#a3238e", "#00d16f", "#ff6e00", "#e8d9c0", "#004dff"], // skin-exempt: face artwork, saved into a picture
    hairC: ["#111111", "#2a1d24", "#3c1f19", "#f2b84b", "#800450"],
    hatInks: [["#e8503a", "#f2b84b"], ["#1d1418", "#e8503a"], ["#0d4c9e", "#f2b84b"], ["#4f7a3a", "#f6f0e4"]],
    skins: { poster: 0.15 },
    cover: { hair: "crop", eye: "goggle", hat: "cap", ear: "hoop" },
  },
  {
    id: "folk", name: "Folk",
    hair: ["long", "bun", "curly", "mullet", "fringe", "ponytail", "afro", "receding"], eye: ["dot", "shut", "happy", "almond", "spiral"], lashes: 0.35,
    wear: [["glasses", 0.3]], hat: [["beanie", 0.15], ["bucket", 0.12], ["fedora", 0.08], ["beret", 0.06]], ear: [["ear", 0.3], ["hoop", 0.1]],
    face: [["beard", 0.22], ["stubble", 0.1], ["tache", 0.05]], neck: [], mouth: 0.05,
    grounds: ["#2f6f73", "#7e576a", "#8c6423", "#647b98", "#9e534a", "#e8d9c0", "#f4d9b8"],
    hairC: ["#3c1f19", "#7a2e1f", "#2a1d24", "#d0602f", "#f1e3c6", "#58595b"],
    hatInks: [["#4f7a3a", "#f6f0e4"], ["#2f6f73", "#e8503a"], ["#800450", "#f6f0e4"], ["#3b3a6b", "#f2b84b"]],
    skins: { poster: 0.1 },
    cover: { hair: "curly", eye: "dot", face: "beard", wear: "glasses" },
  },
  {
    id: "glam", name: "Glam",
    hair: ["quiff", "long", "afro", "bob", "mohawk", "ponytail", "curly", "teased"], eye: ["star", "heart", "almond", "goggle", "liner"], lashes: 0.6,
    wear: [["shades", 0.2], ["visor", 0.1]], hat: [["crown", 0.2], ["tophat", 0.08]], ear: [["hoop", 0.45]], face: [], neck: [["choker", 0.1]], mouth: 0.1,
    grounds: ["#ec008c", "#9f00d9", "#a3238e", "#ffcb05", "#000000", "#4ae1ff", "#ff1e00"],
    hairC: ["#f2b84b", "#ffffff", "#e04734", "#800450", "#111111", "#4b8cff", "#ec008c"],
    hatInks: [["#f6f0e4", "#800450"], ["#1d1418", "#e8503a"]],
    skins: { poster: 0.25 },
    cover: { hair: "quiff", eye: "star", lashes: true, ear: "hoop" },
  },
  {
    id: "jazz", name: "Jazz",
    hair: ["crop", "receding", "quiff", "bob", "long", "bun", "curly", "afro"], eye: ["shut", "dot", "reel", "vinyl", "almond"], lashes: 0.3,
    wear: [["glasses", 0.15], ["shades", 0.15]], hat: [["fedora", 0.25], ["bowler", 0.15], ["tophat", 0.08], ["beret", 0.12]], ear: [["ear", 0.3], ["hoop", 0.1]],
    face: [["tache", 0.15], ["goatee", 0.1], ["beard", 0.06]], neck: [], mouth: 0.3,
    grounds: ["#3b3a6b", "#80453f", "#2f6f73", "#ffd48f", "#f4d9b8", "#0d4c9e"],
    hairC: ["#2a1d24", "#111111", "#58595b", "#f1e3c6", "#3c1f19"],
    hatInks: [["#1d1418", "#e8503a"], ["#3b3a6b", "#f2b84b"], ["#f6f0e4", "#800450"], ["#2f6f73", "#e8503a"]],
    skins: { poster: 0.1 },
    cover: { hair: "crop", eye: "shut", hat: "fedora", mouth: "sing" },
  },
  {
    // backcombed hair, winged liner, a cross at the ear and a choker, on bone, lilac, blood and plum; skin runs pale
    // (a ghost white or grey lilac poster colour) more often than any other scene's
    id: "goth", name: "Goth",
    hair: ["teased", "teased", "long", "long", "bob", "swoop", "curly", "afro"], eye: ["liner", "liner", "liner", "shut", "almond", "x"], lashes: 0.5,
    wear: [["shades", 0.12]], hat: [["tophat", 0.18], ["bow", 0.06]], ear: [["cross", 0.55], ["hoop", 0.1]], face: [["goatee", 0.04]],
    neck: [["choker", 0.6]], mouth: 0.03,
    grounds: ["#b8b0c8", "#e6e1d8", "#7a0f1f", "#6b5b7b", "#000000", "#2a0f2e"],
    hairC: ["#111111", "#111111", "#1d1418", "#ece6f2", "#4a1a5e", "#7a0f1f"],
    hatInks: [["#1d1418", "#7a0f1f"], ["#1d1418", "#ece6f2"], ["#4a1a5e", "#ece6f2"]],
    skins: { poster: 0.4, pool: ["#ece6f2", "#b8b0c8"] },
    cover: { hair: "teased", eye: "liner", ear: "cross", neck: "choker" },
  },
  {
    // the swept fringe over one eye, black hair with a loud colour now and then, liner, a choker, earbuds, a bow
    id: "emo", name: "Emo",
    hair: ["swoop", "swoop", "swoop", "fringe", "bob", "spikes", "curly"], eye: ["liner", "shut", "shut", "x", "dot"], lashes: 0.35,
    wear: [["glasses", 0.12]], hat: [["beanie", 0.1], ["bow", 0.12]], ear: [["earbud", 0.3], ["hoop", 0.15], ["cross", 0.05]], face: [],
    neck: [["choker", 0.35]], mouth: 0.03,
    grounds: ["#000000", "#ec008c", "#4ae1ff", "#e6e7e8", "#3b3a6b", "#ff1e00"],
    hairC: ["#111111", "#111111", "#111111", "#ec008c", "#4b8cff", "#e04734", "#00d16f"],
    hatInks: [["#1d1418", "#ec008c"], ["#ec008c", "#1d1418"], ["#1d1418", "#4ae1ff"]],
    skins: { poster: 0.15 },
    cover: { hair: "swoop", eye: "liner", ear: "hoop", neck: "choker" },
  },
  {
    id: "feral", name: "Feral",
    hair: ["mohawk", "spikes", "afro", "curly", "flattop", "shaved", "teased"], eye: ["reel", "spiral", "x", "star"], lashes: 0.3,
    wear: [["visor", 0.2], ["shades", 0.1]], hat: [["cat", 0.5], ["crown", 0.2], ["phones", 0.1]], ear: [["hoop", 0.5], ["earbud", 0.3]],
    face: [["stubble", 0.2], ["goatee", 0.15], ["tache", 0.15]], neck: [["choker", 0.15]], mouth: 0.3,
    grounds: ["#fff200", "#00d16f", "#ec008c", "#ff6e00", "#4ae1ff", "#9f00d9"], // skin-exempt: face artwork, saved into a picture
    hairC: ["#00d16f", "#ec008c", "#fff200", "#4b8cff", "#ffffff", "#e04734", "#f2b84b"],
    hatInks: [["#e8503a", "#f2b84b"], ["#1d1418", "#e8503a"], ["#0d4c9e", "#f2b84b"], ["#1d1418", "#fff200"]],
    skins: { poster: 0.5 },
    extras: [1, 2],
    cover: { hair: "spikes", eye: "reel", hat: "cat", mouth: "sing" },
  },
  {
    // poster-coloured skin nearly every time (a pitch-black head among them), mostly bald, a strange eye on a loud
    // ground, and one or two extras: simple and strange beats busy. No cat ears (the founder, 2026-12-04: "They just
    // feel out of place"); Feral keeps them. Every new account's face comes from here (new-face.ts)
    id: "fever", name: "Fever dream",
    hair: [null, null, null, null, null, null, null, "mohawk", "spikes", "flattop"], eye: ["x", "spiral", "reel", "star", "heart", "goggle", "x"], lashes: 0.25,
    wear: [["visor", 0.25], ["glasses", 0.12]], hat: [["crown", 0.15], ["tophat", 0.12], ["phones", 0.1]], ear: [["hoop", 0.4], ["cross", 0.1], ["earbud", 0.15]],
    face: [["tache", 0.3], ["goatee", 0.1]], neck: [["choker", 0.15]], mouth: 0.4,
    grounds: ["#fff200", "#ff1e00", "#00d16f", "#ec008c", "#4ae1ff", "#004dff", "#ff6e00", "#000000"], // skin-exempt: face artwork, saved into a picture
    hairC: ["#ec008c", "#fff200", "#00d16f", "#4b8cff", "#ffffff", "#e04734"],
    hatInks: [["#f6f0e4", "#800450"], ["#e8503a", "#f2b84b"], ["#1d1418", "#00d16f"], ["#0d4c9e", "#fff200"]],
    skins: { poster: 0.9, pool: ["#121012", "#121012", "#3f62a3", "#00f0c4", "#ff1e00", "#9f00d9", "#006fff", "#b8b0c8", "#fcab4d"] },
    extras: [1, 2],
    cover: { hair: null, eye: "x", hat: "crown" },
  },
];

const pick = <T,>(a: T[]): T | undefined => a[Math.floor(Math.random() * a.length)];
/** one roll down a list of chances: at most one thing */
function roll(list: Chances): string | undefined {
  const r = Math.random();
  let sum = 0;
  for (const [v, p] of list) {
    sum += p;
    if (r < sum) return v;
  }
  return undefined;
}

/** A skin for a deal before the person has picked one: a real tone (any of them alike) or, at the scene's chance, a poster colour. */
export function skinFor(sc: Scene): string {
  return Math.random() < sc.skins.poster ? pick(sc.skins.pool ?? SKINS.poster)! : pick(SKINS.real)!;
}

const EXTRA_KEYS = ["wear", "hat", "ear", "face", "neck", "mouth"] as const;
/** How many extras a face wears (a bare ear is not one; headphones are, in the hat's place). */
export function extrasOn(s: HeadSpec): number {
  return [s.wear, s.hat, s.ear && s.ear !== "ear" ? s.ear : null, s.face, s.neck, s.mouth].filter(Boolean).length;
}
/** Holds a dealt look to the scene's range of extras: drops extras past the most, adds one where it wants at least one. */
function budget(sc: Scene, o: Look): Look {
  const [min, max] = sc.extras ?? [1, 3];
  const worn = EXTRA_KEYS.filter((k) => o[k] && !(k === "ear" && o.ear === "ear")).sort(() => Math.random() - 0.5);
  const out = { ...o };
  while (worn.length > max) delete out[worn.pop()!];
  if (worn.length < min) {
    const lists: [(typeof EXTRA_KEYS)[number], Chances][] = (
      [["wear", sc.wear], ["hat", sc.hat], ["ear", sc.ear.filter(([e]) => e !== "ear")], ["face", sc.face], ["neck", sc.neck], ["mouth", sc.mouth ? [["sing", 1]] : []]] as [(typeof EXTRA_KEYS)[number], Chances][]
    ).filter(([k, l]) => l.length && !out[k]);
    for (const [k, l] of lists.sort(() => Math.random() - 0.5).slice(0, min - worn.length)) {
      const total = l.reduce((n, [, p]) => n + p, 0);
      let r = Math.random() * total;
      out[k] = (l.find(([, p]) => (r -= p) < 0) ?? l[0]!)[0];
    }
  }
  return out;
}

/** The look `o` drawn on `skin`, on `ground` with `hairC`, and the first of the scene's hat inks that reads. */
function dress(sc: Scene, skin: string, ground: string, hairC: string, o: Look, inks = sc.hatInks): HeadSpec {
  let s = baseHead({ ground, skin, hairC, hair: o.hair, eye: o.eye, lashes: o.lashes ? "lashes" : null, wear: o.wear ?? null, ear: o.ear ?? null, face: o.face ?? null, mouth: o.mouth ?? null, neck: o.neck ?? null });
  s = applyHead(s, "shape", o.shape ?? "classic");
  if (o.hat) {
    // headphones are worn in the hat's place and take the scene's inks like any hat
    s = o.hat === "phones" ? applyHead(s, "ears", "phones") : { ...s, hat: o.hat };
    const [a, b] = inks.find(([x, y]) => hatFits(s, x, y)) ?? inks[0]!;
    s.hatC = { hat: a, hat2: b, gold: "#f2b84b" };
  }
  return s;
}
/** The scene's grounds that stand off this skin, and its hair colours that stand off both. */
const groundsFor = (sc: Scene, skin: string) => sc.grounds.filter((g) => dE(g, skin) >= 26);
const hairsFor = (sc: Scene, skin: string, ground: string) => sc.hairC.filter((c) => dE(c, skin) >= 24 && dE(c, ground) >= 20);

/** The scene's clearest look on this skin: the same face every time for the same skin, so the row holds still. */
export async function sceneCover(sc: Scene, skin: string): Promise<HeadSpec> {
  let tries = 0;
  for (const g of groundsFor(sc, skin)) {
    for (const c of hairsFor(sc, skin, g)) {
      const s = dress(sc, skin, g, c, sc.cover);
      if (!(await headFails(s)).length) return s;
      if (++tries >= 12) return dealScene(sc, skin);
    }
  }
  return dealScene(sc, skin);
}

/**
 * Another face in the scene that the checker passes (tries a few dozen, then the last it tried): on `skin` when the
 * person has picked one, otherwise on a skin dealt with everything else.
 */
export async function dealScene(sc: Scene, skin?: string | null): Promise<HeadSpec> {
  let last: HeadSpec | null = null;
  for (let n = 0; n < 80; n++) {
    const k = skin ?? skinFor(sc);
    const ground = pick(groundsFor(sc, k)) ?? sc.grounds[0]!;
    const hairC = pick(hairsFor(sc, k, ground)) ?? sc.hairC[0]!;
    const inks = [...sc.hatInks].sort(() => Math.random() - 0.5);
    const s = dress(sc, k, ground, hairC, budget(sc, {
      hair: pick(sc.hair) ?? null, eye: pick(sc.eye)!, lashes: Math.random() < sc.lashes, wear: roll(sc.wear), hat: roll(sc.hat),
      ear: roll(sc.ear), face: roll(sc.face), neck: roll(sc.neck), mouth: Math.random() < sc.mouth ? "sing" : undefined, shape: pick(["classic", "soft", "petite"]),
    }), inks);
    last = s;
    if (!(await headFails(s)).length) return s;
  }
  return last!;
}
