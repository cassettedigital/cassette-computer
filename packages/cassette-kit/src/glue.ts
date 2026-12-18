/**
 * A heading's last line never holds only one or two of its words (the founder, 2026-12-16: "it also looks bad when
 * there's just like... 1 or 2 words hanging over the edge"), and its lines fill rather than come out even ("to me it
 * looks weird when they're TOO evened out"; C-head-fills-its-line). So its last three words are held together with
 * no-break spaces, wherever the three fit the narrowest line the heading is ever set on and take no more than two fifths
 * of its words' width (more, and a heading broken before them comes out even, or with its longer line last: the founder,
 * 2026-12-17, "A nice ~70/30, ~60/40 look way better than a perfect 50/50 split"); else its last two, wherever the pair
 * fits, as before (discover-type round 6, the navigator, 2026-12-16: "RECORD FROM", "the
 * Machine", "Lizard Wizard"). Its capitals are held so, and its name on its own; across the two only for a one-word
 * answer, where holding it to the capitals' last words leaves fewer words alone on a line (glueEnd: "BLACK EMPEROR
 * record"), since a name, or a style word, on its own line is the heading's second voice, as in the founder's drawing
 * of A. The text is chosen as the heading renders, on the server as in the browser, so every engine breaks it in the
 * same places and nothing is measured or moved once the page is drawn (round 5's fit was: it stacked a name beside its
 * capitals at a phone's widths and never fitted again as a window widened; `text-wrap: pretty` breaks differently in
 * WebKit, the Mac window's, and Chromium, the website's and the Windows window's).
 *
 * Whether a run fits is read off its letters' widths, measured, never a count of letters guessed: a count small enough
 * for the widest letters (the name's M, 0.97em) holds six letters, and would never hold "the Machine" (5.16em). The
 * narrowest line is the website's at 375, a phone: a shelf head's 209px beside its key and its two paddles, the name
 * at 28.8px and the capitals at 24px (Chrome 148, discover-type round 6). There a name with its menu's chevron (19px)
 * has 6.59em and the capitals 8.70em; every wider page and every window gives both 16em or more. Each letter's
 * advance in the heading's own face is read off a canvas in that face and rounded up to a hundredth of an em, so a
 * run's sum reads up to 1.1% wider than it is drawn (kerning only narrows it), never narrower. A letter not in the
 * table counts as the face's widest; an accented one as its letter.
 */

const NBSP = "\u00a0";

/** A face's letters, each one's advance in hundredths of an em, and the room a pair has at the narrowest line. */
type Face = { letters: string; em: readonly number[]; widest: number; room: number; px: number };

/** The name's face (Newsreader italic 500, the head's --head-voice), at 28.8px on a phone. */
const NAME: Face = {
  letters: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&+'’!?.,:;-–()/$ ",
  em: [
    70, 65, 69, 76, 64, 59, 75, 79, 35, 44, 72, 59, 97, 75, 77, 61, 76, 66, 56, 65, 75, 68, 95, 70, 67, 63, 52, 49, 40, 53, 42, 33, 45, 53, 31, 28, 51, 28, 80, 57, 48, 54, 49, 43, 37, 34, 54,
    50, 71, 51, 50, 44, 59, 59, 59, 59, 59, 59, 59, 66, 59, 59, 70, 52, 20, 25, 28, 47, 24, 24, 27, 27, 35, 50, 29, 29, 41, 59, 23,
  ],
  widest: 97,
  room: 659,
  px: 28.8,
};

/** The capitals' face (Barlow Condensed 800, uppercase, the head's tracking), at 24px on a phone. */
const CAPS: Face = {
  letters: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&+'’!?.,:;-–()/$ ",
  em: [
    50, 47, 46, 47, 44, 42, 47, 48, 23, 46, 50, 43, 55, 52, 47, 47, 46, 48, 45, 48, 47, 50, 70, 48, 49, 41, 45, 29, 45, 44, 50, 44, 45, 42, 44, 44, 62, 43, 18, 21, 28, 46, 23, 22, 29, 24, 33, 38,
    34, 34, 44, 45, 19,
  ],
  widest: 70,
  room: 870,
  px: 24,
};

/** A run of words' width in hundredths of an em. */
function width(text: string, face: Face): number {
  let w = 0;
  // a name's marks (names.ts) draw nothing
  for (const c of text.normalize("NFD").replace(/[\u0300-\u036f\u2068\u2069]/g, "")) {
    const i = face.letters.indexOf(c);
    w += i < 0 ? face.widest : face.em[i];
  }
  return w;
}

/** The most words a heading's last line is held to: three, so it never holds only one or two. */
export const TAIL_WORDS = 3;

