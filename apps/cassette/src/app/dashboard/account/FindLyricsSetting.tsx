"use client";

/**
 * Find lyrics for my library (the founder, 2026-12-18, board #1829). On a press, this computer asks LRCLIB, a free
 * lyrics library, for each song in the Cassette folder and saves a lyrics file beside it: never a change to the song,
 * never replacing words already there, and recorded so it can be taken away (CASSETTE_FILE_WRITEBACK.md "Lyrics beside
 * a song"; the hub's lyrics.go). Folders played where they are get nothing, and the line says so. It sits beside Move
 * music you add, where the library's own settings are; only the app's hub can do it, so it shows only there.
 */

import { useEffect, useState } from "react";
import { Button } from "@discovery/cassette-kit";
import { Setting } from "@/app/settings/_parts/parts";
import { findLyrics, lyricsGoing, lyricsWords, stopLyrics, useLyricsRun, type LyricsRun } from "@/lib/lyrics-remote";
import { inDesktopApp } from "@/lib/open-outside";
import { tell } from "@/lib/ask";

/** `preview`: the stand-in page draws the row on a run of its own (proto/account-panes ?lyrics=), and presses do nothing. */
export function FindLyricsSetting({ preview }: { preview?: LyricsRun } = {}) {
  const [inApp, setInApp] = useState(!!preview);
  const live = useLyricsRun();
  useEffect(() => {
    if (!preview) setInApp(inDesktopApp());
  }, [preview]);
  const run = preview ?? live.run;
  const refresh = preview ? async () => {} : live.refresh;
  // a hub older than Find lyrics answers nothing, and then the row isn't offered
  if (!inApp || !run) return null;

  const going = lyricsGoing(run);
  // what it does, until a library run has something to say (a disc's own run says it on the disc's page)
  const line = run.state === "idle" || run.scope === "rip" ? "Saves each song's words beside it, from LRCLIB. Never changes a song." : lyricsWords(run);

  return (
    <Setting
      name="Find lyrics for my library"
      find="find-lyrics"
      value={line}
      end={
        <Button
          look="line"
          onClick={async () => {
            if (preview) return;
            if (going) {
              await stopLyrics();
            } else {
              const r = await findLyrics("library");
              if (!r.ok) void tell(r.error ?? "Cassette couldn't find lyrics.");
            }
            void refresh();
          }}
          disabled={run.state === "stopping"}
          states={["Find lyrics", "Stop", "Stopping…"]}
        >
          {run.state === "stopping" ? "Stopping…" : going ? "Stop" : "Find lyrics"}
        </Button>
      }
    />
  );
}
