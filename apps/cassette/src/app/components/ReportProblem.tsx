"use client";

/**
 * ReportProblem — the web's in-app note to the founder ("Send me a note"; it was "Report a problem").
 *
 * LOOK (founder, 2026-11-09): the player kit's own Dialog, in the founder's voice, asking for ideas as much as
 * bugs. Wrapped in the kit's tokens
 * (`kit.kit`, a `display: contents` box) because it is mounted once in the root layout, outside any window, and
 * the kit's dialog draws from those tokens.
 *
 * DARK ON EVERY PAPER (founder, 2026-11-20): the masthead and its menus are near-black on light and dark pages
 * alike, and most pages stay dark, so a box that followed the device opened cream over a dark page. It is the
 * site's chrome, so it takes the kit's dark everywhere (no `kit.follow`), as the corner key does.
 *
 * WORDS (founder, 2026-11-20): only what a person needs to read. People know how to fill in a feedback form, and
 * every extra line asks them to read it. So: the title, the placeholder ("A bug, a gripe or an idea"), and the
 * screenshot key, whose "Something look wrong?" is a tooltip, not a line. No subtitle, no field label (the
 * textarea is named for screen readers), and errors say what happened, not what is obvious.
 *
 * THE APP'S LOG (founder, 2026-12-19, picked A): in the computer app the box says whether the app's log goes with the
 * note, one quiet line between the note and the keys (lib/diagnostics/words.ts). The hub tells it when the box
 * opens (hub-note.ts readHubLogAllowed): with the person's switch read as on, NOTE_LOG_GOES; off, not known yet, or
 * not answered, NOTE_LOG_STAYS (fails closed). The note carries the log only when the box said it goes. On the
 * website there's no hub and no log, so no line.
 *
 * A free-text message POSTed to the diagnostics spine as report_type='user_feedback'
 * via submitWebFeedback (NOT as a synthetic error — so it never shows the admin a
 * bogus crash summary and groups by its message). Manual feedback always sends; it
 * ignores the account diagnostics opt-out.
 *
 * SCREENSHOT: an OPTIONAL, user-chosen image (Add a screenshot). We deliberately do
 * NOT auto-capture the page: html2canvas can't parse the app's OKLCH colors, so it
 * failed silently (the modal would flash bigger, then the control vanished). A file
 * the user picks is reliable and rides the two-step presigned R2 attachment flow.
 *
 * TRIGGER: renders no launcher of its own. It opens INSTANTLY on the global
 * Feedback door's event (components/feedback-door: the corner key, every account
 * menu and the help dock all open it through openFeedback).
 * Mounted once in the root layout so the event reaches it from anywhere: ReportProblemDoor hears the first opening and
 * loads this box then (with its styling), so no page waits on the box's styling before it paints (board #1454).
 *
 * SENDING: it waits for the note to be stored before saying thanks, and says so
 * plainly if it didn't get there, keeping what they wrote. Closing without
 * sending keeps the draft too (an Escape or a stray click outside shouldn't throw
 * away a paragraph); only a sent note starts the box over. The spine answers ok
 * for any note it kept, whatever happens to its screenshot after, and a Try again
 * on the same words goes under the same key, so it's never kept twice (BUG-1489).
 *
 * ONE ROW (founder, 2026-11-27: "I've always hated that the buttons are on different rows ... have 'add a
 * screenshot' aligned with 'cancel' and 'send' ... When we need to collapse it, we can always just do '+ image
 * icon'"): the note, then one ActionRow, Add a screenshot at its start and Cancel and Send at its end (`apart`).
 * Short of room the screenshot key gives way first, to its glyph (addImage). Attached, the same key shows the
 * picture as its glyph and says Remove, so the row never changes. A line that comes and goes (didn't send, sending,
 * thanks) sits under the row, and the box keeps its shape through sending and sent; the kit's Dialog holds its top,
 * so the line grows it downward and nothing above moves.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ActionRow, Button, Dialog, Glyph, ICON, Note, Say, tokens as kit } from "@discovery/cassette-kit";
import { newNoteKey, noteAttempt, type NoteAttempt } from "@/lib/diagnostics/web-report";
import { submitWebFeedback } from "@/lib/diagnostics/note-send";
import { readHubLogAllowed } from "@/lib/diagnostics/hub-note";
import { NOTE_LOG_GOES, NOTE_LOG_STAYS } from "@/lib/diagnostics/words";
import { HUB_IN_REACH } from "@/lib/hub-origin";
import { OPEN_FEEDBACK_EVENT, type FeedbackOpen } from "./feedback-door";
import styles from "./ReportProblem.module.css";


/** Dispatched on `window` once a note has been stored, so a surface waiting on a note can look again (none does
 *  since Invite friends became Share Cassette, 2026-12-14, which went on 2026-12-19). */
export const REPORT_SENT_EVENT = "cassette:report-sent";

const MAX_SHOT_BYTES = 8 * 1024 * 1024; // 8 MB — a screenshot, not a video.

/** `first`: the opening that loaded it (ReportProblemDoor loads this box on the first time a door opens it), opened at
 *  once as if its event had arrived here. */
