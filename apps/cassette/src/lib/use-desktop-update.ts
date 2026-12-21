"use client";

/**
 * The desktop shell's update, for anything that shows it (the old rail's pill, the desk's header key, the admin
 * sidebar, the sign-in page's key): the newer version on offer, or null while the app is current and on the web;
 * whether it is installing; and the install, which restarts the app when it works.
 *
 * Its own check (on load, then every 30 minutes) asks as the app on its own, which the shell keeps quiet for three
 * days after the last update unless the release is urgent; Check for Updates and the Test builds switch ask as the
 * person, and always find the newest (the founder, 2026-12-20; desktop src-tauri/src/update_quiet.rs).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { tell } from "@/lib/ask";
import { UPDATE_RECHECK } from "@/lib/desktop-shell";

type TauriInvoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function tauriInvoke(): TauriInvoke | null {
  const t = (
    globalThis as { __TAURI__?: { core?: { invoke?: TauriInvoke } } }
  ).__TAURI__;
  return t?.core?.invoke ?? null;
}

const RECHECK_MS = 30 * 60 * 1000; // re-check every 30 minutes while the app is open

/** Which hook instances are mounted, oldest first: only the first answers the menu, so a page that shows two answers once. */
const MENU_ANSWERERS: symbol[] = [];

type Say = (message: string, error?: boolean) => void;

/**
 * `say` is how the page tells the person what Check for Updates found (the desk's toast); without one it is an alert.
 * Every page that runs this hook answers the menu's Check for Updates the same way (BUG-1620): it is an asked check,
 * so it always finds the newest, and a newer one shows at the page's own update key. The shell hands the item to the
 * page once the page is up, and answers it itself only before that (lib.rs on_menu_event).
 */
export function useDesktopUpdate(say?: Say) {
  const sayRef = useRef<Say | undefined>(say);
  sayRef.current = say;
  const [version, setVersion] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const invoke = tauriInvoke();
    if (!invoke) return; // web / not the desktop shell — render nothing
    let alive = true;
    const check = async () => {
      try {
        const v = await invoke("check_for_update"); // the app on its own: quiet after an update
        if (alive && typeof v === "string" && v.length > 0) setVersion(v);
      } catch {
        // Offline / feed hiccup — stay hidden, try again on the next interval.
      }
    };
    // Test builds changed: what was on offer may no longer be, so the answer replaces it either way
    const recheck = async () => {
      try {
        const v = await invoke("check_for_update", { asked: true });
        if (alive) setVersion(typeof v === "string" && v.length > 0 ? v : null);
      } catch {
        // Offline / feed hiccup: the interval tries again.
      }
    };
    const onRecheck = () => void recheck();
    void check();
    const id = window.setInterval(() => void check(), RECHECK_MS);
    window.addEventListener(UPDATE_RECHECK, onRecheck);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener(UPDATE_RECHECK, onRecheck);
    };
  }, []);

  // Check for Updates in the menu bar arrives as a "cassette:menu" event
  useEffect(() => {
    const events = (globalThis as { __TAURI__?: { event?: { listen?: (name: string, cb: (e: { payload: unknown }) => void) => Promise<() => void> } } }).__TAURI__?.event;
    const invoke = tauriInvoke();
    if (!events?.listen || !invoke) return;
    const me = Symbol("update-menu");
    MENU_ANSWERERS.push(me);
    const tellPerson: Say = (message, error) => (sayRef.current ?? ((m: string) => void tell(m)))(message, error);
    let off: (() => void) | null = null;
    let gone = false;
    void events
      .listen("cassette:menu", (e) => {
        if (String(e.payload) !== "update" || MENU_ANSWERERS[0] !== me) return;
        void (async () => {
          try {
            const v = await invoke("check_for_update", { asked: true });
            const found = typeof v === "string" && v.length > 0 ? v : null;
            setVersion(found);
            tellPerson(found ? `Cassette ${found} is ready: Update is at the top right` : "Cassette is up to date");
          } catch {
            tellPerson("Couldn't check for updates", true);
          }
        })();
      })
      .then((u) => (gone ? u() : (off = u)));
    return () => {
      gone = true;
      off?.();
      const at = MENU_ANSWERERS.indexOf(me);
      if (at >= 0) MENU_ANSWERERS.splice(at, 1);
    };
  }, []);

  const install = useCallback(async () => {
    const invoke = tauriInvoke();
    if (!invoke || installing) return;
    setInstalling(true);
    try {
      // Downloads, installs, and relaunches — the promise never resolves on
      // success (the app restarts). A rejection means it failed; re-enable so the
      // person can retry.
      await invoke("install_update");
      setInstalling(false);
    } catch (err) {
      setInstalling(false);
      // Said out loud: a failed install used to just put the button back (BUG-790).
      const why = typeof err === "string" ? err : err instanceof Error ? err.message : "";
      void tell(
        `The update couldn't be installed${why ? ` (${why})` : ""}. Try again from Cassette > Check for Updates.`
      );
    }
  }, [installing]);

  /** Ask now (the menu bar's Check for Updates): the newer version, or null when this is the newest.
   *  Throws when the feed couldn't be reached, so that never reads as "up to date" (BUG-790). */
  const checkNow = useCallback(async (): Promise<string | null> => {
    const invoke = tauriInvoke();
    if (!invoke) return null;
    const v = await invoke("check_for_update", { asked: true });
    const found = typeof v === "string" && v.length > 0 ? v : null;
    setVersion(found);
    return found;
  }, []);

  return { version, installing, install, checkNow };
}