/** The most of a heading's words' width three held words may take: two fifths, so a heading broken before them reads
    60/40 or fuller, never evened out (the founder, 2026-12-17: "A nice ~70/30, ~60/40 look way better than a perfect
    50/50 split"; C-head-sixty-forty). Wider, two are held, since one alone hangs ("not letting just one line hang"). */
export const TAIL_SHARE = 0.4;

/** The room a joined answer has (glueEnd's join), in the capitals' em: under the narrowest line a shelf head is set on
    from JOIN_FROM up and in every window: the website's at 560, 394px (16.4em) beside its key and paddles, and the
    window's at 980, its rail folded and its side view docked, 16em beside a shelf's paddles (the window's 985 reads
    16.27em, the website's 768 24em, the account pane's 985 27em; Chrome 148, the shelf and pane plans, 2026-12-16). */
export const WIDE_EM = 15;

/** The page width a joined answer joins from (heads.module.css): under it, a phone, the word goes whole onto its own
    line (a shelf head's line there is its width less 166px, 15em of the capitals at 526). */
export const JOIN_FROM = 560;

/** How finely the lines a run may be set on are stepped, from the narrowest up, in hundredths of an em. */
const STEP = 5;

/** How many lines hold one word alone, summed over every line width from the room up to the run on one line, the run's
    pieces (each as wide as ws, of ns words, held together) broken where they fill each line. */
function alone(ws: number[], ns: number[], space: number, room: number, step: number): number {
  const full = ws.reduce((a, b) => a + b, 0) + space * (ws.length - 1);
  let lone = 0;
  for (let line = room; line < full; line += step) {
    let at = -space;
    let words = 0;
    for (let i = 0; i < ws.length; i++) {
      if (at + space + ws[i] > line && words) {
        if (words === 1) lone++;
        at = -space;
        words = 0;
      }
      at += space + ws[i];
      words += ns[i];
    }
    if (words === 1) lone++;
  }
  return lone;
}

/** The text with its last words held together: three where they fit the face's room and take no more than TAIL_SHARE
    of its width, else two where they fit the room, whichever leaves fewer words alone on a line at every width a line is
    set at (three where it is the same); as it was where neither fits. Spaces round it are kept. Two at most where
    the run isn't the heading's last (most): its capitals before a name, or its lead. */
function glue(text: string, face: Face, upper: boolean, most: number): string {
  const before = /^ */.exec(text)![0];
  const after = / *$/.exec(text.slice(before.length))![0];
  const words = text.slice(before.length, text.length - after.length).split(/ +/).filter(Boolean);
  const wide = (run: string) => width(upper ? run.toUpperCase() : run, face);
  const all = wide(words.join(" "));
  const space = width(" ", face);
  let best: { n: number; lone: number } | null = null;
  for (let n = Math.min(most, words.length); n >= 2; n--) {
    const w = wide(words.slice(-n).join(" "));
    if (w > face.room || (n > 2 && w > TAIL_SHARE * all)) continue;
    const ws = [...words.slice(0, -n).map(wide), w];
    const lone = alone(ws, [...words.slice(0, -n).map(() => 1), n], space, face.room, STEP);
    if (!best || lone < best.lone) best = { n, lone };
  }
  if (!best) return text;
  return before + [...words.slice(0, -best.n), words.slice(-best.n).join(NBSP)].join(" ") + after;
}

/** A heading's capitals and the short answer after them (one or two words: "If you can't get enough of the new
    GODSPEED YOU! BLACK EMPEROR record"), the answer's words held together and, where that leaves fewer words alone on
    a line at every width a phone's line is set at, held to the capitals' last words too: three words where they fit
    the name's room and take no more than TAIL_SHARE of the heading, else two. Where it leaves as many, each is held on
    its own, as before: a name or a word on its own line under its capitals (the founder's A, C-head-fills-its-line), so
    "ARTISTS LIKE / Radiohead" stays. Measured in pixels at the phone's sizes, the two faces' widths summed. held says
    the answer is held to the capitals: the heading sets it inline, so the no-break space between them holds (a break
    is always allowed beside an inline-block, even at a no-break space).
    join says a one-word answer that isn't held so joins the capitals' last words from JOIN_FROM up, where every line
    has room for them (the founder, 2026-12-16, of "...BLACK LANTERNS' / post-rock": "Join it where it fits";
    C-head-answer-joins): the capitals' last piece where the line they make takes no more than TAIL_SHARE of the
    heading, else their last word alone, where the two take no more than half of it (the founder, 2026-12-17: "A nice
    ~70/30, ~60/40 look way better than a perfect 50/50 split"; C-head-sixty-forty: "ALBUMS LIKE GODSPEED YOU! BLACK /
    LANTERNS' post-rock"). They fit WIDE_EM, a capital stays before them, and joined they leave no more words alone at
    any width from WIDE_EM up. letGo is then where in the capitals their last piece lets go of its last word: the
    no-break space the heading draws as a space where the two join and keeps on a phone, where the word goes whole
    onto its own line and the capitals' last line holds two (-1: none let go). */
