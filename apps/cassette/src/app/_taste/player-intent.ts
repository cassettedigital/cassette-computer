/**
 * What the player (player.tsx) may do on its own, given what the person last did. Apart from it so the rule is
 * tested without a browser.
 */

/** A song YouTube refused moves on to the next by itself only when the person had not paused (card 1516): a paused
 *  player never starts a song on its own. */
export function refusedMovesOn(status: "loading" | "playing" | "paused", queued: number): boolean {
  return status !== "paused" && !!queued;
}
