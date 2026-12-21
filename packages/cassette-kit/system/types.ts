/**
 * The design system's record types (design wave 2, board #1152). Types only, so the records (intent.ts, parts.ts,
 * words.ts) import them with `import type` and plain Node can read the records with its type stripping, the way
 * `pnpm design` does.
 */

/** Every rule, part and change names one or more of these. "The app" means nothing on its own. */
export type Surface = "website" | "panes" | "desktop-mac" | "desktop-windows" | "iphone" | "android" | "email";

/**
 * What a rule can really promise (the proposal's 2.1):
 *   type         the part has no way to express the mistake, so the build fails
 *   check        a script reads the code: refused at commit and push in Cassette's files, red online
 *   probe        caught when a page is drawn (samples, and the daily signed-out run); never gates a push
 *   provisional  written from code or a rebuild, never seen live: counted, never refusing
 *   review       only the founder can judge it, or nothing holds it yet (judged by eye)
 * A rule's level is what its enforcers can hold: type needs a part's props, check a section of the check, a test or a
 * part, probe the probe or the gate (system.test.ts).
 */
export type Level = "type" | "check" | "probe" | "provisional" | "review";

/** What holds a rule. A rule names at least one. */
export type Enforcer =
  /** a part's props: the part's file, from the repository's top */
  | { type: string }
  /** a section of the design check (scripts/ci/design.mjs) */
  | { check: string }
  /** a test file in `pnpm test:design`, from the repository's top */
  | { test: string }
  /** a measure the drawn-page probe takes (scripts/ci/design-probe.mjs) */
  | { probe: string }
  /** a rule of the gate (scripts/ci/design-gate.mjs), which judges every picture `pnpm design shoot` takes */
  | { gate: string }
  /** nothing holds it yet: the wave that builds it, and what will hold it then. Only a proposal's rules (reading.ts's
      READING_PROPOSAL) still name one; a rule in force never does (Landing Taste wave 1, 2026-12-18) */
  | { wave: string; then: string }
  /** no machine can see it: why, and who looks */
  | { seen: string }
  /** a machine could read it, but nothing does today: who judges it by eye, and where (Landing Taste wave 1: a rule
      in force names a real check, a rule of the gate or this, never a placeholder that promises one) */
  | { eye: string };

/**
 * Where the founder's word is. A session can't tell the founder's words from its own, so every entry says where they
 * are, and only these count.
 */
export type Source =
  /** the 11-22 audit page's database (artifact Dcxwv1Fbzn1GD3LZ5RYeX1), as the founder saved it: the collection, the
   *  doc, the moment it was saved (UTC) and the option the founder picked, word for word */
  | { audit: "decisions" | "calls"; doc: string; at: string; choice: string }
  /** the audit's lean on a call the founder left to it ("the other 33 are decided on my lean"), and the day */
  | { lean: string; at: string }
  /** a memory note on the founder's laptop (~/.claude/projects/<this repo>/memory/), and the day the founder said it */
  | { memory: string; date: string }
  /** a doc or a file in git (or the founder's own docs/reference) that records the call, and its day */
  | { doc: string; date: string }
  /** a board card whose top line is the founder's own "DECIDED <date> in Admin: ..." */
  | { card: number };

/**
 * A rule in force.
 *   decided    the founder's own pick, on the audit page or in a memory note, with its date
 *   delegated  decided on the audit's lean because the founder left it to the audit; the founder can take one back
 *              ("Ask me" on the audit page, or a word on a card)
 *   recorded   a call the founder made before the board, written down from its memory note with the day; it stands as
 *              written. The set of recorded entries never grows: a new call comes in through a card (confirmed)
 *   confirmed  the founder's answer is a board card's top line
 */
export type Status = "decided" | "delegated" | "recorded" | "confirmed";

export type Rule = {
  id: string;
  /** the rule, in one line */
  says: string;
  level: Level;
  surfaces: Surface[];
  /** the founder's own words, exactly as said (absent when only a picked option or a session's summary exists) */
  words?: string;
  /** the day the founder said it, YYYY-MM-DD (the founder's own day, Central time) */
  date: string;
  status: Status;
  source: Source[];
  enforcedBy: Enforcer[];
  /** what it replaced: an older call, or the audit's lean */
  overrides?: string;
  /** other calls this one settles */
  answers?: string[];
  /** named places it doesn't hold, each with why */
  exceptions?: string[];
};

