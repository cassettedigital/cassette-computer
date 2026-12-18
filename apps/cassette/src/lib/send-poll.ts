/** What the window makes of one look at a send home in progress (library-ingest.ts sendHomeNow): keep waiting, or how
 *  it ended. A hub that no longer knows the send (it stopped or restarted mid-send, so it says "idle"), or one silent
 *  for a minute, may have got the music to the main computer or not: that ends "unsure", never "failed", and never a
 *  wait with no end (the security read, 2026-12-13). */
export type SendPollEnd = "wait" | "done" | "failed" | "unsure";

/** One look: the hub's answer (null when it didn't answer), and how long it has been since it last did. */
export function sendPollEnd(s: { phase: string; error?: string } | null, silentMs: number): SendPollEnd {
  if (!s) return silentMs > 60_000 ? "unsure" : "wait";
  if (s.phase === "done") return "done";
  if (s.phase === "error") return s.error === "unsure" ? "unsure" : "failed";
  if (s.phase === "idle") return "unsure";
  return "wait";
}
