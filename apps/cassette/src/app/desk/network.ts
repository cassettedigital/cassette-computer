"use client";

/**
 * Whether this computer has a network right now, live. The browser engine says so (navigator.onLine and its online
 * and offline events), but on a Linux without NetworkManager WebKitGTK says "offline" the whole time, while the
 * cloud, the hub and the music all work (BUG-1301): the window showed Offline and stopped every radio station.
 * So while the engine says offline the window asks the network itself, once at once and then every half minute,
 * and believes the answer. While the engine says online nothing is asked. The window's own data says when it was
 * drawn from the kept copy (DeskData.offline), but a window opened online and then cut off is only told by this.
 */

import { useSyncExternalStore } from "react";
import { SIDECAR_SAME_ORIGIN } from "@/lib/playback-remote";
import { PUBLIC_SITE_URL } from "@/lib/urls";

/** A small public file, served from the CDN and never challenged (the firewall's front door): reachable = online. */
const PROBE = `${PUBLIC_SITE_URL}/robots.txt`;
const EVERY_MS = 30_000;

type OnlineDeps = {
  engine: () => boolean;
  probe: () => Promise<boolean>;
  listen: (cb: () => void) => () => void;
  every?: number;
};

/** The online store, apart from the browser so a test can drive it. */
export function onlineStore({ engine, probe, listen, every = EVERY_MS }: OnlineDeps) {
  const subs = new Set<() => void>();
  let reached = false; // the network answered since the engine last said offline
  let timer: ReturnType<typeof setTimeout> | null = null;
  let asking = false;
  const tell = () => subs.forEach((cb) => cb());
  const ask = () => {
    timer = null;
    if (engine() || subs.size === 0 || asking) return;
    asking = true;
    void probe()
      .catch(() => false)
      .then((ok) => {
        asking = false;
        if (ok !== reached) {
          reached = ok;
          tell();
        }
        if (!engine() && subs.size > 0 && !timer) timer = setTimeout(ask, every);
      });
  };
  let unlisten: (() => void) | null = null;
  const onEngine = () => {
    reached = false; // a real cut-off must show at once, until the network answers again
    tell();
    if (!engine() && !timer) ask();
  };
  return {
    subscribe(cb: () => void) {
      subs.add(cb);
      if (!unlisten) unlisten = listen(onEngine);
      if (!engine() && !timer) ask();
      return () => {
        subs.delete(cb);
        if (subs.size === 0) {
          unlisten?.();
          unlisten = null;
          if (timer) clearTimeout(timer);
          timer = null;
        }
      };
    },
    get: () => engine() || reached,
  };
}

let store: ReturnType<typeof onlineStore> | null = null;
function browserStore() {
  store ??= onlineStore({
    engine: () => navigator.onLine,
    probe: () =>
      fetch(PROBE, { method: "HEAD", mode: "no-cors", cache: "no-store" }).then(
        () => true,
        () => false,
      ),
    listen: (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
  });
  return store;
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => browserStore().subscribe(cb),
    () => browserStore().get(),
    () => true,
  );
}

/**
 * What to say when the music isn't answering (BUG-607). In the app it is the app's own player, which
 * the shell's watchdog is already restarting, so it says so and nothing more: never "open Cassette"
 * inside Cassette. On the web it is the computer with the music, which may simply not be running
 * Cassette (the old library's HubOfflineBar draws the same line).
 */
export function offlineWords(computer?: string | null): { head: string; rest?: string } {
  if (SIDECAR_SAME_ORIGIN) return { head: "Reconnecting to your music…" };
  return { head: `${computer ?? "Your computer"} isn't answering.`, rest: "Open Cassette there to play your music." };
}
