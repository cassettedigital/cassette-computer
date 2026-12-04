/**
 * Who is in, and the face on the masthead's account key, from the first frame (the founder, 2026-11-30: "the avatar
 * icon loads before the actual avatar image. Why?", then "Fix both", then "fix the first page after sign-in too").
 *
 * A page is built once for everyone, so its first frame can't know who is reading it. The key drew the empty face
 * until the session answered, and only then asked for the photo. Now this browser keeps whether it was in ("cs-who")
 * and the face the key last drew ("cs-face"): the photo's address exactly as the key's picture loaded it (an address
 * the image ladder made, never one built here), or the person's initial. Before the first paint the root layout's
 * script (WHO_PAINT) puts them on <html>: data-who, and while it says "in", data-face with --who-face or
 * --who-initial, which the key's empty face draws (masthead.module.css). Once the session answers, the Masthead keeps
 * them true: the same face, a new picture, or none for someone signed out. Signing out forgets the face, and a browser
 * that isn't "in" never draws one.
 *
 * Signing in hands the first page the same two things (BUG-1239): the sign-in's own response, on the server, sets a
 * short-lived cookie ("cs-signed-in", lib/sign-in-handoff.ts) whose value is the face, and WHO_PAINT reads it before
 * anything this browser kept, keeps it, and clears it. It's set only once a sign-in has succeeded (lib/auth.ts
 * afterSignIn), whichever way: Google's return, the email form, an invite, a confirmed address.
 *
 * No React and no database: the layout, the Masthead, the sign-out and the sign-in's response all use it.
 */

import { aspectOf, pickRung } from "@discovery/cassette-kit/images";
import { resolveAvatar } from "./avatar";
import { ladderSrc } from "./images/picture";

export const FACE_KEY = "cs-face";

/** The sign-in's hand-off to the first page: set by the server when a sign-in succeeds, read and cleared by WHO_PAINT. */
export const SIGNED_IN_COOKIE = "cs-signed-in";
/** Long enough for any sign-in's way back to its first page; one that never arrives leaves nothing behind for long. */
export const SIGNED_IN_MAX_AGE = 300;
/** What the cookie says for someone with no face this can keep. */
const NO_FACE = "-";

