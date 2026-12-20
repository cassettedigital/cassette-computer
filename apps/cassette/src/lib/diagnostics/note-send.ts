/**
 * Sending a note to the spine (report_type user_feedback), the note box's half of web-report.ts. It loads only with the
 * note box (ReportProblem.tsx, opened by a door), so no page's first script carries it (pnpm speed build): every page
 * carries web-report.ts for its error reporter, which this leans on for the install id, the version and the uploads.
 *
 * In the app, the computer's hub adds what a window can't know (hub-note.ts, the founder, 2026-12-19): the app's and
 * the system's names, and its recent log for a person who left diagnostics on. On the website there's no hub.
 */
import { nowPlayingForReport } from "./now-playing";
import { loadPaper } from "@/lib/appearance";
import { missed } from "@/lib/fetch-missed";
import { withHubExtras } from "./hub-note";
import {
  WEB_APP_VERSION,
  getWebInstallId,
  newNoteKey,
  noteSurroundings,
  uploadAttachment,
  type AttachmentUpload,
} from "./web-report";

type FeedbackOptions = {
  /** Which surface sent it: it becomes the report's `component`. */
  source?: string;
  /** An optional image the user chose to attach, via the two-step R2 flow. */
  screenshot?: Blob | null;
  /** The note's key (noteAttempt), so a retry of the same note is recognised by the spine. A new one when absent. */
  idempotencyKey?: string;
  /**
   * The computer app's note box showed the switch as on, so the note may carry the hub's log (hub-note.ts). Absent
   * or false: the note goes without it, whatever the hub says.
   */
  hubLog?: boolean;
};

/** Read the surroundings off the page; an empty set if any of it can't be read, so a note never waits on them. */
function readSurroundings(): Record<string, unknown> {
  try {
    const html = document.documentElement;
    return noteSurroundings({
      deviceDark: window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false,
      chosenPaper: loadPaper(),
      pagePaper: html.getAttribute("data-paper"),
      look: html.getAttribute("data-theme"),
      width: window.innerWidth,
      height: window.innerHeight,
      screenWidth: window.screen?.width ?? 0,
      screenHeight: window.screen?.height ?? 0,
      pixelRatio: window.devicePixelRatio || 1,
      playing: nowPlayingForReport(),
    });
  } catch {
    return {};
  }
}

/**
 * Submit MANUAL user feedback to the SAME spine, as report_type='user_feedback'.
 *
 * Feedback is NOT an error, so it deliberately carries NO synthetic stack or
 * crash_summary: it rides severity 'info', its title is the message, and it
 * fingerprints on that message (so distinct feedback stays distinct, and the
 * admin never shows it a bogus "crash summary" or call-site stack). Always
 * sends, since it is user-initiated: the diagnostics opt-out never gates it. An
 * optional user-chosen screenshot rides the two-step R2 attachment flow.
 *
 * Unlike an automatic report, a note is awaited: it resolves true once the report
 * is stored (the screenshot, if any, keeps uploading after), and false if it
 * didn't get there, so the note box only says thanks for a note that landed. Never throws.
 */
export async function submitWebFeedback(userMessage: string, opts: FeedbackOptions = {}): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const message = userMessage.trim();
    if (!message) return false;

    const idempotencyKey = opts.idempotencyKey ?? newNoteKey();
    const installId = getWebInstallId();
    const screenshot = opts.screenshot && opts.screenshot.size > 0 ? opts.screenshot : null;
    const contentType = screenshot?.type || "image/png";

    const envelope = {
      schema_version: 1,
      idempotency_key: idempotencyKey,
      report_type: "user_feedback",
      platform: "web",
      component: opts.source ?? "feedback-form",
      app_version: WEB_APP_VERSION,
      os_name: navigator.platform || undefined,
      install_id: installId,
      occurred_at: new Date().toISOString(),
      severity: "info",
      title: message.slice(0, 140),
      user_message: message,
      // where they were and what they could see: the page, light or dark, the window, what was playing
      context: {
        url: window.location.href,
        referrer: document.referrer || undefined,
        ...readSurroundings(),
      },
      // No crash_summary: feedback is not a crash.
      consent: {
        user_consented: true,
        upload_enabled: true,
        contains_pii: false,
        redacted: false,
      },
      client_meta: {
        user_agent: navigator.userAgent,
        language: navigator.language,
        online: navigator.onLine,
      },
      attachments: screenshot
        ? [
            {
              slot: "screenshot" as const,
              kind: "ui-snapshot",
              content_type: contentType,
              byte_size: screenshot.size,
            },
          ]
        : [],
    };

    const sent = await withHubExtras(envelope, { log: opts.hubLog === true });
    return await postFeedback(sent.envelope, idempotencyKey, installId, screenshot, contentType, sent.log);
  } catch {
    // never throw from the reporter
    return false;
  }
}

/** POST a note and wait for the spine to store it: true once it has. A chosen screenshot then uploads on its own,
 *  best-effort, so a slow picture never holds up the thanks. Never throws. */
async function postFeedback(
  envelope: Record<string, unknown>,
  idempotencyKey: string,
  installId: string,
  screenshot: Blob | null,
  contentType: string,
  log: Blob | null = null
): Promise<boolean> {
  try {
    const res = await fetch("/api/diagnostics/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envelope),
    });
    if (!res.ok) return missed(res, false);
    if (screenshot || log) {
      const data = (await res.json().catch(() => null)) as {
        id?: string;
        attachmentUploads?: AttachmentUpload[];
      } | null;
      const uploads = Array.isArray(data?.attachmentUploads) ? data.attachmentUploads : [];
      const shot = uploads.find((u) => u.slot === "screenshot");
      if (data?.id && shot && screenshot) void uploadAttachment(data.id, idempotencyKey, installId, shot, screenshot, contentType);
      // the hub's log, when it lent one (a signed-in sender's note only: report-allowance.ts attachmentCap)
      const trace = uploads.find((u) => u.slot === "rolling_trace");
      if (data?.id && trace && log) void uploadAttachment(data.id, idempotencyKey, installId, trace, log, "text/plain");
    }
    return true;
  } catch {
    return false;
  }
}
