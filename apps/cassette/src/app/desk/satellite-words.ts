/**
 * What a computer that isn't the main one says about itself, every state's words in one place (round satellite, the
 * founder 2026-12-13: glanceable, this computer first, "this is just receiving from your hub"). The window's parts
 * (ThisComputer.tsx, the sidebar's Devices line) only read these; satellite-words.test.ts holds every line, so the
 * restart screen can never again say this computer is receiving right after it was made the main one (BUG-1368).
 *
 * The hub says what this computer is (sidecar satellite.go, GET /api/satellite/status):
 *
 *   satellite  it receives the account's music from the main computer: "Receiving from Windows PC", and how it's going
 *   spare      signed in, holding nothing, said "not now": "Not receiving from Windows PC"
 *   main       says nothing
 *
 * Pure: no React, no database.
 */

export type ComputerRole = "main" | "satellite" | "spare";

/** What the hub says this computer is (sidecar satellite.go handleSatelliteStatus). */
export type ComputerStatus = {
  role: ComputerRole;
  main: string;
  declined?: boolean;
  library?: { songs: number; records: number };
  here?: { songs: number; records: number };
  libraryBytes?: number | null;
  freeBytes?: number;
  /** whether the main computer's music server answered lately; absent while the hub can't tell yet */
  mainReachable?: boolean | null;
  /** the main computer said, within the last minute, that it will take this computer's music (sidecar send-home.go):
   *  the only thing that makes the window offer to send a drop or a rip home */
  canSend?: boolean;
  syncing?: boolean;
  full?: boolean;
  pending?: number;
  progress?: { done: number; total: number; current?: string; phase?: string };
  lastFillAt?: string;
  /** the hub's last trouble, its own words: read for its kind only, never shown */
  error?: string;
};

/** The switch's counts (the hub's /api/satellite/preview, the cloud's player-satellite-rules switchCounts). */
export type SwitchCounts = {
  librarySongs: number;
  libraryRecords: number;
  hereRecords: number;
  hereSongs: number;
  onlyOnMainRecords: number;
  phonesLoseRecords: number;
  mayBecomeMain: boolean;
};

export type Light = "live" | "idle" | "offline";

export const records = (n: number) => `${n.toLocaleString()} ${n === 1 ? "record" : "records"}`;

/** The main computer as people see it. */
export const mainName = (s: Pick<ComputerStatus, "main">) => s.main || "your main computer";

/**
 * The greeting knows what the main computer holds: the hub has heard the library's counts from the cloud. Until then
 * (the window asks about two seconds before the hub has its sign-in) the greeting waits and the window asks again
 * soon, rather than saying the library is empty (BUG-1299, card #1410).
 */
export const greetingKnows = (s: ComputerStatus) => s.role !== "spare" || s.library != null;

/** The main computer can't be reached: the hub says so, or its last copy couldn't find it. */
export const isAway = (s: ComputerStatus) => s.mainReachable === false || /^Can't reach/.test(s.error ?? "");

/** This computer has no room for what's left to copy. */
export const isFull = (s: ComputerStatus) => !!s.full || /^Not enough room/.test(s.error ?? "");

export type LineWords = {
  /** the row's name: what this computer is doing */
  name: string;
  /** how it's going, under the name; null while the hub doesn't know the library yet (BUG-1299) */
  value: string | null;
  /** the sidebar's Devices line: only while something is moving or paused */
  side: string | null;
  /** the main computer's light: answering, or away */
  light: Light;
};

/** Home's one line, and the same line on Devices: this computer first, then how it's going. */
export function lineWords(s: ComputerStatus): LineWords {
  const main = mainName(s);
  const light: Light = isAway(s) ? "offline" : "live";
  if (s.role === "spare") return { name: `Not receiving from ${main}`, value: "Your music stays there", side: null, light };
  const name = `Receiving from ${main}`;
  if (isAway(s)) return { name, value: `Paused while ${main} is away`, side: "Paused", light };
  if (isFull(s)) return { name, value: "Paused: this computer is full", side: "Full", light };
  if (!s.library) return { name, value: null, side: null, light };
  const left = Math.max(0, s.library.records - (s.here?.records ?? 0));
  if (left > 0) return { name, value: `${records(left)} on the way`, side: `Receiving ${left.toLocaleString()}`, light };
  return { name, value: "Up to date", side: null, light };
}

/** The passing word after × on Home. */
export const HIDDEN_WORD = "Hidden. Devices can show it again.";

