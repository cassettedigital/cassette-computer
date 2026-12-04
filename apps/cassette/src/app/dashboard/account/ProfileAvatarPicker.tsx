"use client";

/**
 * ProfileAvatarPicker: wear your own letter, a face, or your own photo.
 *
 * At the top, what you're wearing, big enough to work on (176, or 112 in a narrow column), with the 30 and 44 the
 * masthead and menus really draw beside it; its name and a held line for what a face you made is fighting; undo,
 * Shuffle and redo; and Edit this face. Under it, three labelled groups, faces first (the founder, 2026-11-27):
 * - Faces: Random first (a face from any scene, Shuffle dealing from any scene), the ten scenes, and your own face
 *   last, an outline of a face until you make one. More faces opens a column per scene with four more of each.
 * - Letters: your initial in four styles; Shuffle deals another look in the style you wear.
 * - Photo: your own, a dashed place until you upload one.
 * Scenes are lib/avatar-heads/scenes; Shuffle deals another face in the scene you wear. Until you pick a skin in the
 * maker, everything is dealt fresh, skin too, and each scene's chip has its own; once you pick one, every face and
 * every chip wears yours (the founder, 2026-11-27).
 * Edit this face opens the maker on whatever face you wear, in the groups' place, until Done; the top stays in view.
 *
 * Nothing reaches the account until Save (the founder, 2026-11-27: "Can't a save wait until you've literally hit save
 * on the image?"; it replaces 11-25's save-every-pick, which saved a picture on nearly every shuffle and ran into the
 * picture limit). Until then the pick is a draft kept in this browser, updated as fast as they shuffle, so leaving the
 * page, closing the lid or a sleeping computer loses nothing: the draft comes back with Save waiting, as long as the
 * account still wears what it wore when the draft began. Save draws a letter or a face once as a plain picture and
 * wears it: a URL in users.image, the field an uploaded photo uses, so it renders on every surface with no
 * avatar-aware code and syncs to the phones on the next GET /api/sync/account. A save that fails says so in plain
 * words and keeps the draft, with Save still there to try again. The old Y2K stickers are no longer offered (the
 * founder, 2026-11-27); anyone already wearing one keeps it, named as before, until they change it.
 */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionRow, Button, Glyph, ICON, PictureChoice, Say, Segmented } from "@discovery/cassette-kit";
import { AvatarDisc } from "@/app/components/AvatarDisc";
import { coerceAvatarPreset, type AvatarPresetId } from "@/lib/avatar";
import { normalizeCoverImage } from "@/lib/library-cover";
import { gifFacts, movingRefusal } from "@/lib/avatar-moving";
import { isDefaultFaceUrl, isHeadUrl, isLetterUrl, isStickerUrl, stickerName } from "@/lib/avatar-stickers";
import { initialOf, letterPicture, type LetterLook } from "@/lib/avatar-letters/draw";
import { loadLetterFaces } from "@/lib/avatar-letters/faces";
import { LETTER_STYLES, LetterDisc, dealLetter } from "./LetterStickers";
import { headEngine } from "@/lib/avatar-heads/engine";
import { HEAD_TABS, headPicture, hintFor, type HeadSpec } from "@/lib/avatar-heads/heads";
import { SCENES, dealScene, sceneCover, skinFor, type Scene } from "@/lib/avatar-heads/scenes";
import { libraryCover, libraryFace, loadLibrary } from "@/lib/avatar-heads/library";
import { HeadDisc, HeadMaker } from "./HeadMaker";
import styles from "./ProfileAvatarPicker.module.css";

const NOT_SAVED = "Your picture didn't save. Try again in a moment.";
/** Where this browser keeps the draft, one per account. */
const draftKey = (email: string) => `cassette.avatar-draft:${email}`;
/** Below this column width the preview steps down to 112, and the picture sits over its keys. */
const NARROW_PX = 520;
/**
 * Every choice the same size, on one grid, so faces, letters, the photo and More faces line up (2026-11-27): twelve
 * across where twelve fit at 48 or more, otherwise two whole lines of six; as big as the line lets them be, 44 to 72.
 */
