/**
 * How a row of buttons (ActionRow.tsx) fits on one line: the steps it tries, in order, until nothing
 * sticks out past the row's end and no button's words are cut short. Every button says its whole name
 * first. Then a word that only labels a glyph goes (Follow is its plus alone, as it was on a phone beside
 * Preview). Then the play button says "Preview", then it is its glyph alone. Then the names with a short
 * form shorten ("Buy on Barnes & Noble" -> "Buy") and the play button gets its whole name back, then
 * "Preview", then its glyph again. A store's name runs long and says where the money goes, and the play
 * button's glyph says what it does, so Preview gives way before Buy does (the founder, 2026-11-17, of the
 * artist page's record panel). A row marked data-name-last turns that round (D17: on a station's row, Support holds its
 * words longest; Tune in and Save are circles first): once its name shortens, the play key stays a glyph. Past the last step the row squeezes: the named buttons shrink, their words
 * cut short with an ellipsis, rather than any button wrapping onto a second line.
 *
 * The row says which step it is on in its own attributes (data-play, data-names, data-words,
 * data-squeeze) and the buttons' CSS answers them (actionrow.module.css); a button joins in with
 * data-give: "play" (the play button), "name" (a name with a short form, Buy), "word" (a word beside a
 * glyph, Follow). A step that only changes a kind of button the row doesn't have is skipped.
 *
 * The bar (card 1566, the founder, 2026-12-17: "shouldn't we have ALL of the buttons do that, and a convention to
 * match?", picked "Build it live" the same day): on the website a row whose every key has a glyph to fall back on never
 * gives way one key at a time apart. With room, its keys stand apart, whole; at the first give-way they join into one
 * bar (data-bar) that keeps their words, and inside it they give way one part at a time in the house's order. A row
 * with a key that has no glyph to fall back on (a worded "keep" key, a name with no brief) keeps the ladder above, and
 * so does every row in the windows and the panes (data-density="compact"), which this round did not cover. Each key's
 * words go into its data-name, for the name drawn under it when it is pointed at (bar.css).
 *
 * `fitRow` is self-contained on purpose: layout.tsx defines it on the window before first paint
 * (ROW_FIT_SCRIPT) and each row calls it from a one-line script inside itself as the page is read
 * (ROW_FIT_NOW), so a row is drawn at its step from the first frame and nothing changes when the page's
 * code arrives. No imports, no module values, no syntax that compiles to a helper: its own text is the
 * script. The script also watches the row's size and fits it again on any change, because a page that
 * streams in (one with a loading.tsx) is read inside a hidden box and only then put in place, and a hidden
 * row has no width to fit; a resize is answered before the frame is painted. ActionRow takes over the
 * watching once the page's code runs (a window resized, a font arriving, Preview turning to Playing).
 */
