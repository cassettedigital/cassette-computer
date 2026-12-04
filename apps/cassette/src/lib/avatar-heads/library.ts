/**
 * The face library: faces dealt and checked ahead of time, so the picker shows them the moment it opens (the founder,
 * 2026-11-27: "Loads so, so slow... If we absolutely NEED to prerender about a billion in order to be faster, then I
 * guess that's what we'd do"). Drawing a face is quick; what was slow was checking every face live before showing it,
 * which takes a few dozen tries a face in a scene's tighter corners.
 *
 * For every scene and every skin a person can pick (the real tones and the poster colours), the library holds the
 * scene's cover and PER_SKIN more faces, each one the checker passed. A face is kept as one short line of its choices
 * (`encodeFace`); its skin is the list it sits in. `scripts/build-face-library.ts` deals and checks them on the
 * server's canvas and writes face-library.json beside this file; the picker loads it as its own small file, and the
 * server deals a new account's face from it.
 *
 * The library knows which scenes it was dealt from (`v`, a fingerprint of the scenes, skins and parts). When they
 * change, `loadLibrary` turns it away and the picker deals live as before, until the library is built again;
 * library.test.ts fails meanwhile and says how.
 */

import { headEngine } from "./engine";
import { SKINS, baseHead, type HeadSpec } from "./heads";
import { SCENES, type Scene } from "./scenes";

/** Every skin a person can pick, in the order the library's lists are kept. */
export const LIBRARY_SKINS = [...SKINS.real, ...SKINS.poster];
/** How many faces the library keeps for each scene on each skin, besides its cover. */
export const PER_SKIN = 64;

export type FaceLibrary = {
  /** the fingerprint of the scenes, skins and parts it was dealt from */
  v: string;
  /** per scene id: its cover on each skin, and its faces on each skin (both in LIBRARY_SKINS order) */
  scenes: Record<string, { cover: (string | null)[]; faces: string[][] }>;
};

/** What a face is kept as, in order; colours without their #. Skin, the eye's size and its pop colour are not kept. */
const FIELDS = ["shape", "ground", "hairC", "hair", "eye", "lashes", "hat", "hat1", "hat2", "face", "mouth", "wear", "ear", "neck"] as const;
const DEFAULT = baseHead();

/** A face as one line of its choices. Throws on a face the line can't carry (an eye size or colour off the default). */
export function encodeFace(s: HeadSpec): string {
  if (s.eyeS !== DEFAULT.eyeS || s.eyeC.pop !== DEFAULT.eyeC.pop || s.hatC.gold !== DEFAULT.hatC.gold) throw new Error("a face the library can't keep");
  const hex = (c: string) => c.replace("#", "").toLowerCase();
  const v: Record<(typeof FIELDS)[number], string> = {
    shape: s.shape, ground: hex(s.ground), hairC: hex(s.hairC), hair: s.hair ?? "", eye: s.eye, lashes: s.lashes ? "1" : "",
    hat: s.hat ?? "", hat1: s.hat ? hex(s.hatC.hat) : "", hat2: s.hat ? hex(s.hatC.hat2) : "",
    face: s.face ?? "", mouth: s.mouth ?? "", wear: s.wear ?? "", ear: s.ear ?? "", neck: s.neck ?? "",
  };
  return FIELDS.map((f) => v[f]).join("|").replace(/\|+$/, "");
}

/** The face a line keeps, on `skin`. */
export function decodeFace(code: string, skin: string): HeadSpec {
  const p = code.split("|");
  const at = (f: (typeof FIELDS)[number]) => p[FIELDS.indexOf(f)] || null;
  const hatC = at("hat") ? { hat: "#" + at("hat1"), hat2: "#" + at("hat2"), gold: DEFAULT.hatC.gold } : { ...DEFAULT.hatC };
  return baseHead({
    k: headEngine().PARTS.SHAPES[at("shape")!], shape: at("shape")!, skin, ground: "#" + at("ground"), hairC: "#" + at("hairC"), hair: at("hair"), eye: at("eye")!,
    lashes: at("lashes") ? "lashes" : null, hat: at("hat"), hatC, face: at("face"), mouth: at("mouth"), wear: at("wear"), ear: at("ear"), neck: at("neck"),
  });
}

/** A short fingerprint of what the library's lines mean: the scenes, the skins and the parts' names. */
export function libraryVersion(): string {
  const P = headEngine().PARTS;
  const parts = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, Object.keys(v as object).sort()]));
  const text = JSON.stringify({ SCENES, LIBRARY_SKINS, parts, FIELDS });
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

let loading: Promise<FaceLibrary | null> | null = null;
/** The library, once, or null when there isn't one that matches today's scenes (the picker then deals live). */
export function loadLibrary(): Promise<FaceLibrary | null> {
  return (loading ??= import("./face-library.json")
    .then((m) => {
      const lib = (m.default ?? m) as unknown as FaceLibrary;
      return lib?.v === libraryVersion() ? lib : null;
    })
    .catch(() => null));
}

const skinAt = (skin: string) => LIBRARY_SKINS.indexOf(skin);

/** The scene's cover on `skin`, or null when the library hasn't one. */
export function libraryCover(lib: FaceLibrary, sc: Scene, skin: string): HeadSpec | null {
  const code = lib.scenes[sc.id]?.cover[skinAt(skin)];
  return code ? decodeFace(code, skin) : null;
}

/**
 * A face from the scene on `skin` that this visit hasn't shown yet (`seen` remembers them), or null once they have all
 * been shown (the picker then deals a new one live).
 */
export function libraryFace(lib: FaceLibrary, sc: Scene, skin: string, seen: Set<string>): HeadSpec | null {
  const list = lib.scenes[sc.id]?.faces[skinAt(skin)];
  if (!list?.length) return null;
  const fresh = list.filter((c) => !seen.has(skin + c));
  if (!fresh.length) return null;
  const code = fresh[Math.floor(Math.random() * fresh.length)]!;
  seen.add(skin + code);
  return decodeFace(code, skin);
}