/** A photo's address as the browser loaded it: https, and nothing that could close a CSS url(). */
const PHOTO = /^https:\/\/[^\s"'()\\<>]+$/;
/** An initial: one letter, and nothing that could close a CSS string. */
const INITIAL = /^[^\s"'\\<>]$/;
const HANDED = new RegExp(`(?:^|;\\s*)${SIGNED_IN_COOKIE}=([^;]*)`);

export type SeenFace = { photo: string } | { initial: string };

/** What is kept for a face, or null for one that can't be kept (another scheme, a stray quote). */
export function faceValue(face: SeenFace): string | null {
  if ("photo" in face) return PHOTO.test(face.photo) ? `p:${face.photo}` : null;
  return INITIAL.test(face.initial) ? `i:${face.initial}` : null;
}

/** The letter the key shows for someone with no picture: their name's first, else their address's. */
export function initialOf(name?: string | null, email?: string | null): string {
  return (name?.trim() || email?.trim() || "?").charAt(0).toUpperCase();
}

/**
 * The face the key will draw for someone just signed in, worked out on the server: their picture at the size the key's
 * <Picture> picks on a sharp screen (30 across, through the image ladder's own helpers), else their initial.
 */
export function signedInFace(person: { name?: string | null; email?: string | null; image?: string | null }): SeenFace {
  const avatar = resolveAvatar(person.image, null);
  if (avatar.kind === "photo") {
    const rung = pickRung({ w: 30, h: 30, scale: 2, aspect: aspectOf({ kind: "avatar" }), fit: "cover" });
    const photo = ladderSrc(avatar.url, rung, "avatar");
    if (photo) return { photo };
  }
  return { initial: initialOf(person.name, person.email) };
}

/** The hand-off cookie's value for someone just signed in: their face as it's kept, or "-" when none can be. */
export function signedInValue(person: { name?: string | null; email?: string | null; image?: string | null }): string {
  return faceValue(signedInFace(person)) ?? NO_FACE;
}

/** Puts a kept face on <html> (WHO_PAINT's half, for a page already drawn), or takes it off for null. */
function paint(root: HTMLElement, value: string | null): void {
  const kind = value?.slice(0, 2);
  const rest = value?.slice(2) ?? "";
  root.style.removeProperty("--who-face");
  root.style.removeProperty("--who-initial");
  if (kind === "p:" && PHOTO.test(rest)) {
    root.style.setProperty("--who-face", `url("${rest}")`);
    root.setAttribute("data-face", "photo");
  } else if (kind === "i:" && INITIAL.test(rest)) {
    root.style.setProperty("--who-initial", `"${rest}"`);
    root.setAttribute("data-face", "initial");
  } else {
    root.removeAttribute("data-face");
  }
}

/** The key drew this face: keep it for the next page's first frame, and draw it on this one. */
export function rememberFace(face: SeenFace): void {
  const value = faceValue(face);
  if (!value) return;
  try {
    if (localStorage.getItem(FACE_KEY) !== value) localStorage.setItem(FACE_KEY, value);
  } catch {
    // a private window or storage blocked: the next page draws the empty face until the session answers, as before
  }
  paint(document.documentElement, value);
}

/** Signed out: no face kept, none drawn, and no sign-in's hand-off left for a later page. */
export function forgetFace(): void {
  try {
    localStorage.removeItem(FACE_KEY);
  } catch {
    // storage blocked: nothing was kept
  }
  document.cookie = `${SIGNED_IN_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
  paint(document.documentElement, null);
}

/**
 * The root layout's pre-paint script for who's in. A sign-in's hand-off comes first: it says "in" and gives the face,
 * which is kept as if the key had drawn it, and the cookie is cleared so only the first page reads it. Otherwise it's
 * what this browser kept. Then data-who, and while it says "in", the face: the same tests as `paint`, from the same
 * patterns, so a value that could break out of the CSS is never drawn. A photo is asked for there and then, ahead of
 * the stylesheet that draws it, so a browser that hasn't seen it yet (the first page after a sign-in) has it as soon
 * as it can. Storage blocked, the hand-off still draws.
 */
export const WHO_PAINT =
  `try{var h=document.documentElement,s=null,w=null,f="";` +
  `try{s=localStorage;w=s.getItem("cs-who");f=s.getItem(${JSON.stringify(FACE_KEY)})||""}catch(e){}` +
  `var c=new RegExp(${JSON.stringify(HANDED.source)}).exec(document.cookie);` +
  `if(c){w="in";try{f=decodeURIComponent(c[1])}catch(e){f=""}if(f===${JSON.stringify(NO_FACE)})f="";` +
  `try{s.setItem("cs-who","in");if(f)s.setItem(${JSON.stringify(FACE_KEY)},f);else s.removeItem(${JSON.stringify(FACE_KEY)})}catch(e){}` +
  `document.cookie=${JSON.stringify(`${SIGNED_IN_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`)}+(location.protocol==="https:"?"; Secure":"")}` +
  `if(w==="in"||w==="out")h.setAttribute("data-who",w);` +
  `if(w==="in"){var k=f.slice(0,2),v=f.slice(2);` +
  `if(k==="p:"&&new RegExp(${JSON.stringify(PHOTO.source)}).test(v)){h.style.setProperty("--who-face",'url("'+v+'")');h.setAttribute("data-face","photo");` +
  `var l=document.createElement("link");l.rel="preload";l.as="image";l.href=v;l.setAttribute("fetchpriority","high");document.head.appendChild(l)}` +
  `else if(k==="i:"&&new RegExp(${JSON.stringify(INITIAL.source)}).test(v)){h.style.setProperty("--who-initial",'"'+v+'"');h.setAttribute("data-face","initial")}}` +
  `}catch(e){}`;
