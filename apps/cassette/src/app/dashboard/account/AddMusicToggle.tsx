"use client";

/**
 * Move or copy the music you add (the founder, 2026-11-06). The desktop app asks the first time anyone adds music
 * and keeps the answer on this computer (lib/library-ingest savedAddMode); this is where it changes. Only the app
 * can move a file, so the setting shows only there.
 */

import { useEffect, useState } from "react";
import { Toggle } from "@discovery/cassette-kit";
import { saveAddMode, savedAddMode, type AddMode } from "@/lib/library-ingest";
import { inDesktopApp } from "@/lib/open-outside";
import { Setting } from "@/app/settings/_parts/parts";
import { addMusicLine } from "./add-music-line";

export function AddMusicToggle({ preview }: { preview?: { mode: AddMode | null } } = {}) {
  const [shown, setShown] = useState(!!preview);
  const [mode, setMode] = useState<AddMode | null>(preview?.mode ?? null);
  useEffect(() => {
    // the stand-in page draws it in a browser, on an answer of its own, and keeps nothing
    if (preview) return;
    setShown(inDesktopApp());
    setMode(savedAddMode());
  }, [preview]);
  if (!shown) return null;

  // what it does now, on the line under its name (round Panes: never a paragraph under it, W1): each answer its own
  const line = addMusicLine(mode);

  return (
    <Setting
      name="Move music you add"
      find="add-music"
      value={line}
      end={
        <Toggle
          on={mode === "move"}
          label="Move music you add"
          onChange={(on) => {
            const next: AddMode = on ? "move" : "copy";
            if (!preview) saveAddMode(next);
            setMode(next);
          }}
        />
      }
    />
  );
}
