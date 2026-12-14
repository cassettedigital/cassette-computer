import type { AddMode } from "@/lib/library-ingest";

/**
 * The line under "Move music you add": what happens to the files you add now, one line for each answer (round Panes'
 * build, review 1: the switch on moves them, off after a "copy" answer copies them without asking, and with no answer
 * yet the app asks).
 */
export function addMusicLine(mode: AddMode | null): string {
  if (mode === "move") return "Moves into Music's Cassette folder";
  if (mode === "copy") return "Copies into Music's Cassette folder";
  return "Asks the first time";
}
