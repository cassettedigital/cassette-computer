"use client";

/**
 * ProfileAvatarPicker: wear your own photo, a face, or your own letter.
 *
 * At rest it is your picture alone, with a pencil over its edge (rising as you point at the picture; always there on a
 * touch screen) that opens the picker (the founder, 2026-12-04: "going to the avatar pulls up a pencil button. That
 * pencil button should pull users into an edit flow"), on the kit's Dialog since round Panes (2026-12-06): the page
 * stays where it was underneath, and Escape or a click outside is Cancel.
 *
 * Open: at the top, what you're wearing, big enough to work on (176, or 112 in a narrow column); its name and a held
 * line for what a face you made is fighting or how an upload is going; undo, redo, Shuffle, Cancel and Save. Under it
 * the three kinds of picture (the founder, 2026-12-04: "upload, character, and letter"), opening on the kind you wear:
 * - Upload: until you have uploaded anything, the kit's empty invite with the one key to upload; after, every photo and
 *   GIF you have uploaded (the founder, 2026-12-06: "it should save ones you're not using anymore"), newest first, to
 *   wear again, and a place at the end to upload another. They're read from your own folder of the store
 *   (GET /api/account/avatar/uploads), where an upload stays when you change picture.
 * - Character: Random first (a face from any scene, Shuffle dealing from any scene), the ten scenes, and your own face
 *   last, an outline of a face until you make one (it opens the maker on the face you wear). More faces opens a column
 *   per scene with four more of each.
 * - Letter: your initial in four styles; Shuffle deals another look in the style you wear.
 * Scenes are lib/avatar-heads/scenes; Shuffle deals another face in the scene you wear. Until you pick a skin in the
 * maker, everything is dealt fresh, skin too, and each scene's chip has its own; once you pick one, every face and
 * every chip wears yours (the founder, 2026-11-27).
 * Your own face opens the maker on whatever face you wear, in the kinds' place, until Back; the top stays in
 * view. Cancel puts back what the account wears and closes the picker; Save wears the new picture and closes it.
 *
 * Nothing reaches the account until Save (the founder, 2026-11-27: "Can't a save wait until you've literally hit save
 * on the image?"; it replaces 11-25's save-every-pick, which saved a picture on nearly every shuffle and ran into the
 * picture limit). Until then the pick is a draft kept in this browser, updated as fast as they shuffle, so leaving the
 * page, closing the lid or a sleeping computer loses nothing: the draft comes back when they press the pencil, with Save
 * waiting, as long as the account still wears what it wore when the draft began. The page itself always opens on the
 * picture the account wears, the picker shut (the founder, 2026-12-06: "I thought we were only going to show these
 * 'edit panes' for the avatar when you clicked an edit button?"). Save draws a letter or a face once as a plain picture and
 * wears it: a URL in users.image, the field an uploaded photo uses, so it renders on every surface with no
 * avatar-aware code and syncs to the phones on the next GET /api/sync/account. A save that fails says so in plain
 * words and keeps the draft, with Save still there to try again. The old Y2K stickers are no longer offered (the
 * founder, 2026-11-27); anyone already wearing one keeps it, named as before, until they change it.
 */

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ActionRow, Button, Dialog, EmptyInvite, Glyph, ICON, Note, PictureBusy, PictureChoice, Say, Segmented } from "@discovery/cassette-kit";
import { AvatarDisc } from "@/app/components/AvatarDisc";
import { coerceAvatarPreset, type AvatarPresetId } from "@/lib/avatar";
import { normalizeCoverImage } from "@/lib/library-cover";
import { MOVING_LIMITS, fitsAsIs, gifFacts, movingOf, type GifFacts } from "@/lib/avatar-moving";
import { joinUploads, type PastUpload } from "@/lib/avatar-uploads";
import { describeTries, pickedFileWays, readInTurn } from "@/lib/read-picked-file";
import { reportWebError } from "@/lib/diagnostics/web-report";
import { putSignedUpload } from "@/lib/signed-upload";
import { isDefaultFaceUrl, isHeadUrl, isLetterUrl, isStickerUrl, stickerName } from "@/lib/avatar-stickers";
import { initialOf, letterPicture, type LetterLook } from "@/lib/avatar-letters/draw";
import { loadLetterFaces } from "@/lib/avatar-letters/faces";
import { LETTER_STYLES, LetterDisc, dealLetter } from "./LetterStickers";
import { headEngine } from "@/lib/avatar-heads/engine";
import { HEAD_TABS, headPicture, hintFor, type HeadSpec } from "@/lib/avatar-heads/heads";
import { SCENES, dealScene, sceneCover, skinFor, type Scene } from "@/lib/avatar-heads/scenes";
import { libraryCover, libraryFace, loadLibrary } from "@/lib/avatar-heads/library";
import { HeadDisc, HeadMaker } from "./HeadMaker";
import { leaveNow } from "./picker-leave";
import { saveRequest } from "./picker-save";
import styles from "./ProfileAvatarPicker.module.css";