function choiceGrid(width: number): { cols: 12 | 6; size: number } {
  const fit = (cols: number) => Math.floor((width - (cols - 1) * 12) / cols);
  const cols = fit(12) >= 48 ? 12 : 6;
  return { cols, size: Math.max(44, Math.min(72, fit(cols))) };
}

/**
 * Where each scene's More faces column sits: in the scene's own column, a line of columns for each line of faces
 * (Random comes first, so the scenes start in the second column).
 */
function moreLines(cols: number): { i: number; col: number }[][] {
  const lines: { i: number; col: number }[][] = [];
  SCENES.forEach((_, i) => {
    const at = i + 1;
    (lines[Math.floor(at / cols)] ??= []).push({ i, col: (at % cols) + 1 });
  });
  return lines.filter(Boolean);
}

/** A face: its look, the scene it was dealt from (Shuffle deals there again), and whether the person made it. */
type Head = { spec: HeadSpec; scene: number | null; own: boolean; random?: boolean };
/** One thing worn this visit: a saved picture, or a letter look or a face (with its picture once it has been saved). */
type Worn = { url: string | null; letter?: { style: number; look: LetterLook }; head?: Head };

const isPhotoUrl = (url: string | null): url is string => Boolean(url) && !isStickerUrl(url) && !isLetterUrl(url) && !isHeadUrl(url) && !isDefaultFaceUrl(url);

/**
 * Faces dealt and checked by the server (POST /api/avatar/faces), once the face library (lib/avatar-heads/library.ts)
 * has shown a person every face it holds for a scene and skin: quick in every browser, where Safari takes seconds a
 * face to check them here (2026-11-27). Null when it can't answer; the picker then deals here as before.
 */
