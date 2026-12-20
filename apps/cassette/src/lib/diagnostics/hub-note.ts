/**
 * What the computer's hub adds to a note written in the app's window (the founder, 2026-12-19: a Windows PC's note
 * reached us with no log, no app version and no Windows version, so its stuck rip couldn't be read from here).
 *
 * The window's note box sends its note to the cloud itself (note-send.ts submitWebFeedback), so it can say thanks
 * only for a note that landed (BUG-1489) and carry a screenshot. In the app it first asks its hub what the window
 * can't know (sidecar diagnostics.go noteExtras, GET /api/diagnostics/note-extras): the app's version, the system's
 * name and version, and the hub's recent log, which the hub lends only when it read the person's switch as on. This
 * file asks, and folds the answer into the note. It loads with the note sender (note-send.ts), only when a door opens
 * the note box, so no page's first script carries it. On the website there's no hub and the note goes as it was.
 */
import { hubFetch, HUB_IN_REACH } from "@/lib/hub-origin";
import { missed } from "@/lib/fetch-missed";

/** What the hub lends a note; every field may be missing (an older hub answers none of them). */
export type HubNoteExtras = {
  appVersion?: string;
  appBuild?: string;
  osName?: string;
  osVersion?: string;
  /** True only when the hub read the person's switch (Send problem reports) as on; absent from an older hub. */
  logAllowed?: boolean;
  /** The redacted tail of the hub's log (at most 256 KB), or absent. */
  log?: string;
};

/** Whether a note may carry the hub's log: the note box showed the switch as on (`log`), and the hub says it is. */
type LogChoice = { log?: boolean };

function name(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null;
}

/**
 * The note with the hub's extras folded in: the app's and the system's names in place of the browser's, where the
 * note was written (context.surface "desktop-window"), and the log as a rolling_trace file to upload once the note is
 * kept. A log holds song and folder names, so a note carrying one says it holds personal data (BUG-781).
 */
export function noteWithHubExtras(
  envelope: Record<string, unknown>,
  extras: HubNoteExtras | null,
  choice: LogChoice = {},
): { envelope: Record<string, unknown>; log: Blob | null } {
  if (!extras || typeof extras !== "object") return { envelope, log: null };
  const out: Record<string, unknown> = { ...envelope };
  const context: Record<string, unknown> = { ...((envelope.context as Record<string, unknown> | undefined) ?? {}), surface: "desktop-window" };
  const appVersion = name(extras.appVersion);
  if (appVersion) {
    context.window_version = envelope.app_version;
    out.app_version = appVersion;
  }
  const appBuild = name(extras.appBuild);
  if (appBuild) out.app_build = appBuild;
  const osName = name(extras.osName);
  if (osName) out.os_name = osName;
  const osVersion = name(extras.osVersion);
  if (osVersion) out.os_version = osVersion;
  out.context = context;

  // the log goes only on two yeses, so the box's line stays true: it said the log goes (choice.log), and the hub
  // read the switch as on (logAllowed; an older hub that lends a log without saying so sends none)
  const text = choice.log === true && extras.logAllowed === true && typeof extras.log === "string" ? extras.log : "";
  if (!text.trim()) return { envelope: out, log: null };
  const log = new Blob([text], { type: "text/plain" });
  const attachments = Array.isArray(envelope.attachments) ? [...(envelope.attachments as unknown[])] : [];
  attachments.push({ slot: "rolling_trace", kind: "sidecar.log", content_type: "text/plain", byte_size: log.size });
  out.attachments = attachments;
  out.consent = { ...((envelope.consent as Record<string, unknown> | undefined) ?? {}), contains_pii: true };
  return { envelope: out, log };
}

/**
 * Ask the app's hub what it adds to a note; null with no hub, from an older hub, or after 4 seconds. Never throws.
 * `log: false` asks without the log (the box choosing its line when it opens).
 */
export async function readHubNoteExtras(choice: LogChoice = { log: true }): Promise<HubNoteExtras | null> {
  if (!HUB_IN_REACH) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 4000);
  try {
    const path = choice.log === false ? "/api/diagnostics/note-extras?log=0" : "/api/diagnostics/note-extras";
    const res = await hubFetch(path, { signal: stop.signal, cache: "no-store" });
    if (!res.ok) return missed(res, null);
    return ((await res.json().catch(() => null)) as HubNoteExtras | null) ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The note with whatever the hub lends folded in; its log only when the box said it goes (`log`). Never throws. */
export async function withHubExtras(
  envelope: Record<string, unknown>,
  choice: LogChoice = {},
): Promise<{ envelope: Record<string, unknown>; log: Blob | null }> {
  return noteWithHubExtras(envelope, await readHubNoteExtras({ log: choice.log === true }), choice);
}

/**
 * Whether the note box may say the app's log goes with the note: the hub read the person's switch as on. False with
 * no hub, from an older hub, on a slow or failed answer, or with the switch off (fails closed). Never throws.
 */
export async function readHubLogAllowed(): Promise<boolean> {
  const extras = await readHubNoteExtras({ log: false });
  return extras?.logAllowed === true;
}