const NOT_SAVED = "Your picture didn't save. Try again in a moment.";
const DIDNT_UPLOAD = "Your picture didn't upload. Check your connection and try again.";
const COULDNT_OPEN = "Couldn't open that file.";
const SHRINK_LATE = "Making that GIF smaller took too long. Try a shorter one.";
/**
 * How long each way of reading a picked file gets, and making a GIF smaller. The founder's Safari never answered the
 * first way of reading a 700 KB GIF (2026-12-06, BUG-1295), and with no limit the picker said "Uploading…" for good.
 */
const READ_LIMIT = 6_000;
const SHRINK_LIMIT = 120_000;
/** Where this browser keeps the draft, one per account. */
const draftKey = (email: string) => `cassette.avatar-draft:${email}`;

/**
 * An upload's steps, as a problem report names them. A GIF that never went up left nothing behind to say where it
 * stopped (the founder, 2026-12-06: "Uploading gifs is still not working", with nothing in the store and no request for
 * a link in the logs), so every upload that ends without its picture now files a report saying which step it reached,
 * and one still under way when the page went (a browser that ran out of room for a big GIF reloads the page) is
 * reported the next time the page opens, from the step this browser noted as it went.
 */
type UploadStep = "reading the file" | "making the GIF smaller" | "making its still" | "asking for a link" | "sending it";
const UPLOAD_NOTE = "cassette.avatar-upload";
/** What the file was, for the report: its type and size, and a GIF's frames. */
function fileFacts(file: File, facts: GifFacts | null, shrunk: Blob | null): string {
  const mb = (n: number) => `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return [
    file.type || "no type",
    mb(file.size),
    facts ? `${facts.frames} frames at ${facts.width}x${facts.height}` : null,
    shrunk ? `made ${mb(shrunk.size)}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
/** A step that answers within `ms`, or fails with words. */
function inTime<T>(work: Promise<T>, ms: number, say: string): Promise<T> {
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error(say)), ms);
    work.then(
      (v) => {
        clearTimeout(late);
        done(v);
      },
      (e) => {
        clearTimeout(late);
        fail(e);
      },
    );
  });
}
/** Below this column width the preview steps down to 112, and the picture sits over its keys. */
const NARROW_PX = 520;
/**
 * Every choice the same size, on one grid, so faces, letters, the photo and More faces line up (2026-11-27): twelve
 * across where twelve fit at 48 or more, otherwise two whole lines of six; as big as the line lets them be, at most 72,
 * and on a narrow phone's dialog smaller than 40 before they'd spill out of it (round Panes' build, review 1: 32 at least).
 */