export function fitRow(row: HTMLElement): void {
  // [play, names, words]
  const steps = [
    ["whole", "whole", "whole"],
    ["whole", "whole", "glyph"],
    ["short", "whole", "glyph"],
    ["glyph", "whole", "glyph"],
    ["whole", "short", "glyph"],
    ["short", "short", "glyph"],
    ["glyph", "short", "glyph"],
  ];
  const has = [
    !!row.querySelector('[data-give="play"]'),
    !!row.querySelector('[data-give="name"]'),
    !!row.querySelector('[data-give="word"]'),
  ];
  // the row's end is its last key that is drawn: one the page keeps hidden until it knows who is reading (the
  // homepage's Save a seat or Get the apps, until the session answers) has no box, and would always "fit"
  let last: Element | null = null;
  for (let i = row.children.length - 1; i >= 0; i--) {
    if (row.children[i].tagName !== "SCRIPT" && row.children[i].getClientRects().length > 0) {
      last = row.children[i];
      break;
    }
  }
  const fits = function () {
    if (!last) return true;
    if (last.getBoundingClientRect().right > row.getBoundingClientRect().right + 0.5) return false;
    const says = row.querySelectorAll("[data-say]");
    for (let j = 0; j < says.length; j++) if (says[j].scrollWidth > says[j].clientWidth + 1) return false;
    return true;
  };
  // the bar (card 1566): on the website, not in the windows and panes, the whole row gives way together, when every
  // key has a glyph to fall back on
  let together = !row.closest('[data-density="compact"]');
  for (let i = 0; together && i < row.children.length; i++) {
    const kid = row.children[i];
    if (kid.tagName === "SCRIPT" || kid.matches("[data-more]") || kid.getClientRects().length === 0) continue;
    const key = kid.matches("[data-give]") ? kid : kid.querySelector("[data-give]");
    const give = key ? key.getAttribute("data-give") : null;
    if (give === "play" || give === "word" || (key && key.hasAttribute("data-round"))) continue;
    if (give === "name" && kid.querySelector("[data-brief]")) continue;
    together = false;
  }
  row.removeAttribute("data-all");
  for (let i = 0; i < row.children.length; i++) row.children[i].removeAttribute("data-bare");
  if (together) {
    // every key's words, for its name under it once the row is down to glyphs: its whole words in capitals, as the key
    // draws them, a name as written (AsWritten: "SUPPORT dublab")
    const spoken = (el: Element): string => {
      let t = "";
      const walk = (n: Node, kept: boolean): void => {
        for (let c = n.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) t += kept ? c.nodeValue || "" : (c.nodeValue || "").toUpperCase();
          else if (c.nodeType === 1) walk(c, kept || (c as Element).hasAttribute("data-as-written"));
        }
      };
      walk(el, false);
      return t.replace(/\s+/g, " ").trim();
    };
    for (let i = 0; i < row.children.length; i++) {
      const kid = row.children[i];
      const say = kid.querySelector("[data-say]");
      if (!say) continue;
      kid.setAttribute("data-name", spoken(say.querySelector("[data-whole]") || say));
    }
    // [play, names, words, joined into the bar]: with room, the keys stand apart as before; at the first give-way they
    // join into the bar, keeping their words (round 2, the founder: "we'd need to see it with words"), and inside it
    // they give way one part at a time in the house's order (the play key's triangle says what it does before Save's
    // bookmark, and Buy's words go last, the founder 2026-11-17), so a bar holds words and glyphs side by side and still
    // reads as one thing. A row whose named key holds its words longest (data-name-last, D17: a station's Support)
    // keeps that order in the bar too: Tune in and Save are glyphs before Support shortens
    const all = row.hasAttribute("data-name-last")
      ? [
          ["whole", "whole", "whole", ""],
          ["whole", "whole", "whole", "1"],
          ["short", "whole", "whole", "1"],
          ["glyph", "whole", "whole", "1"],
          ["glyph", "whole", "glyph", "1"],
          ["glyph", "short", "glyph", "1"],
          ["glyph", "glyph", "glyph", "1"],
        ]
      : [
          ["whole", "whole", "whole", ""],
          ["whole", "whole", "whole", "1"],
          ["short", "short", "whole", "1"],
          ["glyph", "short", "whole", "1"],
          ["glyph", "short", "glyph", "1"],
          ["glyph", "glyph", "glyph", "1"],
        ];
    row.removeAttribute("data-squeeze");
    const tried: string[] = [];
    for (let s = 0; s < all.length; s++) {
      const play = has[0] ? all[s][0] : "whole";
      const names = has[1] ? all[s][1] : "whole";
      const words = has[2] ? all[s][2] : "whole";
      const key = play + names + words + all[s][3];
      if (tried.indexOf(key) >= 0) continue;
      tried.push(key);
      row.setAttribute("data-play", play);
      row.setAttribute("data-names", names);
      row.setAttribute("data-words", words);
      if (all[s][3]) row.setAttribute("data-bar", "");
      else row.removeAttribute("data-bar");
      if (s === all.length - 1) row.setAttribute("data-all", "");
      // a key down to its glyph names itself under the row while it is pointed at (bar.css)
      for (let i = 0; i < row.children.length; i++) {
        const kid = row.children[i];
        const k = kid.matches("[data-give]") ? kid : kid.querySelector("[data-give]");
        const g = k ? k.getAttribute("data-give") : null;
        const bare = (g === "play" && play === "glyph") || (g === "word" && words === "glyph") || (g === "name" && names === "glyph") || (!!k && k.hasAttribute("data-round"));
        if (bare) kid.setAttribute("data-bare", "");
        else kid.removeAttribute("data-bare");
      }
      if (fits()) return;
    }
    row.setAttribute("data-squeeze", "");
    return;
  }
  row.removeAttribute("data-bar");
  // a row whose named key holds its words longest (data-name-last, D17: a station's Support) never gives the play key
  // its words back once the name shortens: everything else is a circle first
  const nameLast = row.hasAttribute("data-name-last");
  const tried: string[] = [];
  row.removeAttribute("data-squeeze");
  for (let s = 0; s < steps.length; s++) {
    if (nameLast && steps[s][1] === "short" && steps[s][0] !== "glyph") continue;
    // what this step changes for the buttons this row has
    const play = has[0] ? steps[s][0] : "whole";
    const names = has[1] ? steps[s][1] : "whole";
    const words = has[2] ? steps[s][2] : "whole";
    const key = play + names + words;
    if (tried.indexOf(key) >= 0) continue;
    tried.push(key);
    row.setAttribute("data-play", play);
    row.setAttribute("data-names", names);
    row.setAttribute("data-words", words);
    if (fits()) return;
  }
  row.setAttribute("data-squeeze", "");
}

/** The watcher the first-frame script leaves on a row, for ActionRow to stop when it takes over. */
export const ROW_WATCH = "__csRowWatch";

/** For layout.tsx's head, before any row is read: fitRow on the window, and __csRow, which fits a row and
 *  watches it and its buttons for a change of size until the page's code takes over. */
export const ROW_FIT_SCRIPT =
  `window.__csFitRow=${fitRow.toString()};` +
  `window.__csRow=function(r){window.__csFitRow(r);if(!window.ResizeObserver)return;` +
  `var o=new ResizeObserver(function(){window.__csFitRow(r)});o.observe(r);` +
  `for(var i=0;i<r.children.length;i++)o.observe(r.children[i]);r.${ROW_WATCH}=o};`;

/** A row's own call, the last thing inside it: by then its buttons have been read. */
export const ROW_FIT_NOW = "try{window.__csRow(document.currentScript.parentNode)}catch(e){}";