export function glueEnd(capitals: string, answer: string): { capitals: string; answer: string; held: boolean; join: boolean; letGo: number } {
  const own = { capitals: glueCaps(capitals, 2), answer: glueName(answer), held: false, join: false, letGo: -1 };
  const cw = capitals.split(/ +/).filter(Boolean);
  const aw = answer.split(/ +/).filter(Boolean);
  if (!cw.length || !aw.length || aw.length >= TAIL_WORDS || /^ | $/.test(capitals)) return own;
  const caps = (run: string) => (width(run.replace(/\u00a0/g, " ").toUpperCase(), CAPS) * CAPS.px) / 100;
  const ans = (width(aw.join(" "), NAME) * NAME.px) / 100;
  const space = caps(" ");
  const all = caps(cw.join(" ")) + space + ans;
  const line = (CAPS.room * CAPS.px) / 100;
  const room = (NAME.room * NAME.px) / 100;
  // as it was: the capitals' own pieces, as glueCaps holds them, then the answer whole
  const pieces = own.capitals.split(" ");
  const was = alone([...pieces.map(caps), ans], [...pieces.map((p) => p.split(NBSP).length), aw.length], space, line, 1);
  let best = { k: 0, lone: was, rank: 1 };
  for (let k = Math.min(TAIL_WORDS - aw.length, cw.length); k >= 1; k--) {
    const tail = caps(cw.slice(-k).join(" ")) + space + ans;
    if (tail > room || (k + aw.length > 2 && tail > TAIL_SHARE * all)) continue;
    const lone = alone([...cw.slice(0, -k).map(caps), tail], [...cw.slice(0, -k).map(() => 1), k + aw.length], space, line, 1);
    // on a tie: three held, then as it was, then two held
    const rank = k + aw.length >= TAIL_WORDS ? 0 : 2;
    if (lone < best.lone || (lone === best.lone && rank < best.rank)) best = { k, lone, rank };
  }
  if (best.k) return { capitals: [...cw.slice(0, -best.k), cw.slice(-best.k).join(NBSP)].join(" "), answer: aw.join(NBSP), held: true, join: false, letGo: -1 };
  // not held at a phone's widths: a one-word answer joins the capitals' last words where every line has room for them
  if (aw.length !== 1) return own;
  const wide = WIDE_EM * CAPS.px;
  const n = (p: string) => p.split(NBSP).length;
  const before = pieces.slice(0, -1);
  const last = pieces[pieces.length - 1].split(NBSP);
  const apart = alone([...pieces.map(caps), ans], [...pieces.map(n), 1], space, wide, 1);
  // the last piece whole, then its last word alone (its others let go, each a word of its own)
  for (const k of last.length > 1 ? [last.length, 1] : [1]) {
    const chain = caps(last.slice(-k).join(" ")) + space + ans;
    if (chain > wide || cw.length - k < 1 || chain > (k + 1 > 2 ? TAIL_SHARE : 0.5) * all) continue;
    const kept = last.slice(0, -k);
    const joined = alone([...before.map(caps), ...kept.map(caps), chain], [...before.map(n), ...kept.map(() => 1), k + 1], space, wide, 1);
    if (joined <= apart) return { ...own, join: true, letGo: k < last.length ? own.capitals.lastIndexOf(NBSP) : -1 };
  }
  return own;
}

/** Text in two at a character (glueEnd's letGo), a name marked across it (names.ts's isolates, U+2068 and U+2069)
    closed before it and opened again after, so each part's name is still drawn as written. */
export function splitAt(text: string, at: number): [string, string] {
  const a = text.slice(0, at);
  const b = text.slice(at + 1);
  const open = (a.match(/\u2068/g)?.length ?? 0) > (a.match(/\u2069/g)?.length ?? 0);
  return open ? [a + "\u2069", "\u2068" + b] : [a, b];
}

/** A heading's capitals with their last words held together where they fit: three where they end the heading, two
    (most) where its name follows them on their line, as on main ("RECORD FROM Ring Gizzard & the Lizard Wizard"). */
export const glueCaps = (text: string, most = TAIL_WORDS) => glue(text, CAPS, true, most);

/** A heading's name (its answer, its lead, its menu's word) with its last words held together where they fit: three
    where it ends the heading, two (most) for a lead, which its capitals follow. */
export const glueName = (text: string, most = TAIL_WORDS) => glue(text, NAME, false, most);