export function ReportProblem({ first }: { first?: FeedbackOpen } = {}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [shot, setShot] = useState<File | null>(null);
  const [shotUrl, setShotUrl] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  // the computer app's hub read the person's switch as on, so the log goes with this note (false until it says so)
  const [logGoes, setLogGoes] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // the "Thanks" pause before the box closes itself, so a close or a reopen can cancel it
  const closing = useRef<number | null>(null);
  // a sent note starts the box over next time; an unsent draft stays
  const sentRef = useRef(false);
  // the last try's key: Try again on the same note sends it under the same key, so it's never kept twice (BUG-1489)
  const attemptRef = useRef<NoteAttempt | null>(null);

  const stopClosing = useCallback(() => {
    if (closing.current) window.clearTimeout(closing.current);
    closing.current = null;
  }, []);

  function clearShot() {
    setShot(null);
    setShotUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  function reset() {
    sentRef.current = false;
    attemptRef.current = null;
    setMessage("");
    setSent(false);
    setError("");
    setSending(false);
    clearShot();
  }

  // Open instantly on the global event. No capture, no delay. A note that went out last time starts fresh; a draft
  // that was closed without sending is still there.
  useEffect(() => {
    const onOpenEvent = (e: Event) => {
      stopClosing();
      if (sentRef.current) reset();
      setError("");
      // a door's words (Search's Tell me who: the query) start the note, after whatever the person already wrote
      const draft = (e as CustomEvent<FeedbackOpen>).detail?.draft;
      if (draft) setMessage((m) => (m.includes(draft.trim()) ? m : m.trim() ? `${m.trimEnd()}\n${draft}` : draft));
      setOpen(true);
    };
    window.addEventListener(OPEN_FEEDBACK_EVENT, onOpenEvent);
    if (first) onOpenEvent(new CustomEvent<FeedbackOpen>(OPEN_FEEDBACK_EVENT, { detail: first }));
    return () => {
      window.removeEventListener(OPEN_FEEDBACK_EVENT, onOpenEvent);
      stopClosing();
    };
    // reset/clearShot are stable enough here, and `first` is only the opening it mounted with; deps intentionally [].
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each opening asks the hub again, so a switch turned off since the last note is never shown as on.
  useEffect(() => {
    if (!open || !HUB_IN_REACH) return;
    let current = true;
    setLogGoes(false);
    void readHubLogAllowed().then((on) => {
      if (current) setLogGoes(on);
    });
    return () => {
      current = false;
    };
  }, [open]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      stopClosing();
      if (sentRef.current) reset();
    }
  }

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That file isn’t an image. Pick a PNG or JPEG.");
      return;
    }
    if (file.size > MAX_SHOT_BYTES) {
      setError("That image is over 8 MB.");
      return;
    }
    setError("");
    setShot(file);
    setShotUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }

  async function submit(close: () => void) {
    const trimmed = message.trim();
    if (!trimmed) {
      setError("Write something first.");
      return;
    }
    setSending(true);
    setError("");
    const attempt = noteAttempt(attemptRef.current, trimmed, shot, newNoteKey);
    attemptRef.current = attempt;
    const stored = await submitWebFeedback(trimmed, { source: "feedback-form", screenshot: shot, idempotencyKey: attempt.key, hubLog: logGoes });
    if (!stored) {
      setSending(false);
      setError("That didn’t send. Try again.");
      return;
    }
    sentRef.current = true;
    setSending(false);
    setSent(true);
    window.dispatchEvent(new Event(REPORT_SENT_EVENT));
    stopClosing();
    closing.current = window.setTimeout(() => {
      closing.current = null;
      close();
    }, 1400);
  }

  const close = () => onOpenChange(false);
  // the picture they attached, drawn as the screenshot key's glyph (its place in the row never changes)
  // eslint-disable-next-line @next/next/no-img-element
  const picture = shotUrl ? <img src={shotUrl} alt="" className={styles.thumb} /> : null;

  return (
    <div className={`${kit.kit} ${styles.tokens}`}>
      <Dialog open={open} onClose={close} title="Send me a note" width={480}>
        <div className={styles.form}>
          <textarea
            className={styles.area}
            aria-label="Your note"
            rows={4}
            maxLength={4000}
            autoFocus
            readOnly={sending || sent}
            placeholder="A bug, a gripe or an idea"
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error) setError("");
            }}
          />

          {HUB_IN_REACH ? <Note>{logGoes ? NOTE_LOG_GOES : NOTE_LOG_STAYS}</Note> : null}

          <div className={styles.keys}>
            <ActionRow apart>
              {shotUrl ? (
                <Button
                  look="line"
                  give="word"
                  icon={picture}
                  aria-label="Remove the screenshot"
                  title={shot?.name ?? "Remove the screenshot"}
                  onClick={clearShot}
                  disabled={sending || sent}
                  states={[<Say key="add" whole="Add a screenshot" />, <Say key="remove" whole="Remove" />]}
                >
                  <Say whole="Remove" />
                </Button>
              ) : (
                <Button look="line" give="word" icon={<Glyph name="addImage" size={ICON.small} />} aria-label="Add a screenshot" title="Something look wrong?" onClick={() => fileRef.current?.click()} disabled={sending || sent} states={[<Say key="add" whole="Add a screenshot" />, <Say key="remove" whole="Remove" />]}>
                  <Say whole="Add a screenshot" />
                </Button>
              )}
              <Button look="word" give="name" onClick={close} disabled={sending || sent}>
                <Say whole="Cancel" />
              </Button>
              <Button look="fill" give="keep" onClick={() => void submit(close)} disabled={sending || sent}>
                Send
              </Button>
            </ActionRow>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg" onChange={onPickFile} hidden />
            {error ? (
              <Note tone="danger" live>
                {error}
              </Note>
            ) : sending ? (
              <Note live>Sending…</Note>
            ) : sent ? (
              <Note live>Thanks. Got it.</Note>
            ) : null}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