/** Devices: this computer's rows. */
export const SHOW_ON_HOME = "Show on Home";
export const MAIN_ROW = "Main computer";
export const SWITCH_KEY = "Make this computer main…";
export const BRING_KEY = "Bring my music here";

/** The whole window while the hub starts again for its new role: why decides the words (BUG-1368). */
export function startingWords(why: "join" | "main", main: string): { head: string; line: string } {
  return why === "main"
    ? { head: "Making this your main computer", line: `Cassette is starting again with the music on this computer. ${main} keeps every file.` }
    : { head: "Getting ready", line: `This computer is setting up to receive your music from ${main}.` };
}

/** The passing word once this computer has started again as the main one. */
export const MADE_MAIN_WORD = "This is your main computer now.";

export type SwitchWords = {
  title: string;
  line?: string;
  /** the counts, label then what happens, when the switch is offered */
  facts?: [string, string][];
  /** the switch is offered (the cloud holds the same quarter line, player-satellite-rules mayBecomeMain) */
  offered: boolean;
  /** something leaves the library or the phones: the switch key wears the danger colour */
  loses: boolean;
};

export const MAKE_KEY = "Make this my main computer";
export const keepKey = (main: string) => `Keep ${main} as main`;

/** The switch, asked in a dialog: the counts first; under the quarter line it only says why. */
export function switchWords(role: ComputerRole, main: string, counts: SwitchCounts | null, failed = false): SwitchWords {
  const title = "Make this your main computer?";
  if (!counts) return { title, line: failed ? "Cassette couldn't count what's on this computer just now." : "Counting what's on this computer…", offered: false, loses: false };
  const empties = "As your main computer it would empty your library and your phones.";
  if (!counts.mayBecomeMain || counts.hereRecords === 0) {
    if (role === "satellite") {
      return { title: "Not enough of your music is here yet", line: `This computer has ${counts.hereRecords} of your ${records(counts.libraryRecords)}. ${empties}`, offered: false, loses: false };
    }
    return { title: counts.hereRecords === 0 ? "This computer has none of your music" : "This computer has only a little of your music", line: empties, offered: false, loses: false };
  }
  const leave = counts.onlyOnMainRecords;
  const lose = counts.phonesLoseRecords;
  return {
    title,
    facts: [
      ["Your library", `The ${records(counts.hereRecords)} on this computer.${leave > 0 ? ` ${leave.toLocaleString()} leave it.` : ""}`],
      [main, "Keeps every file, and gets its music from this computer."],
      ["Your phones", lose === 0 ? "Keep everything they have." : `Lose ${records(lose)} that leave your library.`],
    ],
    offered: true,
    loses: leave > 0 || lose > 0,
  };
}

/* ── adding music on a computer that isn't the main one: sent home, only when sure (the founder, 2026-12-13: "We should
      ONLY offer to send when we're confident we can do it") ── */

import type { DiscLook } from "./disc/look";

/** What the window knows to send music home: null on the main computer. */
export type SendHome = { main: string; canSend: boolean; away: boolean };

export function sendHomeOf(s: ComputerStatus | null | undefined): SendHome | null {
  if (!s || s.role === "main") return null;
  return { main: mainName(s), canSend: s.role === "satellite" && !!s.canSend, away: isAway(s) };
}

/** The whole-window veil while music is dragged in: an offer only when sure, else the plain true thing. */
export function dropWords(h: SendHome): { title: string; line: string } {
  if (h.canSend) return { title: `Drop to send to ${h.main}`, line: "A copy comes back here." };
  if (h.away) return { title: `${h.main} is away`, line: "Turn it on to add this music." };
  return { title: `Add this music on ${h.main}`, line: "It comes here by itself." };
}

/** Songs the main computer already had: the count leads, so a long computer name can never push it out of its seat. */
const alreadyThere = (n: number) => `${n} ${n === 1 ? "was" : "were"} already there`;

/** The add note's words while a drop goes home (the window's foot, Devices' card): verb, then the line. Once done it
 *  says what really happened: the main computer never replaces its own copy of a song, so a song it already had in
 *  another copy is "kept", never "sent" (the security read, 2026-12-13). */
export function sendNoteWords(
  h: SendHome,
  phase: "sending" | "done" | "error",
  done: number,
  total: number,
  end?: { landed?: number; kept?: number },
): { verb: string; line: string } {
  if (phase === "done") {
    const kept = end?.kept ?? 0;
    if (end?.landed === 0) return { verb: "Already there", line: kept > 0 ? `${h.main} kept its own copy` : `${h.main} has these songs` };
    if (kept > 0) return { verb: "Sent", line: alreadyThere(kept) };
    return { verb: "Sent", line: "A copy comes here next" };
  }
  if (phase === "error") return { verb: "Couldn't send", line: `Add it on ${h.main}` };
  return { verb: "Sending", line: `${done} of ${total} ${total === 1 ? "song" : "songs"} to ${h.main}` };
}

