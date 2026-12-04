"use client";

/**
 * LetterStickers: the person's own initial as a sticker, in four styles that sit in the avatar row beside the stickers.
 *
 * Each style's disc is its clearest look; Shuffle deals another look in the same style. Every look is drawn live from
 * lib/avatar-letters, so the recipe can keep changing; the one a person wears is drawn once at 512px and kept as a
 * plain picture, so their avatar never changes after that and every surface (web, desktop, phones) shows it with no
 * letter-aware code.
 */

import { useEffect, useRef } from "react";
import { LETTER_FACES, type LetterPack } from "@/lib/avatar-letters/faces";
import { LETTER_COLOURWAYS, LETTER_FILLS, drawLetter, type LetterLook } from "@/lib/avatar-letters/draw";
import discStyles from "@/app/components/AvatarDisc.module.css";
import styles from "./ProfileAvatarPicker.module.css";

/** Each style's name (said under the avatar when it's worn) and its clearest look. */
export const LETTER_STYLES: { pack: LetterPack; name: string; look: LetterLook }[] = [
  { pack: "groovy", name: "Record shop", look: { face: "righteous", colourway: 2, fill: "flat" } },
  { pack: "fancy", name: "Marquee", look: { face: "abril", colourway: 0, fill: "flat" } },
  { pack: "silly", name: "Cartoon", look: { face: "luckiest", colourway: 5, fill: "dither" } },
  { pack: "space", name: "Arcade", look: { face: "audiowide", colourway: 1, fill: "fade" } },
];

/** Another look in `pack`, never the same as `from`. */
export function dealLetter(pack: LetterPack, from?: LetterLook): LetterLook {
  const faces = LETTER_FACES.filter((f) => f.pack === pack);
  for (;;) {
    const look: LetterLook = {
      face: faces[Math.floor(Math.random() * faces.length)]!.id,
      colourway: Math.floor(Math.random() * LETTER_COLOURWAYS.length),
      fill: LETTER_FILLS[Math.floor(Math.random() * LETTER_FILLS.length)]!,
    };
    if (!from || look.face !== from.face || look.colourway !== from.colourway || look.fill !== from.fill) return look;
  }
}

/** A letter look on the avatar's own ground, at `size`. */
export function LetterDisc({ letter, look, size, ready, label }: { letter: string; look: LetterLook; size: number; ready: boolean; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !ready) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(size * dpr);
    drawLetter(c, letter, look);
  }, [letter, look, size, ready]);
  return (
    <span className={`${discStyles.photo} ${styles.letterDisc}`} style={{ "--disc": `${size}px` } as React.CSSProperties}>
      <canvas ref={ref} className={styles.letterCanvas} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
    </span>
  );
}
