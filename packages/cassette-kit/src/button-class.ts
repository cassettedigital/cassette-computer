/**
 * The Button's class list, in a file of its own with no "use client" (Button.tsx is the client's, for its link
 * context), so a server page can call it: the website's sign-up, for-artists and claim pages draw a key on a <summary>
 * or a hand-drawn <a> with it.
 */

import b from "./button.module.css";

/** A key's look, by its job: the one thing to do, a quiet line, just its word, or a key over a picture (glass). */
export type ButtonLook = "fill" | "line" | "word" | "glass";

/**
 * The class list for something drawn as a Button that can't be one: a menu's trigger, which its menu draws (the Menu
 * part, design wave 4's second stop). Never for a page's own key.
 */
export function buttonClass(look: ButtonLook = "fill", extra?: string): string {
  return [b.key, b[look], extra].filter(Boolean).join(" ");
}

/**
 * A key's box in its waiting form (Bone.tsx's Waiting): its size without a look, so its face is the kit's one bone. For
 * the kit's own keys (Button, PlayKey) as they draw inside a waiting set; never a page's.
 */
export const waitingKeyClass: string = [b.key, b.waiting].join(" ");
