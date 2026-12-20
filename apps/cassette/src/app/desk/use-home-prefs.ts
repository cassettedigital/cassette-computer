"use client";

/**
 * Home's choices as the window holds them, kept in the cloud (home-prefs.ts says what they are). Read once from
 * GET /api/sync/home/prefs; a change draws at once, then goes up whole (PUT { prefs }) and the window draws the
 * cloud's answer, the choices as kept, never what it sent; then it asks for Home again, which the cloud makes with
 * them (a row hidden there isn't made, so the rows below it take its records). Changes go up one at a time, each with
 * the choices as they are when it goes. Where the cloud can't keep them (not ready yet, or no answer) the window goes
 * back to the last choices kept and says so once, in one short line in the house's own "I" (C-help-voice), never the
 * cloud's words, which go to the log (the design director, 2026-12-18; quiet unless urgent): nothing shows as chosen
 * that a restart would undo. Never written to the computer's own storage: the person's other devices share them.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { HOME_PREFS, type HomePrefs } from "@/lib/home/types";
import { useShell } from "@/app/dashboard/_shell/shell-context";
import { askHomeAgain } from "./home";
import { changePrefs, prefsShown, readPrefsOnce, subscribePrefs } from "./home-prefs-store";

export { NOT_KEPT } from "./home-prefs-store";

/** Home's choices, and a way to change them (home-prefs-store.ts keeps them in step with the cloud). */
export function useHomePrefs(): { prefs: HomePrefs; change: (next: (now: HomePrefs) => HomePrefs, said?: { notKept?: string }) => void } {
  const prefs = useSyncExternalStore(subscribePrefs, prefsShown, () => HOME_PREFS);
  const { showToast } = useShell();
  useEffect(readPrefsOnce, []);
  const change = useCallback(
    // `notKept`: the toast's line where the choice isn't on Home (the rail's keys say the sidebar is back as it was)
    (next: (now: HomePrefs) => HomePrefs, said?: { notKept?: string }) =>
      void changePrefs(next, { kept: askHomeAgain, say: (line) => showToast(line, { variant: "error" }), notKept: said?.notKept }),
    [showToast],
  );
  return { prefs, change };
}