async function dealRemote(asks: { scene: string; skin?: string | null; cover?: boolean; n?: number }[]): Promise<HeadSpec[][] | null> {
  try {
    const res = await fetch("/api/avatar/faces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asks }) });
    if (!res.ok) return null;
    return ((await res.json()) as { faces: HeadSpec[][] }).faces;
  } catch {
    return null;
  }
}
/** One more face from a scene: the server's, or dealt here if it can't answer. */
async function dealOne(sc: Scene, skin: string | null): Promise<HeadSpec> {
  return (await dealRemote([{ scene: sc.id, skin }]))?.[0]?.[0] ?? dealScene(sc, skin);
}
/** The faces the library has shown this visit, so Shuffle and More faces never show one twice. */
const shown = new Set<string>();
/**
 * Another face from a scene, on the skin they picked or one dealt with it: from the library, checked ahead of time and
 * there at once; once it has shown every one it holds there, a new one from the server.
 */
async function nextFace(sc: Scene, skin: string | null): Promise<HeadSpec> {
  const lib = await loadLibrary();
  return (lib && libraryFace(lib, sc, skin ?? skinFor(sc), shown)) ?? dealOne(sc, skin);
}

function nameOf(w: Worn | undefined): string | null {
  if (!w) return null;
  if (w.letter) return LETTER_STYLES[w.letter.style]!.name;
  if (w.head) return w.head.random ? "Random" : w.head.own || w.head.scene === null ? "Your face" : SCENES[w.head.scene]!.name;
  if (!w.url) return null;
  if (isDefaultFaceUrl(w.url)) return "Your face";
  if (isStickerUrl(w.url)) return stickerName(w.url);
  if (isLetterUrl(w.url)) return "Your letter";
  if (isHeadUrl(w.url)) return "Your face";
  return "Your photo";
}

export function ProfileAvatarPicker({
  currentImage,
  currentPreset,
  name,
  email,
  preview = false,
  openOn,
}: {
  currentImage: string | null;
  currentPreset: string;
  name: string | null;
  email: string;
  /** a dev-server preview: everything works but nothing is saved */
  preview?: boolean;
  /** the preview only: open the maker on this tab once faces are ready (a sample link straight into the maker) */
  openOn?: string | null;
}) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preset, setPreset] = useState<AvatarPresetId>(coerceAvatarPreset(currentPreset));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [headsReady, setHeadsReady] = useState(false);
  const [width, setWidth] = useState(0);
  const narrow = width > 0 && width < NARROW_PX;
  const grid = choiceGrid(width || 700);
  const [making, setMaking] = useState(false);
  const [makerTab, setMakerTab] = useState("face");
  // the pinned top while the maker is open, and whether it has stuck to the top of what scrolls
  const pinRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLSpanElement>(null);
  const [stuck, setStuck] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [covers, setCovers] = useState<(HeadSpec | null)[]>(() => SCENES.map(() => null));
  // the skin a person picked in the maker; until they do, nothing holds a skin
  const [chosenSkin, setChosenSkin] = useState<string | null>(null);
  // before they pick one, each scene's chip has a skin of its own for this visit
  const visitSkins = useRef<string[] | null>(null);
  // Random, the first face: a face from any scene, on any skin until they pick one
  const [randomCover, setRandomCover] = useState<{ spec: HeadSpec; scene: number } | null>(null);
  const visitRandom = useRef<{ scene: number; skin: string } | null>(null);
  // More faces: a few more from each scene, in a column per scene
  const [moreOpen, setMoreOpen] = useState(false);
  const [more, setMore] = useState<(HeadSpec[] | undefined)[]>([]);
  // their own photo and their own face, for the Yours slots: what the account wears now, then what they fill this visit
  const [photoUrl, setPhotoUrl] = useState<string | null>(isPhotoUrl(currentImage) ? currentImage : null);
  const [own, setOwn] = useState<Head | null>(null);
  const [trail, setTrail] = useState<{ worn: Worn[]; at: number }>({ worn: [{ url: currentImage }], at: 0 });
  // what the account really wears; anything else on screen is a draft until Save
  const [savedUrl, setSavedUrl] = useState<string | null>(currentImage);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);

  const letter = initialOf(name, email);
  const now = trail.worn[trail.at]!;
  const makerOpen = making && Boolean(now.head);

  // Stuck: the pinned top has left its place in the page and sits at the top of what scrolls. Only then does it lay
  // paper over the strip above it (the Settings pane's top margin), so rows scrolling past never show through there,
  // and at rest nothing about the page moves.
  useEffect(() => {
    if (!makerOpen) {
      setStuck(false);
      return;
    }
    const check = () => {
      const pin = pinRef.current, mark = sentinelRef.current;
      if (pin && mark) setStuck(mark.getBoundingClientRect().top < pin.getBoundingClientRect().top - 0.5);
    };
    check();
    document.addEventListener("scroll", check, { capture: true, passive: true });
    window.addEventListener("resize", check);
    return () => {
      document.removeEventListener("scroll", check, { capture: true });
      window.removeEventListener("resize", check);
    };
  }, [makerOpen]);

  useEffect(() => {
    let live = true;
    void loadLetterFaces().then(() => live && setReady(true));
    // the heads draw in the browser only
    headEngine();
    setHeadsReady(true);
    const el = rootRef.current;
    // a width no window really has (a browser laying the page out for a moment at 62px while it takes a tall picture, a
    // window caught mid-animation) is passed over, so the picker never redraws itself for a column that isn't there
    const ro = el
      ? new ResizeObserver(([e]) => {
          const w = Math.round(e!.contentRect.width);
          if (w >= 240) setWidth(w);
        })
      : null;
    if (el && ro) ro.observe(el);
    // a draft left in this browser comes back, as long as the account still wears what it wore when the draft began
    try {
      const raw = localStorage.getItem(draftKey(email));
      const draft = raw ? (JSON.parse(raw) as { base: string | null; worn: Worn }) : null;
      if (draft && draft.base === currentImage && draft.worn) {
        // a draft from before 2026-11-28 may wear horns (cat ears now) or antennae (retired)
        const hat = draft.worn.head?.spec.hat;
        if (draft.worn.head && (hat === "horns" || hat === "antennae")) {
          draft.worn.head = { ...draft.worn.head, spec: { ...draft.worn.head.spec, hat: hat === "horns" ? "cat" : null } };
        }
        setTrail({ worn: [{ url: currentImage }, draft.worn], at: 1 });
        if (draft.worn.head?.own) setOwn(draft.worn.head);
      }
    } catch {
      // no storage here (a private window, blocked site data): drafts just don't outlive the page
    }
    return () => {
      live = false;
      ro?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the scenes' chips: on the skin they picked, or each on its own skin for this visit (a cover is the same face every
  // time for a skin, so the row holds still)
  useEffect(() => {
    if (!headsReady) return;
    let live = true;
    const own = (visitSkins.current ??= SCENES.map(skinFor));
    void (async () => {
      const next: HeadSpec[] = [];
      const r = (visitRandom.current ??= (() => {
        const scene = Math.floor(Math.random() * SCENES.length);
        return { scene, skin: skinFor(SCENES[scene]!) };
      })());
      // the whole row from the library, already checked; else from the server in one go; else dealt here
      const lib = await loadLibrary();
      if (lib) {
        const rnd = libraryFace(lib, SCENES[r.scene]!, chosenSkin ?? r.skin, shown);
        const row = SCENES.map((sc, i) => libraryCover(lib, sc, chosenSkin ?? own[i]!));
        if (rnd && row.every(Boolean)) {
          if (live) {
            setRandomCover({ spec: rnd, scene: r.scene });
            setCovers(row as HeadSpec[]);
          }
          return;
        }
      }
      const remote = await dealRemote([
        { scene: SCENES[r.scene]!.id, skin: chosenSkin ?? r.skin },
        ...SCENES.map((sc, i) => ({ scene: sc.id, skin: chosenSkin ?? own[i]!, cover: true })),
      ]);
      if (remote && remote.length === SCENES.length + 1 && remote.every((f) => f.length)) {
        if (live) {
          setRandomCover({ spec: remote[0]![0]!, scene: r.scene });
          setCovers(remote.slice(1).map((f) => f[0]!));
        }
        return;
      }
      const rnd = await dealScene(SCENES[r.scene]!, chosenSkin ?? r.skin);
      if (live) setRandomCover({ spec: rnd, scene: r.scene });
      for (const [i, sc] of SCENES.entries()) next.push(await sceneCover(sc, chosenSkin ?? own[i]!));
      if (live) setCovers(next);
    })();
    return () => {
      live = false;
    };
  }, [headsReady, chosenSkin]);

  // More faces: four more from every scene, filled a column at a time while it's open
  useEffect(() => {
    if (!headsReady || !moreOpen) return;
    let live = true;
    // every column from the library at once; a column it can't fill is asked of the server, filling as it lands, and
    // dealt here if the server can't answer
    const cols: (HeadSpec[] | undefined)[] = SCENES.map(() => undefined);
    setMore([...cols]);
    for (const [i, sc] of SCENES.entries()) {
      void (async () => {
        const lib = await loadLibrary();
        if (lib) {
          const got = [0, 1, 2, 3].map(() => libraryFace(lib, sc, chosenSkin ?? skinFor(sc), shown)).filter((f): f is HeadSpec => Boolean(f));
          if (got.length === 4) {
            cols[i] = got;
            if (live) setMore([...cols]);
            return;
          }
        }
        let col = (await dealRemote([{ scene: sc.id, skin: chosenSkin, n: 4 }]))?.[0];
        if (!col?.length) {
          col = [];
          for (let n = 0; n < 4; n++) col.push(await dealScene(sc, chosenSkin));
        }
        cols[i] = col;
        if (live) setMore([...cols]);
      })();
    }
    return () => {
      live = false;
    };
  }, [headsReady, moreOpen, chosenSkin]);

  // a face a person made themselves says what it's fighting, if anything
  useEffect(() => {
    let live = true;
    setHint(null);
    if (now.head?.own) void hintFor(now.head.spec).then((h) => live && setHint(h));
    return () => {
      live = false;
    };
  }, [now]);

  /** Store a letter look or a face as a picture (a few KB, through the server so it works from any address). */
  async function store(picture: Blob, kind: "letter" | "head"): Promise<string> {
    const res = await fetch(`/api/account/avatar/letter${kind === "head" ? "?kind=head" : ""}`, {
      method: "POST",
      headers: { "Content-Type": picture.type },
      credentials: "include",
      body: picture,
    });
    if (!res.ok) throw new Error(NOT_SAVED);
    return ((await res.json()) as { publicUrl: string }).publicUrl;
  }

  async function wearOnAccount(url: string) {
    const res = await fetch("/api/account/avatar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ image_url: url }),
    });
    if (!res.ok) throw new Error(NOT_SAVED);
    const data = (await res.json()) as { image: string | null; avatarPreset: string };
    setSavedUrl(data.image);
    setPreset(coerceAvatarPreset(data.avatarPreset));
    router.refresh();
  }

  /** Save: the draft on screen becomes the account's picture. A failure keeps the draft, with Save there to try again. */
  /** Save: the draft on screen becomes the account's picture; true once it has. */
  async function save(): Promise<boolean> {
    const w = now;
    setError(null);
    setSaving(true);
    try {
      let url = w.url;
      if (preview) url ??= `preview:${Date.now()}`;
      else if (!url && (w.letter || w.head)) {
        url = w.letter ? await store(await letterPicture(letter!, w.letter.look), "letter") : await store(await headPicture(w.head!.spec), "head");
      }
      if (url && url !== w.url) {
        // keep the picture with its look, so undo and redo come back to it without drawing it again
        const kept = url;
        setTrail((t) => ({ ...t, worn: t.worn.map((x) => (x === w ? { ...x, url: kept } : x)) }));
      }
      if (url && url !== savedUrl) {
        if (preview) setSavedUrl(url);
        else await wearOnAccount(url);
      }
      setSavedOnce(true);
      return true;
    } catch {
      setError(NOT_SAVED);
      return false;
    } finally {
      setSaving(false);
    }
  }

  /** Wear something new: it goes on the trail after where they are (dropping anything ahead), then saves. */
  function wear(w: Worn) {
    setError(null);
    setTrail((t) => ({ worn: [...t.worn.slice(0, t.at + 1), w], at: t.at + 1 }));
  }

  function step(by: number) {
    setError(null);
    setTrail((t) => ({ ...t, at: Math.min(t.worn.length - 1, Math.max(0, t.at + by)) }));
  }

  // a draft: anything on screen that isn't what the account wears
  const dirty = !(now.url !== null && now.url === savedUrl) && !(now.url === null && !now.letter && !now.head && savedUrl === null);
  // the draft lives in this browser as fast as they change it, and goes once it's saved (or back to the saved one)
  useEffect(() => {
    try {
      if (dirty) localStorage.setItem(draftKey(email), JSON.stringify({ base: savedUrl, worn: now }));
      else localStorage.removeItem(draftKey(email));
    } catch {
      // no storage here: the draft only lasts the page
    }
  }, [now, dirty, savedUrl, email]);

  /** Another of whatever they're wearing: a face in its scene, a letter's style; from anything else, a letter. */
  function shuffle() {
    if (now.head?.random) {
      // Random deals from any scene each time
      const scene = Math.floor(Math.random() * SCENES.length);
      void nextFace(SCENES[scene]!, chosenSkin).then((spec) => wear({ url: null, head: { spec, scene, own: false, random: true } }));
    } else if (now.head) {
      const scene = now.head.scene ?? 0;
      void nextFace(SCENES[scene]!, chosenSkin).then((spec) => wear({ url: null, head: { spec, scene, own: false } }));
    } else if (now.letter) {
      const { style, look } = now.letter;
      wear({ url: null, letter: { style, look: dealLetter(LETTER_STYLES[style]!.pack, look) } });
    } else if (letter) {
      const style = Math.floor(Math.random() * LETTER_STYLES.length);
      wear({ url: null, letter: { style, look: dealLetter(LETTER_STYLES[style]!.pack) } });
    }
  }

  // the preview's sample link straight into the maker (?make=<tab>), once there is a face to make from
  const opened = useRef(false);
  useEffect(() => {
    if (!preview || !openOn || opened.current || !headsReady || !randomCover) return;
    opened.current = true;
    if (HEAD_TABS.some((x) => x.id === openOn)) setMakerTab(openOn);
    startMaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, openOn, headsReady, randomCover]);

  /** Open the maker on the face being worn; with none, start from Random's face. */
  function startMaking() {
    if (!now.head) {
      const base = randomCover ?? (covers[0] ? { spec: covers[0], scene: 0 } : null);
      if (!base) return;
      const h: Head = { spec: base.spec, scene: base.scene, own: true };
      setOwn(h);
      wear({ url: null, head: h });
    }
    setMaking(true);
  }

  /** A pick in the maker: the face becomes the person's own; a skin picked here is theirs from now on. */
  function pickInMaker(spec: HeadSpec) {
    if (now.head && spec.skin !== now.head.spec.skin) setChosenSkin(spec.skin);
    const h: Head = { spec, scene: now.head?.scene ?? 0, own: true };
    setOwn(h);
    wear({ url: null, head: h });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) {
      setError("Please choose an image.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      // a GIF that moves goes up as it is, beside its first frame, which the account wears (lib/avatar-moving.ts)
      const facts = file.type === "image/gif" ? gifFacts(new Uint8Array(await file.arrayBuffer())) : null;
      const moving = facts && facts.frames > 1 ? facts : null;
      const refusal = moving ? movingRefusal(file.size, moving) : null;
      if (refusal) throw new Error(refusal);
      const norm = await normalizeCoverImage(file, 800);
      if (!norm) throw new Error("Couldn't read that image.");
      const presignRes = await fetch("/api/account/avatar/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        // each link is signed for exactly this many bytes (BUG-1012)
        body: JSON.stringify(
          moving
            ? { contentType: "image/gif", fileSize: file.size, stillSize: norm.blob.size }
            : { contentType: norm.blob.type, fileSize: norm.blob.size },
        ),
      });
      if (!presignRes.ok) {
        const data = (await presignRes.json().catch(() => null)) as { message?: string } | null;
        throw new Error(data?.message ?? "Upload isn't available right now.");
      }
      const { presignedUrl, publicUrl, moving: movingLink } = (await presignRes.json()) as {
        presignedUrl: string;
        publicUrl: string;
        moving?: { presignedUrl: string };
      };
      if (moving && !movingLink) throw new Error("Upload isn't available right now.");
      const puts = await Promise.all([
        fetch(presignedUrl, { method: "PUT", body: norm.blob, headers: { "Content-Type": norm.blob.type } }),
        ...(movingLink ? [fetch(movingLink.presignedUrl, { method: "PUT", body: file, headers: { "Content-Type": "image/gif" } })] : []),
      ]);
      if (puts.some((r) => !r.ok)) throw new Error("Upload failed, try again.");
      setPhotoUrl(publicUrl);
      wear({ url: publicUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't upload that.");
    } finally {
      setUploading(false);
    }
  }

  const wornName = nameOf(now);
  const photoOn = !now.letter && !now.head && isPhotoUrl(now.url) && now.url === photoUrl;
  const faceOn = Boolean(now.head?.own);
  const randomOn = Boolean(now.head?.random);


  /** What's worn, drawn at `size`; the big one is named for a screen reader, the small ones are its echo. */
  function drawWorn(size: number, label?: string) {
    if (now.head && headsReady) return <HeadDisc spec={now.head.spec} size={size} label={label && wornName ? wornName : undefined} alive />;
    if (now.letter && letter) return <LetterDisc letter={letter} look={now.letter.look} size={size} ready={ready} label={label ? `Your letter, ${letter}` : undefined} />;
    // the big one is the picker's own preview, a featured spot: a GIF moves there
    return <AvatarDisc image={now.url} preset={preset} name={name} email={email} size={size} moving={Boolean(label)} />;
  }

  // the face key's words in every state (and their short forms), so it holds the widest and the row never moves
  const faceStates = [
    <Say key="back" whole="Back to faces" short="Back" />,
    <Say key="make" whole="Make a face" short="Make" />,
    <Say key="own" whole="Edit your face" short="Edit" />,
    <Say key="this" whole="Edit this face" short="Edit" />,
  ];

  return (
    // while the maker is open the picker is all the page shows (the founder, 2026-11-28): data-making hides the account's
    // other settings (settings.module.css .page) and the rest of its own section
    <div ref={rootRef} className={styles.picker} data-making={makerOpen || undefined}>
      {/* where the top would sit unpinned: the pinned top has stuck once it has moved below this */}
      {makerOpen && <span ref={sentinelRef} className={styles.pinMark} aria-hidden="true" />}
      <div ref={pinRef} className={makerOpen ? styles.pinned : undefined} data-stuck={(makerOpen && stuck) || undefined}>
        <div className={styles.head}>
          {drawWorn(narrow ? 112 : 176, "label")}
          <div className={styles.side}>
            {/* both lines always hold their room, so the keys below never move */}
            <span className={styles.wornName}>{wornName ?? " "}</span>
            {/* what's wrong, if anything: a save or an upload that didn't go, or what a face they made is fighting */}
            <span className={styles.hint} role={error ? "alert" : undefined}>{error ?? hint ?? " "}</span>
            {/* one row in every state, Save always at its end (the founder, 2026-11-28: Save was "sometimes not on the top
                action row"): back and on through what they've tried, another, make or edit a face (Back to faces in its
                place while making), and Save. Save is the one key that keeps its word; when the row runs short Shuffle and
                the face key give theirs up (undo and redo have none) */}
            <ActionRow label="Your picture">
              <Button look="line" give="word" round aria-label="Undo" icon={<Glyph name="undo" size={ICON.row} />} disabled={trail.at === 0} onClick={() => step(-1)} />
              <Button
                look="line"
                give="word"
                round
                aria-label="Redo"
                icon={<Glyph name="redo" size={ICON.row} />}
                disabled={trail.at === trail.worn.length - 1}
                onClick={() => step(1)}
              />
              <Button look="line" give="word" icon={<Glyph name="shuffle" size={ICON.row} />} disabled={!ready} onClick={shuffle}>
                <Say whole="Shuffle" />
              </Button>
              {makerOpen ? (
                <Button look="line" give="word" icon={<Glyph name="profile" size={ICON.row} />} onClick={() => setMaking(false)} states={faceStates}>
                  <Say whole="Back to faces" short="Back" />
                </Button>
              ) : (
                <Button look="line" give="word" icon={<Glyph name={now.head ? "edit" : "profile"} size={ICON.row} />} disabled={!headsReady} onClick={startMaking} states={faceStates}>
                  {!now.head ? <Say whole="Make a face" short="Make" /> : <Say whole={now.head.own ? "Edit your face" : "Edit this face"} short="Edit" />}
                </Button>
              )}
              {/* in the maker, Save keeps the face and goes back to faces */}
              <Button
                look="fill"
                give="keep"
                busy={saving}
                disabled={!dirty || saving}
                onClick={() => void save().then((done) => done && makerOpen && setMaking(false))}
                states={[<Say key="save" whole="Save" />, <Say key="saving" whole="Saving" />, <Say key="saved" whole="Saved" />]}
              >
                <Say whole={saving ? "Saving" : dirty || !savedOnce ? "Save" : "Saved"} />
              </Button>
            </ActionRow>
          </div>
        </div>
        {makerOpen && (
          <Segmented value={makerTab} options={HEAD_TABS.map((x) => [x.id, x.label] as [string, string])} onChange={(v) => v && setMakerTab(v)} label="Make your face" fill />
        )}
      </div>

      {makerOpen && now.head ? (
        <HeadMaker cur={now.head.spec} tab={makerTab} onPick={pickInMaker} width={width || 700} />
      ) : (
        <div className={styles.board} style={{ "--choice": `${grid.size}px`, "--cols": grid.cols } as React.CSSProperties}>
          <div className={`${styles.line} ${styles.labels}`}>
            <span className={`${styles.groupLabel} ${styles.labelStart}`}>Faces</span>
            <span className={styles.labelEnd}>
              <Button look="word" trail={<Glyph name={moreOpen ? "chevronUp" : "chevronDown"} size={ICON.small} />} aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)} states={["More faces", "Fewer faces"]}>
                {moreOpen ? "Fewer faces" : "More faces"}
              </Button>
            </span>
          </div>
          <div className={styles.line} role="group" aria-label="Faces">
            <PictureChoice
              disabled={!randomCover}
              onPress={() => randomCover && !randomOn && wear({ url: null, head: { ...randomCover, own: false, random: true } })}
              pressed={randomOn}
              label="Random"
            >
              {randomCover && headsReady ? <HeadDisc spec={randomCover.spec} size={grid.size} /> : <span className={styles.waiting} />}
            </PictureChoice>
            {SCENES.map((sc, i) => {
              const spec = covers[i];
              const on = Boolean(now.head && !now.head.own && !now.head.random && now.head.scene === i);
              return (
                <PictureChoice key={sc.id} disabled={!spec} onPress={() => spec && !on && wear({ url: null, head: { spec, scene: i, own: false } })} pressed={on} label={sc.name}>
                  {spec && headsReady ? <HeadDisc spec={spec} size={grid.size} /> : <span className={styles.waiting} />}
                </PictureChoice>
              );
            })}
            {/* last: the face you made this visit, or the outline of a face to make one */}
            <PictureChoice
              disabled={!headsReady || (!own && !randomCover)}
              onPress={() => (own && !faceOn ? wear({ url: null, head: own }) : startMaking())}
              pressed={faceOn}
              label={own ? "Your face" : "Make your own face"}
              empty={own ? undefined : "profile"}
            >
              {own && <HeadDisc spec={own.spec} size={grid.size} />}
            </PictureChoice>
          </div>
          {moreOpen && (
            // each scene's column in the scene's own column: right under it twelve across; six across, a block for each
            // line of faces, every column named
            <div className={styles.more} role="group" aria-label="More faces">
              {moreLines(grid.cols).map((line, l) => (
                <div key={l} className={styles.line}>
                  {line.map(({ i, col }) => {
                    const sc = SCENES[i]!;
                    return (
                      <div key={sc.id} className={styles.moreCol} style={{ "--col": col } as React.CSSProperties}>
                        {grid.cols !== 12 && (
                          // a word to a line, never broken inside (Hip-hop stays whole)
                          <span className={styles.moreName}>
                            {sc.name.split(" ").map((w) => (
                              <span key={w}>{w}</span>
                            ))}
                          </span>
                        )}
                        {(more[i] ?? [null, null, null, null]).map((spec, n) => (
                          <PictureChoice
                            key={n}
                            disabled={!spec}
                            onPress={() => spec && wear({ url: null, head: { spec, scene: i, own: false } })}
                            pressed={Boolean(spec && now.head?.spec === spec)}
                            label={`${sc.name}, face ${n + 1}`}
                          >
                            {spec && headsReady ? <HeadDisc spec={spec} size={grid.size} /> : <span className={styles.waiting} />}
                          </PictureChoice>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          <div className={`${styles.line} ${styles.labels} ${styles.nextGroup}`}>
            {letter && <span className={`${styles.groupLabel} ${styles.labelLetters}`}>Letters</span>}
            <span className={`${styles.groupLabel} ${styles.labelPhoto}`}>Photo</span>
          </div>
          <div className={styles.line}>
            {letter && (
              <div className={styles.letters} role="group" aria-label="Letters">
                {LETTER_STYLES.map((s, i) => {
                  const on = now.letter?.style === i;
                  return (
                    <PictureChoice key={s.pack} disabled={!ready} onPress={() => !on && wear({ url: null, letter: { style: i, look: s.look } })} pressed={on} label={`Your letter, ${s.name}`}>
                      <LetterDisc letter={letter} look={s.look} size={grid.size} ready={ready} />
                    </PictureChoice>
                  );
                })}
              </div>
            )}
            <div className={styles.photo} role="group" aria-label="Photo">
              <PictureChoice
                disabled={uploading}
                onPress={() => (photoUrl && !photoOn ? wear({ url: photoUrl }) : fileRef.current?.click())}
                pressed={photoOn}
                label={!photoUrl ? "Upload a photo" : photoOn ? "Replace your photo" : "Your photo"}
                empty={photoUrl ? undefined : "upload"}
              >
                {photoUrl && <AvatarDisc image={photoUrl} preset={preset} name={name} email={email} size={grid.size} />}
              </PictureChoice>
            </div>
          </div>
        </div>
      )}


      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e)} />
    </div>
  );
}
