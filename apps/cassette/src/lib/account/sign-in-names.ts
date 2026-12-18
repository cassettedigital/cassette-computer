/**
 * What Signed in calls each device, in plain words (round Panes, 2026-12-06): its own name when we keep one, else what
 * it is ("Pixel 8", "Android emulator", "iPhone"), never a raw model string, and never two devices by the same words.
 *
 * What's kept (/api/account/sign-ins): a phone's sign-in has the label and model its app reported (user_devices); a
 * computer's has neither, and the account keeps one computer's name, the main computer's (user_cassette_players, one per
 * account). The name goes to the sign-in that is the main computer's own: the one stamped with its id (`hub`, every
 * computer's sign-in is stamped with its own id at its first request, lib/player-computer-sign-in). With no sign-in stamped so, it goes to a computer
 * only when it is the one signed in (round Panes' build, review 1: by newest use, a satellite could wear the main
 * computer's name, and the main computer read as "Another computer" with Sign out). Any other is "Another computer":
 * we keep nothing that would name it, and it is never given a made-up name.
 */

export type SignInKind = "computer" | "iphone" | "android";

/** A sign-in as read: its kind, for a phone the label and model its app reported, and for a computer what its mark
 *  says: `hub` true when it is stamped as the main computer's own, false when it is stamped as another computer's (a
 *  satellite's), and left out when it carries no computer's mark at all. Newest use first. */
export type SignInRead = { kind: SignInKind; label: string | null; model: string | null; hub?: boolean };

/** An Android emulator reports the SDK's own model ("sdk_gphone64_arm64"). */
const EMULATOR = /\bsdk_g?phone|\bemulator\b|^generic/i;
/** A model the maker's name leads ("Google Pixel 8"): the phone is known by the rest. */
const MAKER = /^(google)\s+(?=pixel\b)/i;
/** A label that is only a code (underscores, or one word of letters and digits run together): not a name to show. */
const CODE = /_|^[a-z]+\d[\w-]*$/i;

export function phoneName(kind: Exclude<SignInKind, "computer">, label: string | null, model: string | null): string {
  const said = [label, model].map((x) => x?.trim() ?? "").filter(Boolean);
  if (said.some((x) => EMULATOR.test(x))) return kind === "iphone" ? "iPhone simulator" : "Android emulator";
  const name = said.map((x) => x.replace(MAKER, "")).find((x) => !CODE.test(x));
  return name ?? (kind === "iphone" ? "iPhone" : "Android phone");
}

/** What a computer is called when nothing names it: words for a computer, never its name. */
const A_COMPUTER = "A computer";
const ANOTHER_COMPUTER = "Another computer";

/** Every sign-in's name, in the order given (newest use first), with the account's one computer name if it has one. */
export function nameSignIns(rows: SignInRead[], computerName: string | null): string[] {
  const computers = rows.filter((r) => r.kind === "computer");
  const stamped = computers.some((r) => r.hub);
  // the main computer's own sign-in: the stamped one; else the only computer signed in, when nothing marks it as
  // another's (a lone satellite never wears the main computer's name, round Panes' build review 2); else none is told
  const isMain = (r: SignInRead) => (stamped ? r.hub === true : computers.length === 1 && r.hub === undefined);
  let unnamed = 0;
  return rows.map((r) => {
    if (r.kind !== "computer") return phoneName(r.kind, r.label, r.model);
    if (isMain(r)) return computerName ?? A_COMPUTER;
    unnamed += 1;
    // none of them the main computer's known: the first reads as a computer, the rest as another
    return !stamped && unnamed === 1 ? A_COMPUTER : ANOTHER_COMPUTER;
  });
}

/** This computer's line in its own window's Signed in: its name, in use now; just "In use now" when nothing names it
 *  (a satellite's own window read "Another computer, in use now", round Panes' build review 2). */
export function thisComputerLine(name: string | null | undefined): string {
  return name && name !== A_COMPUTER && name !== ANOTHER_COMPUTER ? `${name}, in use now` : "In use now";
}

/** When it was last used, in plain words. */
export function lastUsed(at: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(at).getTime()) / 86_400_000);
  if (days < 1) return "Used today";
  if (days < 2) return "Used yesterday";
  return `Last used ${days} days ago`;
}

/** The browser this page is open on, in plain words ("Safari on a Mac"), from its user agent; null if it can't say. On an
 *  iPhone or iPad every browser is Safari underneath and says so, so their own tokens are read first: CriOS (Chrome),
 *  FxiOS (Firefox), EdgiOS (Edge), and EdgA on Android (round Panes' build, review 1). */
export function browserName(ua: string, touch = 0): string | null {
  const browser = /Edg(?:iOS|A)?\//.test(ua)
    ? "Edge"
    : /Firefox\/|FxiOS\//.test(ua)
      ? "Firefox"
      : /Chrome\/|CriOS\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : null;
  const on = /iPhone/.test(ua)
    ? "an iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)
      ? "an iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Macintosh|Mac OS X/.test(ua)
          ? "a Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  if (browser && on) return `${browser} on ${on}`;
  return browser ?? (on ? `A browser on ${on}` : null);
}
