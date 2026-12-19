"use client";

/**
 * One row of the window's library (the rail's foot: your playlists, your stations, the records you've played lately), in
 * a file of its own so the state plans draw the real row (library.states.tsx, play-keys.states.tsx) with a stand-in
 * side view, and library-row.test.mjs clicks and focuses it there.
 *
 * These rows are the one place the window's rule bends (the founder, 2026-11-06: "things open in the center when you
 * click on the title / word; everything else is just a selection of an asset"). Here the name selects too, as a
 * station's always did (the founder, 2026-12-18, on 0.5.62-dev.3: "Let's just always make that one go to the right
 * rail, yeah?"): a click anywhere on the row shows it in the side view, and only the play symbol at the row's end does
 * something else, it plays. The art's click reaches the whole row (desk.module.css; the founder, 2026-12-15: "I get
 * hover states but I can't actually click on any of these things except to play them"). Opening the page lives in the
 * row's right-click menu (Sidebar.tsx: "Open the playlist", "Go to the album"; a station has no page). Focused from the
 * keyboard, the art rings the whole row and the name rings itself. Folded to its icons, the art selects. A playlist row
 * takes songs or an album dragged onto it from anywhere in the window (drag.tsx). Everywhere else in the window the
 * name still opens.
 */
import type { MouseEvent, ReactNode } from "react";
import { fromGlyph, PlayKey, Waveform, WithNames, type MenuEntry } from "@discovery/cassette-kit";
import { useAside, type Look } from "./DeskShell";
import { useDragOver } from "./drag";
import d from "./desk.module.css";

export type LibraryKind = "playlist" | "station" | "record";

export type LibraryItem = {
  key: string;
  kind: LibraryKind;
  title: string;
  line: string;
  /** what the side view looks into when the row is selected (anywhere on the row but its play key, its name too) */
  look: Look;
  /** a playlist takes songs dragged out of the side view */
  playlist?: { id: string; name: string };
  art: ReactNode;
  /** this item's music is what's on now */
  on: boolean;
  live: boolean;
  play: () => void;
  menu: MenuEntry[];
};

/** Each kind's word before a row's line, while the switch shows every kind. */
export const KIND_WORD: Record<LibraryKind, string> = { playlist: "Playlist", station: "Station", record: "Album" };

export function LibraryRow({ i, slim, kindWord, onMenu }: { i: LibraryItem; slim: boolean; kindWord: string | null; onMenu: (e: MouseEvent) => void }) {
  const aside = useAside();
  const dropping = useDragOver(i.playlist?.id ?? null);
  return (
    <li
      className={d.libItem}
      data-on={i.on || undefined}
      data-look={aside.showing(i.look) || undefined}
      data-drop-playlist={i.playlist?.id}
      data-drop={dropping || undefined}
      onContextMenu={onMenu}
    >
      <button type="button" className={d.libArt} data-kind={i.kind} aria-label={`Show ${i.title}`} onClick={() => aside.select(i.look)} title={slim ? i.title : undefined}>
        {i.art}
        {i.on && (
          <span className={d.libArtKey} aria-hidden="true">
            <Waveform live={i.live} />
          </span>
        )}
      </button>
      {!slim && (
        <>
          <span className={d.libText}>
            <button type="button" className={d.libTitle} onClick={() => aside.select(i.look)}>
              {i.title}
            </button>
            <span className={d.libLine}>
              {kindWord ? `${kindWord} · ` : ""}
              <WithNames text={i.line} />
            </span>
          </span>
          <span className={d.libPlay}>
            <PlayKey job="row" {...fromGlyph(i.on && i.live ? (i.kind === "station" ? "stop" : "pause") : "play")} label={i.on && i.live ? `Pause ${i.title}` : `Play ${i.title}`} onPress={i.play} />
          </span>
        </>
      )}
    </li>
  );
}
