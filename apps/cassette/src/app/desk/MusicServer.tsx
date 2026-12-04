"use client";

/**
 * The hub's music server, as its keeper tells it (sidecar music-server.go; board #168, the founder 2026-12-02:
 * "Yes, restart and tell"). The hub starts it again by itself whenever it stops; the window says so, in the Mac and
 * Windows windows alike:
 *
 *   came back      a passing word at the window's foot (the kit's Toast, through the shell's showToast), also when
 *                  it came back while the window was closed
 *   keeps failing  the kit's Notice atop the page, with the one thing to do: restart Cassette (the shell's
 *                  restart_cassette quits and opens the app again, which frees the music server's port and names
 *                  any other program in the way)
 *
 * The few seconds while it is being started again say nothing: it is back before a word would land. A hub from
 * before the keeper doesn't answer /api/music-server, and the window says nothing then either.
 */

import { useEffect, useRef, useState } from "react";
import { Button, Notice } from "@discovery/cassette-kit";
import { useShell } from "@/app/dashboard/_shell/shell-context";
import { hubFetch, HUB_IN_REACH } from "@/lib/hub-origin";
import { MUSIC_SERVER_WORDS, musicServerNews, type MusicServerStatus } from "./music-server";
import d from "./desk.module.css";

/** How often the window asks while it's open: a stop is told within this, the hub restarts it within seconds. */
const EVERY_MS = 10_000;
/** What the keeper says, asked every few seconds while the window is in sight and at once when it comes back. */
export function useMusicServer(): MusicServerStatus | null {
  const [status, setStatus] = useState<MusicServerStatus | null>(null);
  useEffect(() => {
    if (!HUB_IN_REACH) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        try {
          const r = await hubFetch("/api/music-server", { cache: "no-store" });
          const body = r.ok ? ((await r.json()) as MusicServerStatus) : null;
          if (!cancelled && body?.state) setStatus(body);
        } catch {
          // the hub itself out of reach: the window's offline states say so (owned.reachable)
        }
      }
      if (!cancelled) timer = setTimeout(read, EVERY_MS);
    };
    void read();
    const back = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
  return status;
}

type TauriInvoke = (cmd: string, args?: unknown) => Promise<unknown>;
const shellInvoke = (): TauriInvoke | undefined =>
  (globalThis as { __TAURI__?: { core?: { invoke?: TauriInvoke } } }).__TAURI__?.core?.invoke;

/** The window's watch on the music server: the passing word when it came back, the notice while it keeps failing. */
export function MusicServerWatch() {
  const status = useMusicServer();
  const { showToast } = useShell();
  const told = useRef<number | null>(null);
  useEffect(() => {
    const news = musicServerNews(told.current, status, Date.now());
    told.current = news.told;
    if (news.say) showToast(MUSIC_SERVER_WORDS.back);
  }, [status, showToast]);

  const [restarting, setRestarting] = useState(false);
  if (status?.state !== "failing") return null;
  const invoke = shellInvoke();
  return (
    <MusicServerNotice
      busy={restarting}
      restart={
        invoke
          ? () => {
              setRestarting(true);
              // the app quits and opens again; nothing comes back unless it couldn't
              invoke("restart_cassette").catch(() => setRestarting(false));
            }
          : undefined
      }
    />
  );
}

/** The notice while the music server keeps failing: what is so, and its one key. Without the desktop app's shell to
 *  restart (a browser on the dev server) the line alone says what to do. */
export function MusicServerNotice({ restart, busy }: { restart?: () => void; busy?: boolean }) {
  return (
    <section className={d.page} role="alert">
      <Notice head={MUSIC_SERVER_WORDS.head} line={MUSIC_SERVER_WORDS.line}>
        {restart && (
          <Button look="fill" busy={busy} disabled={busy} onClick={restart}>
            {MUSIC_SERVER_WORDS.key}
          </Button>
        )}
      </Notice>
    </section>
  );
}
