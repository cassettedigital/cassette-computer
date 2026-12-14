/**
 * How many best-known records a long discography's list opens on (Records.tsx; the founder, 2026-11-06): as many as stand
 * beside the record's panel, so the two sides balance, but never so many that the head and "All N" can't share the
 * window under the masthead, and never fewer than MIN_TOP. It is read off the page as drawn, so it is worked out in one
 * place for both moments that ask (board card 1451):
 *   - before the first frame: the page is built with every best-known record that could open (up to TOP_MOST, the ones
 *     past MIN_TOP drawn hidden), and a few lines riding in the page (PLACE_TOP, this same function written out) show the
 *     ones that fit as soon as the list and its panel are in, before the page's code has arrived;
 *   - once the page's code runs, and again whenever the panel or the window changes size.
 * Before, the list was drawn MIN_TOP long and grew a row or two a second after landing, pushing the rest down.
 */

/** The fewest best-known records the list opens on, and the most it is built ready to open on. */
export const MIN_TOP = 6;
export const TOP_MOST = 20;

/**
 * The opening's length for `list` (the records list, beside its panel, under its head). `mark`: also show the rows that
 * fit and hide the rest, by the marks the page was built with (data-rank: a best-known record's place, shown while it is
 * under the length; data-tail-at: the lengths at which a record is one of the two fading under them), as the page's
 * own lines do before its code runs. Self-contained, names nothing from outside: it is written into the page as text.
 */
export function placeTop(list: HTMLElement, mark: boolean): number {
  var MIN = 6;
  var body = list.parentElement;
  var panel = body ? (body.lastElementChild as HTMLElement | null) : null;
  var section = list.closest("section");
  var head = section ? section.querySelector("h2") : null;
  if (!panel || panel === list || !head) return MIN;
  var tops = list.querySelectorAll(":scope > ol:first-child > li");
  var rowH = 56;
  for (var i = 0; i < tops.length; i++) {
    var h = tops[i].getBoundingClientRect().height;
    if (h > 0 && h < rowH) rowH = h;
  }
  // the records fading under the best-known, as they stand at the shortest opening (the one first drawn)
  var tails = list.querySelectorAll(":scope > ol:nth-of-type(2) > li");
  var tailH = 0;
  for (var j = 0; j < tails.length; j++) {
    var at = tails[j].getAttribute("data-tail-at");
    if (at === null || (" " + at + " ").indexOf(" " + MIN + " ") >= 0) tailH += tails[j].getBoundingClientRect().height || rowH;
  }
  var more = list.querySelector(":scope > button");
  var moreH = more ? more.getBoundingClientRect().height : 0;
  var panelH = panel.getBoundingClientRect().height;
  var n = MIN;
  if (panelH > 0) {
    var besidePanel = Math.floor((panelH - tailH - moreH - 8) / rowH);
    // the masthead's room at the window's top (it shows again on any scroll up), or where the panel sticks
    var masthead = Math.max(parseFloat(getComputedStyle(panel).top) || 0, 72);
    var headRoom = list.getBoundingClientRect().top - head.getBoundingClientRect().top;
    var onScreen = Math.floor((window.innerHeight - masthead - headRoom - tailH - moreH - 24) / rowH);
    n = Math.max(MIN, Math.min(besidePanel, onScreen));
  }
  if (mark) {
    for (var k = 0; k < tops.length; k++) {
      var rank = tops[k].getAttribute("data-rank");
      if (rank !== null) (tops[k] as HTMLElement).hidden = Number(rank) >= n;
    }
    for (var m = 0; m < tails.length; m++) {
      var tailAt = tails[m].getAttribute("data-tail-at");
      if (tailAt !== null) (tails[m] as HTMLElement).hidden = (" " + tailAt + " ").indexOf(" " + n + " ") < 0;
    }
    list.setAttribute("data-top-n", String(n));
  }
  return n;
}

/** The watcher the first-frame script leaves on the list, for Records to stop when it takes over. */
export const TOP_WATCH = "__csTop";

/**
 * placeTop as the page carries it, the last thing in the records section (by then the list and its panel have been
 * read), as the kit's ActionRow carries its fit (row-fit.ts): it places the list at once, and again whenever the list or
 * its panel changes size, since a page that streams in is read inside a hidden box and only then put in place (a resize
 * is answered before the frame is painted). Records stops it when the page's code takes over.
 */
export const PLACE_TOP =
  "try{(function(l){if(!l)return;var f=" +
  placeTop.toString() +
  ";function go(){if(!l.hasAttribute('data-placed')&&l.getBoundingClientRect().height)f(l,true)}go();" +
  "if(!window.ResizeObserver)return;var o=new ResizeObserver(go);o.observe(l);o.observe(l.parentElement.lastElementChild);" +
  `l.${"__csTop"}=o})(document.currentScript.parentNode.querySelector('[data-place]'))}catch(e){}`;
