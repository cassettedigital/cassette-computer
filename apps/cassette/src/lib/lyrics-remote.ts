/**
 * Find lyrics (the founder, 2026-12-18): on the person's tap, their own computer asks LRCLIB for each song's words
 * and saves a small file beside the song (sidecar lyrics.go). Nothing passes through our servers: these calls go to
 * the hub on this computer only. Two scopes: the album the last rip landed, or the whole library.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { hubFetch } from "@/lib/hub-origin";
import { missed } from "@/lib/fetch-missed";

/** The hub's run, as GET /api/lyrics/status reports it. Counts are songs. */
export type LyricsRun = {
  state: "idle" | "running" | "stopping" | "done" | "stopped" | "error";
  scope?: "rip" | "library";
  album?: string;
  albumArtist?: string;
  total: number;
  checked: number;
  /** a file saved this run; `timed` of them follow the song line by line */
  added: number;
  timed: number;
  /** already had lyrics, left alone */
  had: number;
  /** LRCLIB had nothing that matched */
  missed: number;
  /** in a folder Cassette plays where it is: never written */
  skipped: number;
  /** a link or an odd file, left alone */
  passed?: number;
  message?: string;
};

export const lyricsGoing = (r: LyricsRun | null) => !!r && (r.state === "running" || r.state === "stopping");

/** Null when the hub can't be reached, or is older than this feature. */
export async function fetchLyricsRun(): Promise<LyricsRun | null> {
  try {
    const r = await hubFetch(`/api/lyrics/status`);
    if (!r.ok) return missed(r, null);
    const d = (await r.json().catch(() => null)) as LyricsRun | null;
    return d && typeof d.state === "string" ? d : null;
  } catch {
    return null;
  }
}

/** Start a run. `error` is already in words for the person. */
export async function findLyrics(scope: "rip" | "library"): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await hubFetch(`/api/lyrics/find`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope }),
    });
    const d = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
    if (r.ok && d.ok) return { ok: true };
    if (r.status === 404) return { ok: false, error: "Update Cassette on this computer to find lyrics." };
    return { ok: false, error: d.message ?? d.error ?? "Cassette couldn't start that." };
  } catch {
    return { ok: false, error: "Your computer didn't answer. Is Cassette open on it?" };
  }
}

export async function stopLyrics(): Promise<void> {
  try {
    await hubFetch(`/api/lyrics/stop`, { method: "POST" });
  } catch {
    /* the next look at the status says how it stands */
  }
}

const num = (n: number) => n.toLocaleString("en-US");
const songs = (n: number) => `${num(n)} ${n === 1 ? "song" : "songs"}`;

/** The run in one line, for the disc page's passing line and the library row. */
export function lyricsWords(r: LyricsRun): string {
  // the disc page's line is one short line at every width: the counts alone
  if (r.scope === "rip") {
    if (r.state === "error") return "LRCLIB didn't answer";
    if (r.state === "stopping") return "Stopping";
    if (lyricsGoing(r)) return r.total ? `Lyrics, ${Math.min(r.checked + 1, r.total)} of ${r.total}` : "Lyrics…";
    return `Lyrics for ${r.added + r.had} of ${r.total}`;
  }
  if (r.state === "error") return r.message ?? "Find lyrics stopped.";
  if (lyricsGoing(r)) {
    if (r.state === "stopping") return "Stopping…";
    return r.total ? `Finding lyrics, ${num(Math.min(r.checked + 1, r.total))} of ${num(r.total)}` : "Finding lyrics…";
  }
  const withWords = r.added + r.had;
  const head = `Lyrics for ${num(withWords)} of ${songs(r.total)}`;
  const parts = [r.state === "stopped" ? `Stopped. ${head}` : head];
  if (r.added) parts.push(`${num(r.added)} new`);
  // folders played where they are never get a file (the founder, 2026-12-18)
  if (r.skipped) parts.push(`${num(r.skipped)} in folders Cassette reads, left alone`);
  return parts.join(" · ");
}

/** The hub's run, looked at every second while one is going and on window focus otherwise. */
export function useLyricsRun(): { run: LyricsRun | null; refresh: () => Promise<void> } {
  const [run, setRun] = useState<LyricsRun | null>(null);
  const alive = useRef(true);
  const refresh = useCallback(async () => {
    const r = await fetchLyricsRun();
    if (alive.current) setRun(r);
  }, []);
  useEffect(() => {
    alive.current = true;
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      alive.current = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);
  const going = lyricsGoing(run);
  useEffect(() => {
    if (!going) return;
    const t = setInterval(() => void refresh(), 1000);
    return () => clearInterval(t);
  }, [going, refresh]);
  return { run, refresh };
}