function choiceGrid(width: number): { cols: 12 | 6; size: number; gap: 12 | 8 } {
  const fit = (cols: number, gap: number) => Math.floor((width - (cols - 1) * gap) / cols);
  const cols = fit(12, 12) >= 48 ? 12 : 6;
  // the dialog on a phone holds six faces only a step closer together (round Panes): the gap steps down before a face
  const gap = fit(cols, 12) >= 44 ? 12 : 8;
  return { cols, gap, size: Math.max(32, Math.min(72, fit(cols, gap))) };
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

/** The three kinds of picture, as the picker names them. */
type Kind = "upload" | "character" | "letter";
const KINDS: [Kind, string][] = [
  ["upload", "Upload"],
  ["character", "Character"],
  ["letter", "Letter"],
];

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

/** The kind a worn picture is, for the picker to open on: an old sticker or a preset opens on Character. */
function kindOf(w: Worn): Kind {
  if (w.letter || (w.url && isLetterUrl(w.url))) return "letter";
  if (!w.head && isPhotoUrl(w.url)) return "upload";
  return "character";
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
  return movingOf(w.url) ? "Your GIF" : "Your photo";
}

export function ProfileAvatarPicker({
  currentImage,
  currentPreset,
  name,
  email,
  preview = false,
  openOn,
  start,
}: {
  currentImage: string | null;
  currentPreset: string;
  name: string | null;
  email: string;
  /** a dev-server preview: everything works but nothing is saved */
  preview?: boolean;
  /** the preview only: open the maker on this tab once faces are ready (a sample link straight into the maker) */
  openOn?: string | null;
  /** the preview only: open on one of its states, for a picture of each (proto/account-panes) */
  start?: { kind?: Kind; going?: { phase: "ready" | "shrink" | "upload"; done: number | null }; error?: string; uploads?: PastUpload[] };
}) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preset, setPreset] = useState<AvatarPresetId>(coerceAvatarPreset(currentPreset));
  // what an upload is doing, drawn over the picture itself and said in the picker's line, so a long one never looks
  // like nothing happening: getting it ready, making a GIF smaller, then sending it, with how much of it has gone
  const [going, setGoing] = useState<{ phase: "ready" | "shrink" | "upload"; done: number | null } | null>(preview ? (start?.going ?? null) : null);
  // the file they picked, drawn from their own computer at once while it goes up (`pending`), and after (`local`, for
  // the address it went up to) while the picture server makes its sizes, so the picture never blinks out between
  const [pending, setPending] = useState<string | null>(null);
  const [local, setLocal] = useState<{ url: string; src: string } | null>(null);
  // the still of each upload made this visit, from their own computer, for its tile while the picture server makes sizes
  const [stills, setStills] = useState<Record<string, string>>({});
  const files = useRef<string[]>([]);
  useEffect(() => () => files.current.forEach((src) => URL.revokeObjectURL(src)), []);
  const [error, setError] = useState<string | null>(preview ? (start?.error ?? null) : null);
  const [ready, setReady] = useState(false);
  const [headsReady, setHeadsReady] = useState(false);
  const [width, setWidth] = useState(0);
  // open, the picker is the dialog's width; at rest, the page column's (round Panes)
  const [boxWidth, setBoxWidth] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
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
  // their uploads, newest first, once read (null until then): with the photo the account wears first when it isn't one
  // of them (a photo from their Google sign-in, say), and each new one put first as it goes up
  const [uploads, setUploads] = useState<PastUpload[] | null>(null);
  const [own, setOwn] = useState<Head | null>(null);
  // a draft found in this browser, held until the pencil opens the picker on it
  const draft = useRef<Worn | null>(null);
  const [trail, setTrail] = useState<{ worn: Worn[]; at: number }>({ worn: [{ url: currentImage }], at: 0 });
  // what the account really wears; anything else on screen is a draft until Save
  const [savedUrl, setSavedUrl] = useState<string | null>(currentImage);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  // the picker open (else the picture alone, with its pencil), and the kind of picture it shows
  const [editing, setEditing] = useState(preview && !!start);
  const [kind, setKind] = useState<Kind>(() => (preview && start?.kind) || kindOf({ url: currentImage }));
  const across = editing && boxWidth > 0 ? boxWidth : width;
  const narrow = across > 0 && across < NARROW_PX;
  const grid = choiceGrid(across || 700);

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
    // a draft left in this browser is kept for the pencil, as long as the account still wears what it wore when the draft
    // began; the page opens on what the account wears, the picker shut
    try {
      const raw = localStorage.getItem(draftKey(email));
      const kept = raw ? (JSON.parse(raw) as { base: string | null; worn: Worn }) : null;
      if (kept && kept.base === currentImage && kept.worn) {
        // a draft from before 2026-11-28 may wear horns (cat ears now) or antennae (retired)
        const hat = kept.worn.head?.spec.hat;
        if (kept.worn.head && (hat === "horns" || hat === "antennae")) {
          kept.worn.head = { ...kept.worn.head, spec: { ...kept.worn.head.spec, hat: hat === "horns" ? "cat" : null } };
        }
        draft.current = kept.worn;
      }
    } catch {
      // no storage here (a private window, blocked site data): drafts just don't outlive the page
    }
    // an upload still under way when the page last went: say so, from the step it had reached
    try {
      const left = localStorage.getItem(UPLOAD_NOTE);
      if (left) {
        localStorage.removeItem(UPLOAD_NOTE);
        const { step, facts } = JSON.parse(left) as { step: UploadStep; facts: string };
        reportWebError(new Error(`Account picture upload: the page went while ${step} (${facts})`), { source: "avatar-upload" });
      }
    } catch {
      // nothing to say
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
    // with a time limit, as each of Save's requests (picker-save.ts): past it, "didn't save", and Cancel works again
    const res = await saveRequest(`/api/account/avatar/letter${kind === "head" ? "?kind=head" : ""}`, {
      method: "POST",
      headers: { "Content-Type": picture.type },
      body: picture,
    });
    if (!res.ok) throw new Error(NOT_SAVED);
    return ((await res.json()) as { publicUrl: string }).publicUrl;
  }

  async function wearOnAccount(url: string) {
    const res = await saveRequest("/api/account/avatar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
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
  // the draft lives in this browser as fast as they change it, and goes once it's saved (or back to the saved one); one
  // found when the page opened stays until the pencil takes it up
  useEffect(() => {
    try {
      if (dirty) localStorage.setItem(draftKey(email), JSON.stringify({ base: savedUrl, worn: now }));
      else if (!draft.current) localStorage.removeItem(draftKey(email));
    } catch {
      // no storage here: the draft only lasts the page
    }
  }, [now, dirty, savedUrl, email]);

  // their uploads, read once the picker first opens (in a preview there are none to read)
  useEffect(() => {
    if (!editing || uploads !== null) return;
    let live = true;
    // the upload on screen (a kept draft's) and the one the account wears, first, whether or not the store lists them
    const wearing = [now.letter || now.head ? null : now.url, savedUrl].filter(isPhotoUrl).map((url) => ({ url, moving: Boolean(movingOf(url)) }));
    if (preview) {
      setUploads(joinUploads([...wearing, ...(start?.uploads ?? [])]));
      return;
    }
    void fetch("/api/account/avatar/uploads", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<{ uploads: PastUpload[] }>) : { uploads: [] }))
      .catch(() => ({ uploads: [] as PastUpload[] }))
      .then(({ uploads: found }) => {
        if (!live) return;
        // anything uploaded while they were being read stays at the front
        setUploads((already) => joinUploads([...(already ?? []), ...wearing, ...found]));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  /**
   * Another of the kind they're on: in Character a face in the scene they wear (from any scene on Random, or from
   * anything that isn't a face); in Letter a look in the style they wear, or any style.
   */
  function shuffle() {
    if (kind === "letter") {
      if (now.letter) {
        const { style, look } = now.letter;
        wear({ url: null, letter: { style, look: dealLetter(LETTER_STYLES[style]!.pack, look) } });
      } else if (letter) {
        const style = Math.floor(Math.random() * LETTER_STYLES.length);
        wear({ url: null, letter: { style, look: dealLetter(LETTER_STYLES[style]!.pack) } });
      }
      return;
    }
    if (kind === "upload") return;
    if (now.head?.random || !now.head) {
      // Random deals from any scene each time
      const scene = Math.floor(Math.random() * SCENES.length);
      void nextFace(SCENES[scene]!, chosenSkin).then((spec) => wear({ url: null, head: { spec, scene, own: false, random: true } }));
    } else {
      const scene = now.head.scene ?? 0;
      void nextFace(SCENES[scene]!, chosenSkin).then((spec) => wear({ url: null, head: { spec, scene, own: false } }));
    }
  }

  /** The pencil: the picker opens on the kind they wear, or on a draft this browser kept, with Save waiting. */
  function openPicker() {
    setError(null);
    const kept = draft.current;
    draft.current = null;
    if (kept) {
      setTrail({ worn: [{ url: savedUrl }, kept], at: 1 });
      if (kept.head?.own) setOwn(kept.head);
    }
    setKind(kindOf(kept ?? now));
    setEditing(true);
  }

  // the dialog's width, while it's open (the dialog draws what it holds only then)
  useEffect(() => {
    const el = boxRef.current;
    if (!editing || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e!.contentRect.width);
      if (w >= 240) setBoxWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [editing]);

  // open, the first thing in hand is the kind you wear on the switch, not the first key the dialog finds (Cancel, when
  // Undo, Redo and Shuffle are off): the dialog opens it first (its own effect, a child's, runs before this one), then
  // this moves the focus (the navigator, round Panes 2026-12-06)
  useEffect(() => {
    if (!editing) return;
    boxRef.current?.querySelector<HTMLElement>('[role="radiogroup"][aria-label="Kind of picture"] [aria-checked="true"]')?.focus();
  }, [editing]);

  /** Back to the picture alone (once Save has worn the new one). */
  function closePicker() {
    setMaking(false);
    setMoreOpen(false);
    setEditing(false);
  }

  // leaving, by the key, Escape or a press outside, all by one rule (picker-leave.ts, round Panes' build review 1)
  const leave = leaveNow({ making: makerOpen, busy: going !== null || saving });
  function leaveBy() {
    if (leave === "back") setMaking(false);
    else if (leave === "cancel") cancel();
  }

  /** Cancel: what the account wears goes back on (with its look, when it was made this visit), and the picker closes. */
  function cancel() {
    setError(null);
    const kept = trail.worn.find((w) => w.url === savedUrl) ?? { url: savedUrl };
    setTrail({ worn: [kept], at: 0 });
    closePicker();
  }

  // the preview's sample link straight into the maker (?make=<tab>), once there is a face to make from
  const opened = useRef(false);
  useEffect(() => {
    if (!preview || !openOn || opened.current || !headsReady || !randomCover) return;
    opened.current = true;
    if (HEAD_TABS.some((x) => x.id === openOn)) setMakerTab(openOn);
    setKind("character");
    setEditing(true);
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
    const input = e.target;
    const file = input.files?.[0];
    // the box holds the file until the upload is over (emptied at the end, so the same file can be picked again):
    // emptied at once, a browser could let go of the file before it was read
    if (!file) return;
    setError(null);
    // a photo picked from the maker leaves it: the maker is for a face
    setMaking(false);
    // the picture they picked, on screen at once with the busy mark over it (the founder, 2026-12-04: "Pull in a
    // still/preview asap, and then put a spinner on top of it")
    const src = URL.createObjectURL(file);
    files.current.push(src);
    setPending(src);
    setGoing({ phase: "ready", done: null });
    // which step it's on, and what the file is, for a report if it ends without its picture; noted in this browser too,
    // in case the page itself goes
    let at: UploadStep = "reading the file";
    let facts: GifFacts | null = null;
    let gif: Blob | null = null;
    // what the rest is made from: the page's own copy of the file once it is read
    let source: Blob = file;
    // what the big one shows of it
    let shown = src;
    // what each way of reading did, when the first didn't read it
    let read = "";
    const told = () => [fileFacts(file, facts, gif !== source ? gif : null), read].filter(Boolean).join("; ");
    const reached = (step: UploadStep) => {
      at = step;
      try {
        localStorage.setItem(UPLOAD_NOTE, JSON.stringify({ step, facts: told() }));
      } catch {
        // no storage here: a page that goes says nothing
      }
    };
    reached("reading the file");
    try {
      // a GIF is known by its bytes, whatever the browser calls it; each way of reading them is given a time limit and
      // the next tried, since the founder's Safari never answered the first (BUG-1295)
      let bytes: Uint8Array | null = null;
      if (file.size <= MOVING_LIMITS.readable) {
        const got = await readInTurn(pickedFileWays(file), READ_LIMIT);
        if (got.tries.length > 1) read = describeTries(got.tries);
        if (!got.bytes) throw new Error(COULDNT_OPEN);
        bytes = got.bytes;
        source = new Blob([bytes as BlobPart], { type: file.type });
        // that browser drew nothing of the file either, so the big one shows the copy instead
        if (got.tries.length > 1) {
          shown = URL.createObjectURL(source);
          files.current.push(shown);
          setPending(shown);
        }
        reached("reading the file");
      }
      facts = bytes ? gifFacts(bytes) : null;
      if (!file.type.startsWith("image/") && !facts) throw new Error("Please choose an image.");
      // a GIF that moves goes up beside its first frame, which the account wears (lib/avatar-moving.ts); one over the
      // limits is shrunk to fit first, never turned away
      const moving = facts && facts.frames > 1 ? facts : null;
      if (moving && bytes) {
        if (fitsAsIs(file.size, moving)) gif = source;
        else {
          reached("making the GIF smaller");
          setGoing({ phase: "shrink", done: null });
          const { shrinkGif } = await import("@/lib/avatar-gif-shrink");
          const made = await inTime(shrinkGif(bytes, moving), SHRINK_LIMIT, SHRINK_LATE).catch((err: unknown) =>
            err instanceof Error && err.message === SHRINK_LATE ? SHRINK_LATE : null,
          );
          if (made === SHRINK_LATE) throw new Error(SHRINK_LATE);
          gif = made;
          if (!gif) throw new Error("That GIF is too long to use. Try a shorter one.");
          setGoing({ phase: "ready", done: null });
        }
      } else if (file.type === "image/gif" && !bytes) {
        throw new Error(`That GIF is over ${MOVING_LIMITS.readable / (1024 * 1024)} MB. Try a shorter one.`);
      }
      // the still the account wears, drawn by the browser from the file; it had no time limit, so a browser that never
      // finished drawing a big GIF left the picker saying "Uploading…" for good
      reached("making its still");
      const norm = await inTime(normalizeCoverImage(source, 800), 30_000, "Couldn't read that image.");
      if (!norm) throw new Error("Couldn't read that image.");
      reached("asking for a link");
      const presignRes = await fetch("/api/account/avatar/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        // each link is signed for exactly this many bytes (BUG-1012)
        body: JSON.stringify(
          gif
            ? { contentType: "image/gif", fileSize: gif.size, stillSize: norm.blob.size }
            : { contentType: norm.blob.type, fileSize: norm.blob.size },
        ),
        signal: AbortSignal.timeout(30_000),
      }).catch(() => null);
      if (!presignRes) throw new Error(DIDNT_UPLOAD);
      if (!presignRes.ok) {
        const data = (await presignRes.json().catch(() => null)) as { message?: string } | null;
        throw new Error(data?.message ?? "Upload isn't available right now.");
      }
      const { presignedUrl, publicUrl, moving: movingLink } = (await presignRes.json()) as {
        presignedUrl: string;
        publicUrl: string;
        moving?: { presignedUrl: string };
      };
      if (gif && !movingLink) throw new Error("Upload isn't available right now.");
      // how much of both has gone, for the ring over the picture
      const sent = [0, 0];
      const total = norm.blob.size + (gif?.size ?? 0);
      const heard = (i: number) => (bytes: number) => {
        sent[i] = bytes;
        setGoing({ phase: "upload", done: (sent[0]! + sent[1]!) / total });
      };
      reached("sending it");
      setGoing({ phase: "upload", done: 0 });
      // through the computer app's own server when it's the app's window, which the store won't let in (BUG-1075)
      const puts = await Promise.all([
        putSignedUpload(presignedUrl, norm.blob, norm.blob.type, heard(0)),
        ...(gif && movingLink ? [putSignedUpload(movingLink.presignedUrl, gif, "image/gif", heard(1))] : []),
      ]);
      if (puts.some((ok) => !ok)) throw new Error(DIDNT_UPLOAD);
      // it went, but only by another way of reading: said once, so the next fix knows which way that browser answers
      if (read) reportWebError(new Error(`Account picture upload went by another way of reading: ${told()}`), { source: "avatar-upload" });
      setLocal({ url: publicUrl, src: shown });
      const still = URL.createObjectURL(norm.blob);
      files.current.push(still);
      setStills((s) => ({ ...s, [publicUrl]: still }));
      setUploads((u) => joinUploads([{ url: publicUrl, moving: Boolean(gif) }, ...(u ?? [])]));
      wear({ url: publicUrl });
    } catch (err) {
      const said = err instanceof Error ? err.message : "Couldn't upload that.";
      setError(said);
      reportWebError(new Error(`Account picture upload stopped while ${at}: ${said} (${told()})`), { source: "avatar-upload" });
    } finally {
      try {
        localStorage.removeItem(UPLOAD_NOTE);
      } catch {
        // nothing noted
      }
      input.value = "";
      setPending(null);
      setGoing(null);
    }
  }

  // while a picture they picked goes up, it's the one on screen
  const wornName = pending ? "Your photo" : nameOf(now);
  // the upload worn now, if one is
  const uploadOn = !now.letter && !now.head && isPhotoUrl(now.url) ? now.url : null;
  const faceOn = Boolean(now.head?.own);
  const randomOn = Boolean(now.head?.random);


  /** What's worn, drawn at `size`; the big one is named for a screen reader, the small ones are its echo. */
  function drawWorn(size: number, label?: string) {
    // the big one shows the file they picked, from their own computer, while it goes up and just after
    const own = label ? (pending ?? (local && !now.letter && !now.head && now.url === local.url ? local.src : null)) : null;
    if (own) {
      return (
        <span className={styles.own} style={{ "--own": `${size}px` } as CSSProperties}>
          {/* the person's own file, before it is saved: not a stored picture yet, so not on the ladder */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={own} alt={wornName ?? ""} />
        </span>
      );
    }
    if (now.head && headsReady) return <HeadDisc spec={now.head.spec} size={size} label={label && wornName ? wornName : undefined} alive />;
    if (now.letter && letter) return <LetterDisc letter={letter} look={now.letter.look} size={size} ready={ready} label={label ? `Your letter, ${letter}` : undefined} />;
    // the big one is the picker's own preview, a featured spot: a GIF moves there
    return <AvatarDisc image={now.url} preset={preset} name={name} email={email} size={size} moving={Boolean(label)} />;
  }

  // the leave key's words in both its states, so it holds the wider and the row never moves: Back (to the faces) while
  // making a face, Cancel otherwise, near enough one width that neither looks padded
  const leaveStates = [<Say key="back" whole="Back" />, <Say key="cancel" whole="Cancel" />];

  return (
    // open, the picker is a dialog over the page, so while a face is being made it is all there is to scroll (the founder,
    // 2026-11-28: should you "even be able to scroll through all of the miscellaneous other account stuff??")
    <div ref={rootRef} className={styles.picker} data-find="picture">
      {/* at rest: the picture alone, with a pencil over its edge that opens the picker (the founder, 2026-12-04: "going to
          the avatar pulls up a pencil button. That pencil button should pull users into an edit flow"); it stays under
          the open dialog, the picture the account wears */}
      <span className={styles.worn}>
        {editing ? <AvatarDisc image={savedUrl} preset={preset} name={name} email={email} size={width > 0 && width < NARROW_PX ? 112 : 176} /> : drawWorn(narrow ? 112 : 176, "label")}
        <span className={styles.pencil}>
          <Button look="glass" round aria-label="Change your picture" title="Change your picture" icon={<Glyph name="edit" size={ICON.row} />} onClick={openPicker} />
        </span>
      </span>
      <Dialog open={editing} onClose={leaveBy} title="Your picture" width={640}>
        <div ref={boxRef} className={styles.box} data-making={makerOpen || undefined}>
          {/* where the top would sit unpinned: the pinned top has stuck once it has moved below this */}
          {makerOpen && <span ref={sentinelRef} className={styles.pinMark} aria-hidden="true" />}
          <div ref={pinRef} className={`${styles.top} ${makerOpen ? styles.pinned : ""}`} data-stuck={(makerOpen && stuck) || undefined}>
            <div className={styles.head}>
              <span className={styles.worn}>
                {drawWorn(narrow ? 112 : 176, "label")}
                {going && <PictureBusy done={going.phase === "upload" ? going.done : null} label={going.phase === "shrink" ? "Making your GIF smaller" : "Uploading your picture"} />}
              </span>
              <div className={styles.side}>
                {/* both lines always hold their room, so the keys below never move */}
                <span className={styles.wornName}>{wornName ?? " "}</span>
                {/* what's wrong, if anything: a save or an upload that didn't go (in the kit's danger ink, so it's seen), what
                    an upload is doing while it goes, or what a face they made is fighting */}
                <span className={styles.hint}>
                  <Note as="span" tone={error ? "danger" : undefined} live>
                    {error ??
                      (going?.phase === "shrink" ? (
                        "Making your GIF smaller…"
                      ) : going ? (
                        <>
                          Uploading…{going.done !== null && <span aria-hidden="true"> {Math.round(going.done * 100)}%</span>}
                        </>
                      ) : null) ??
                      hint ??
                      " "}
                  </Note>
                </span>
                {/* one row in every state, Save always at its end (the founder, 2026-11-28: Save was "sometimes not on the top
                    action row"): back and on through what they've tried, another of the kind they're on, Cancel (Back in its
                    place while making a face), and Save, which keeps the picture and closes the picker. Making a face
                    and uploading a photo are in their kinds below, so the row stays short (the founder, 2026-12-04: "that's
                    an awkwardly long row of buttons"). Save is the one key that keeps its word; when the row runs short
                    Shuffle and Cancel give theirs up (undo and redo have none) */}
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
                  <Button look="line" give="word" icon={<Glyph name="shuffle" size={ICON.row} />} disabled={kind === "upload" || (kind === "letter" ? !ready : !headsReady)} onClick={shuffle}>
                    <Say whole="Shuffle" />
                  </Button>
                  {leave === "back" ? (
                    <Button look="line" give="word" icon={<Glyph name="profile" size={ICON.row} />} onClick={leaveBy} states={leaveStates}>
                      <Say whole="Back" />
                    </Button>
                  ) : (
                    <Button look="line" give="word" icon={<Glyph name="close" size={ICON.row} />} disabled={leave === "wait"} onClick={leaveBy} states={leaveStates}>
                      <Say whole="Cancel" />
                    </Button>
                  )}
                  <Button
                    look="fill"
                    give="keep"
                    busy={saving}
                    disabled={!dirty || saving}
                    onClick={() => void save().then((done) => done && closePicker())}
                    states={[<Say key="save" whole="Save" />, <Say key="saving" whole="Saving" />, <Say key="saved" whole="Saved" />]}
                  >
                    <Say whole={saving ? "Saving" : dirty || !savedOnce ? "Save" : "Saved"} />
                  </Button>
                </ActionRow>
              </div>
            </div>
            {makerOpen ? (
              <Segmented value={makerTab} options={HEAD_TABS.map((x) => [x.id, x.label] as [string, string])} onChange={(v) => v && setMakerTab(v)} label="Make your face" fill />
            ) : (
              // the three kinds of picture (the founder, 2026-12-04: "upload, character, and letter"), opening on the kind
              // they wear
              <Segmented value={kind} options={KINDS} onChange={(v) => v && setKind(v as Kind)} label="Kind of picture" fill />
            )}
          </div>

          {/* the maker sized from the dialog's own width, as the choices are, never the page column behind it (review 1) */}
          {makerOpen && now.head ? (
            <HeadMaker cur={now.head.spec} tab={makerTab} onPick={pickInMaker} width={across || 700} />
          ) : (
            <div className={styles.board} style={{ "--choice": `${grid.size}px`, "--cols": grid.cols, "--choice-gap": `${grid.gap}px` } as React.CSSProperties}>
              {kind === "upload" &&
                (uploads?.length === 0 && !going ? (
                  // nothing uploaded yet: the kit's empty invite, with the one key (the founder, 2026-12-06: "The 'upload'
                  // page should look and feel more like an empty state until you've uploaded one")
                  <EmptyInvite head="Wear your own picture" next={{ line: "A photo, or a GIF that moves on your profile.", action: { label: "Upload", onPress: () => fileRef.current?.click() } }} />
                ) : (
                  // every upload, newest first, to wear again (a GIF holds still here and moves on the picture above), then
                  // a place to upload another
                  <div className={styles.line} role="group" aria-label="Your uploads">
                    {(uploads ?? []).map((u) => (
                      <PictureChoice key={u.url} disabled={going !== null} onPress={() => uploadOn !== u.url && wear({ url: u.url })} pressed={uploadOn === u.url} label={u.moving ? "Your GIF" : "Your photo"}>
                        {stills[u.url] ? (
                          <span className={styles.own} style={{ "--own": `${grid.size}px` } as CSSProperties}>
                            {/* the still of an upload made this visit, from their own computer: not on the ladder yet */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={stills[u.url]} alt="" />
                          </span>
                        ) : (
                          <AvatarDisc image={u.url} preset={preset} name={name} email={email} size={grid.size} />
                        )}
                      </PictureChoice>
                    ))}
                    {uploads === null && <span className={styles.waiting} />}
                    <PictureChoice disabled={going !== null} onPress={() => fileRef.current?.click()} pressed={false} label="Upload a photo or GIF" empty="upload" />
                  </div>
                ))}
              {kind === "character" && (
                <>
                  <div className={`${styles.line} ${styles.labels}`}>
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
                    {/* last: the face you made this visit, or the outline of a face to make one (from the face you wear) */}
                    <PictureChoice
                      disabled={!headsReady || (!own && !randomCover)}
                      onPress={() => (own && !faceOn ? wear({ url: null, head: own }) : startMaking())}
                      pressed={faceOn}
                      label={own ? (faceOn ? "Edit your face" : "Your face") : "Make your own face"}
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
                </>
              )}
              {kind === "letter" && letter && (
                <div className={styles.line} role="group" aria-label="Letters">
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
            </div>
          )}
        </div>
      </Dialog>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e)} />
    </div>
  );
}
