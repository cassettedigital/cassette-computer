/**
 * How a picture lands, the root layout's early script (the founder, 2026-11-11: "a skeleton / loading state, and b) a
 * gentle and timed fade in"; 2026-12-14, of the album page's cover: "have a skeleton loader waiting there for it, have
 * it come in a bit more gently rather than just popping in").
 *
 * A cover AlbumCover draws, and an artist photo ArtistPhoto draws ("Same as covers", the founder, 2026-12-09), is
 * marked data-lands. This script marks each one:
 *   - data-landed="" when it is already there as it is drawn (in the browser's cache from the page before, or loaded
 *     before the page's first frame), or when it arrives within 100 ms of coming on screen: it appears at once (board
 *     #1459);
 *   - data-waited once it has been on screen and still empty for 100 ms: the kit's bone stands in its frame from then
 *     (Bone's "picture" shape, bone.module.css), and when it arrives it is marked data-landed="soft" and fades in over
 *     the bone on the kit's covers-landing motion (globals.css cs-land: var(--motion-cover), var(--curve-fade)).
 * The page's main picture lands by the same rule: from 2026-12-09 (ee75f318a) it was marked to appear at once, so the
 * album page's big cover, the last thing to arrive, popped in over a sleeve the colour of the page; that is what the
 * founder saw on 2026-12-14, and scripts/ci/cover-landing.test.mjs now fails if it comes back.
 *
 * Load events do not bubble, so one listener on the document in the capture phase hears every picture, those that load
 * before React starts included; one watcher sees each picture arrive and marks it landed if it is already loaded;
 * otherwise an IntersectionObserver says when it is on screen (a lazy cover below the fold that loads before it is
 * scrolled to never waited). Nothing waits on the page's code, and the rule that hides a picture holds only once this
 * has run (data-pics-land on <html>), so without it every picture shows.
 *
 * Plain ES5 in a string, run inline at the top of <body> (src/app/layout.tsx), before anything it watches is drawn.
 */
export const COVERS_LAND =
  "try{var d=document,h=d.documentElement;" +
  // a picture still loading 100 ms after it comes on screen was drawn empty there, so it waited (one read from the
  // browser's cache arrives inside that, and appears at once)
  'var o=new IntersectionObserver(function(es){for(var i=0;i<es.length;i++){var t=es[i].target;if(es[i].isIntersecting){o.unobserve(t);w(t)}}});function w(t){setTimeout(function(){if(!t.hasAttribute("data-landed")){t.setAttribute("data-waited","");y(t)}},100)}' +
  // its bone, shown from now, keeps its band of light in step with every other picture's (the kit's one light, never
  // staggered): its endless light runs as if it began with the page
  'function y(t){var b=t.parentNode&&t.parentNode.querySelector("[data-shape=picture]");if(!b||!b.getAnimations)return;var a=b.getAnimations();for(var k=0;k<a.length;k++)if(a[k].effect&&a[k].effect.getComputedTiming().iterations===1/0)a[k].startTime=0}' +
  'function s(i){if(i.hasAttribute("data-landed"))return;if(i.complete&&i.naturalWidth){i.setAttribute("data-landed","");return}o.observe(i)}' +
  'new MutationObserver(function(r){for(var a=0;a<r.length;a++){var n=r[a].addedNodes;for(var b=0;b<n.length;b++){var e=n[b];if(e.nodeType!==1)continue;if(e.tagName==="IMG"){if(e.hasAttribute("data-lands"))s(e)}else if(e.firstElementChild){var l=e.querySelectorAll("img[data-lands]");for(var c=0;c<l.length;c++)s(l[c])}}}}).observe(h,{childList:true,subtree:true});' +
  // one that waited lands softly, the page's main picture included; one that didn't appears at once
  'd.addEventListener("load",function(e){var t=e.target;if(t&&t.tagName==="IMG"&&t.hasAttribute("data-lands")){o.unobserve(t);t.setAttribute("data-landed",t.hasAttribute("data-waited")?"soft":"")}},true);' +
  'h.setAttribute("data-pics-land","")}catch(e){}';