/** A call only the founder makes. Until they do, a session holds today's look and never picks an option. */
export type Open = {
  id: string;
  question: string;
  options?: string[];
  /** what a session does meanwhile */
  meanwhile: string;
  /** files a session may not change the look of while the call is open (from the repository's top) */
  freezes: string[];
  /** the day it was put to the founder, or "not yet: <why>" */
  asked: string;
  card?: number;
  source: Source[];
  /** calls it withdraws */
  withdraws?: string[];
};

/** A one-off kept on purpose: don't fix it, don't spread it (a second page asks the founder on a card, D6). */
export type Kept = {
  id: string;
  what: string;
  /** where it may live, from the repository's top; a path ending in "/" is a folder */
  files: string[];
  why: string;
  date: string;
  status: Status;
  source: Source[];
  fate: "keep" | "debt" | "promote";
  /** the part it becomes, for a one-off to promote */
  promoteTo?: string;
};

/**
 * A moment: a one-off event face with its own look on purpose (the radio night's taped flyer), which the design gate
 * reads as "moment" instead of fail, so a real failure beside it still shows. Naming one is the founder's alone: it
 * needs their own words and the day, and system.test.ts refuses an entry without them.
 */
export type Moment = {
  id: string;
  /** what it is, in plain words */
  what: string;
  /** the attribute value on the moment's own root element (`data-moment="<marker>"`), which is how a drawn page says
   *  "this is a moment"; absent when no drawn page carries one yet (the gate then reads the page as it always did) */
  marker?: string;
  /** the files that draw it, from the repository's top; a path ending in "/" is a folder */
  files: string[];
  /** stylesheets among its files whose pointed lift is kept (the design check's `lifts` section reads this) */
  keepsLifts?: string[];
  /** the founder's own words, exactly as said */
  words: string;
  /** the day the founder said it, YYYY-MM-DD */
  date: string;
  source: Source[];
};

/** What a retired look leaves behind in the code, so it can be found and never rebuilt. */
export type Tell = {
  /** a regular expression's source, matched across a file's whole text */
  pattern: string;
  flags?: string;
  in: "code" | "comments" | "copy";
  /** only in files whose path starts with this (from the repository's top) */
  files?: string;
};

/** A look the founder turned down. Never rebuild it; what still draws it is debt. */
export type Retired = {
  id: string;
  was: string;
  /** the day it was retired */
  retired: string;
  words?: string;
  source: Source[];
  replacedBy: string[];
  tells: Tell[];
};

/** A call taken back by the founder, kept so no session builds on it. */
export type Withdrawn = {
  id: string;
  was: string;
  withdrawn: string;
  source: Source[];
  replacedBy: string;
};

/**
 * A rule of the reading pages (the guides, the essays, Help, the journal), from the founder's 2026-11-26 picks (board
 * #1155): the grid, the rhythm and the section kinds a page fills. The layout call itself, reading.layout, is marked
 * decided by design wave 5's stop 4; these hold every new case meanwhile (the gate, board #1253).
 */
export type ReadingRule = {
  id: string;
  part: "grid" | "rhythm" | "kinds" | "heads" | "quotes";
  says: string;
  level: Level;
  enforcedBy: Enforcer[];
  /** a proposed rule (READING_PROPOSAL): the rules in force it would replace, if the founder picks it */
  replaces?: string[];
};

/** A kind of section a reading page is made of: its slots, in order, and what limits it. */
export type ReadingKind = { kind: string; slots: string; limits: string };

/** One of the reading pages' gaps, by what it separates. */
export type ReadingGap = { gap: string; computer: number; phone: number; for: string };

/**
 * A design principle (the founder's yes, 2026-12-17): the layer above the rules. A new case is judged by its principle
 * first; every rule in force names the principle it serves by sitting in one principle's `gathers`.
 */
export type Principle = {
  n: number;
  id: string;
  name: string;
  /** the one line to remember */
  line: string;
  /** what it asks of a screen */
  asks: string[];
  /** the founder's words behind it, exactly as said; relayed: passed on by the design navigator, in their words */
  words: { said: string; date: string; relayed?: true }[];
  /** the rules in force it gathers, by id */
  gathers: string[];
  /** lines it asks for that rest on the founder's words in a memory note but are no rule yet: a board card makes one */
  notYet?: string[];
};

/** Where two principles pull against each other, and what settles it: a rule, or the founder's call still to make. */
export type Pull = {
  between: string;
  shows: string;
  resolves: string;
  /** the rule that settles it; absent while the reading is the founder's to make */
  settledBy?: string[];
};