/** The disc's rip key, named for what it does here. */
export function ripKeyWord(h: SendHome): string {
  if (h.canSend) return `Rip and send to ${h.main}`;
  if (h.away) return `Turn on ${h.main} to rip`;
  return `Rip it on ${h.main}`;
}

/** How a rip's send home ended (the hub's rip status): "had" when the main computer kept its own copy of every song. */
export type SendEnd = { sendEnd?: "sent" | "had" | "failed" | "unsure"; kept?: number };

/** The disc row's short line on a computer that sends its rips home. Its seat is narrowest in a window 1200 wide or
 *  less, where the sidebar keeps its least width: 56px, eight letters of the line's type, six beside the done tick
 *  (the pictures of 2026-12-16: "Didn't go" and "Can't send" were clipped there; 2026-12-13's were drawn at 1280). */
export function sendRowLine(h: SendHome, state: string, sure: boolean, end?: SendEnd): string | null {
  if (state === "registering") return "Sending…";
  if (state === "done") return end?.sendEnd === "had" ? "Had it" : "Sent";
  if (state === "error" && end?.sendEnd === "unsure") return "Not sure";
  if (state === "error" && end?.sendEnd === "failed") return "Not sent";
  if ((state === "matched" || state === "confirm") && sure && !h.canSend) return "Not now";
  return null;
}

/** The passing word when a rip has gone home, or found the main computer already had it. */
export function sentRipWord(album: string, h: SendHome, end?: SendEnd): string {
  if (end?.sendEnd === "had") return `${h.main} already has its own ${album}`;
  // no album name here: the disc row beside it names the disc, and the toast holds one line of about forty letters
  if ((end?.kept ?? 0) > 0) return `Sent to ${h.main}. ${alreadyThere(end!.kept!)}.`;
  return `${album} went to ${h.main}`;
}

/** The passing word when a drop couldn't go home: nothing was kept, so it says where to add it. */
export const sendFailedWord = (h: SendHome, tooMuch?: boolean) =>
  tooMuch ? `Too much for one send. Add it on ${h.main}.` : `Couldn't send that. Add it on ${h.main}.`;

/** The passing word when a drop's send ended without an answer (a hub stopped mid-send): it may be there already, so
 *  it says to look before adding it again, never that it failed. */
export const sendUnsureWord = (h: SendHome) => `Not sure it reached ${h.main}. Look there.`;

/** The disc page on a computer that sends its rips home: its passing line says where the rip went, never "your
 *  library" (this computer's library is what comes back from the main one). The key's word and whether it can be pressed
 *  come with it (ripKeyWord, canSend). */
export function sendLook(look: DiscLook, h: SendHome, end?: SendEnd): DiscLook {
  const words = look.line?.words;
  // lyrics are found where the songs live: the main computer, once they've gone home
  if (look.line?.link?.to === "lyrics") return { ...look, line: { words: look.line.words } };
  if (words === "Adding to your library") return { ...look, line: { words: `Sending to ${h.main}` } };
  // the line's seat holds what "In your library in a moment" does, and a little more; a count always comes first
  if (words === "In your library in a moment") {
    if (end?.sendEnd === "had") return { ...look, line: { words: `${h.main} kept its own copy` } };
    if ((end?.kept ?? 0) > 0) return { ...look, line: { words: `Sent. ${alreadyThere(end!.kept!)}` } };
    return { ...look, line: { words: `Sent to ${h.main}` } };
  }
  // the disc was read; it was the send that didn't go, or whose answer never came
  if (end?.sendEnd === "failed") return { ...look, line: { words: `Couldn't send it to ${h.main}` } };
  if (end?.sendEnd === "unsure") return { ...look, line: { words: `Not sure it reached ${h.main}` } };
  // nothing offered: the line says why, and keeps its "Not this album?"
  if (!h.canSend && look.key1.act === "rip") return { ...look, line: { words: h.away ? `${h.main} is away` : `Rip it on ${h.main}`, link: look.line?.link } };
  return look;
}

/** The disc page's rip key, in the seat "Rip to library" fits; the row's tip says the rest (ripKeyWord). */
export const RIP_SEND_WORD = "Rip and send";
