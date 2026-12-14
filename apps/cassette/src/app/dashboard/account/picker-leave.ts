/**
 * What leaving the picture picker does right now: the one rule for its visible key and for Escape or a press on the
 * dimmed page around it (round Panes' build, review 1). Back to the faces while making one; nothing while a picture is
 * being got ready, sent or saved (the key is off then, so the old picture never goes back on while the new one lands,
 * and an upload's late error is still seen); else Cancel, which puts back what the account wears and closes.
 */

export type Leave = "back" | "wait" | "cancel";

export function leaveNow({ making, busy }: { making: boolean; busy: boolean }): Leave {
  if (making) return "back";
  if (busy) return "wait";
  return "cancel";
}
