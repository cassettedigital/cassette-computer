"use client";

/**
 * How the Linux window draws, told (BUG-1601; words and decisions in drawing-words.ts, the choice itself in the app,
 * src-tauri/src/drawing.rs). The notice atop the page once, on NVIDIA's own driver; Appearance's row for good. Both
 * read the app's answer once and draw nothing without one: the Mac and Windows windows, a browser on the dev server,
 * and an app older than the choice all say nothing.
 *
 * Trying the faster way restarts Cassette; the app then asks, in a system dialog that draws even when the window
 * can't, whether the window shows, and goes back by itself if nobody answers.
 */

import { useEffect, useState } from "react";
import { ActionRow, Button, Notice, PaneSection, Setting, Settings } from "@discovery/cassette-kit";
import d from "./desk.module.css";
import { DRAWING_WORDS, drawingNoticeShows, drawingRow, type DrawingState } from "./drawing-words";

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
const shell = (): Invoke | null =>
  (globalThis as { __TAURI__?: { core?: { invoke?: Invoke } } }).__TAURI__?.core?.invoke ?? null;

function useDrawing(): [DrawingState | null, (s: DrawingState) => void] {
  const [state, setState] = useState<DrawingState | null>(null);
  useEffect(() => {
    const invoke = shell();
    if (!invoke) return;
    let live = true;
    invoke("drawing_state")
      .then((v) => {
        if (live && v && typeof v === "object" && "applies" in v) setState(v as DrawingState);
      })
      .catch(() => {
        // an app older than the choice: nothing to say
      });
    return () => {
      live = false;
    };
  }, []);
  return [state, setState];
}

/** The notice atop the page, once (DeskShell, under the music server's). */
export function DrawingNote() {
  const [state, setState] = useDrawing();
  const [busy, setBusy] = useState(false);
  if (!drawingNoticeShows(state) || !state) return null;
  return (
    <DrawingNotice
      busy={busy}
      onTry={() => {
        setBusy(true);
        // the app restarts; nothing comes back unless it couldn't
        shell()?.("drawing_try").catch(() => setBusy(false));
      }}
      onLater={() => {
        setState({ ...state, noted: true });
        void shell()?.("drawing_noted").catch(() => {});
      }}
    />
  );
}

export function DrawingNotice({ onTry, onLater, busy }: { onTry: () => void; onLater: () => void; busy?: boolean }) {
  return (
    <section className={d.page} role="status">
      <Notice head={DRAWING_WORDS.head} line={DRAWING_WORDS.line}>
        <ActionRow>
          <Button look="fill" give="keep" busy={busy} disabled={busy} onClick={onTry}>
            {DRAWING_WORDS.tryKey}
          </Button>
          <Button look="line" give="keep" disabled={busy} onClick={onLater}>
            {DRAWING_WORDS.laterKey}
          </Button>
        </ActionRow>
      </Notice>
    </section>
  );
}

/** Appearance's Drawing section, in the window's Account (desk/account). */
export function DrawingSettings({ preview }: { preview?: DrawingState }) {
  const [live] = useDrawing();
  const [busy, setBusy] = useState(false);
  const row = drawingRow(preview ?? live);
  if (!row) return null;
  return (
    <PaneSection title={DRAWING_WORDS.section}>
      <Settings label={DRAWING_WORDS.section}>
        <Setting
          name={DRAWING_WORDS.name}
          value={row.value}
          end={
            <Button
              look="line"
              give="keep"
              busy={busy}
              disabled={busy}
              onClick={() => {
                if (preview) return;
                setBusy(true);
                shell()?.(row.to === "fast" ? "drawing_try" : "drawing_go_safe").catch(() => setBusy(false));
              }}
            >
              {row.key}
            </Button>
          }
        />
      </Settings>
    </PaneSection>
  );
}
