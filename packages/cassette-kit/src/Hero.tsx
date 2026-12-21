"use client";

/**
 * Hero, GenericDetailTableHeader: the 240pt cover in its own light, the page title, the answer line, the meta line and
 * the pills. The pills sit on the cover's foot and the name grows up (the founder, 2026-11-24): past its room it steps
 * down to the section heading's size, its floor, and past the floor it wraps and the head grows, never cut on its own
 * page (E-record-head, 2026-11-27). An optional coming line sits on the cover's top edge, its room held in every state.
 *
 * Its rules are its own sheet's (hero.module.css), so a page waits only for the parts it draws (board #1479).
 */

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Bone, useWaiting } from "./Bone";
import { breakLong } from "./longWords";
import { SYSTEM } from "./system.generated";
import s from "./hero.module.css";

/** Room left on a fit, so the last line's foot isn't clipped by rounding. */
const FIT_SLACK = 1;
/** Lines a name has with the cover on top before it steps down (E-record-head: room for three lines; tokens.json hold). */
const STACKED_LINES = SYSTEM.hold.stackedLines;

/**
 * Fits a record's name to its room (E-record-head: the founder's "grows up", 2026-11-24, and "we should always print it
 * in full", 2026-11-27): the name keeps its size while it fits above the artist line, and steps down to the section
 * heading's size, its floor, when it doesn't. Past the floor it keeps every word: it wraps for as many lines as it
 * needs and the head grows (`data-grow`), never cut on its own page. The room is the Hero's: beside the cover, the
 * cover's height less the coming line's held room and everything under the name; with the cover on top, three lines
 * (a planned head's name zone holds them).
 */
function useFitName(name: { current: HTMLElement | null }, words: unknown): { step: boolean; grow: boolean } {
  const [fit, setFit] = useState<{ step: boolean; grow: boolean }>({ step: false, grow: false });
  useLayoutEffect(() => {
    const el = name.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const measure = () => {
      // start from the full size, in the cover's room
      el.removeAttribute("data-step");
      el.removeAttribute("data-grow");
      const col = el.parentElement!;
      const cover = col.parentElement?.querySelector('[data-anchor="cover"]');
      // beside the cover, or under it (a narrow window puts the cover on top)
      const beside = !cover || col.getBoundingClientRect().left >= cover.getBoundingClientRect().right - 1;
      const zone = () => getComputedStyle(el).flexShrink === "0";
      // the name's lines alone: the room for its tails under them (--pk-drop) is padding its margin takes back, so it
      // neither needs room nor makes any (a long name that fit stepped down by it)
      const pads = () => parseFloat(getComputedStyle(el).paddingTop) + parseFloat(getComputedStyle(el).paddingBottom);
      const room = () => {
        // a name zone of its own (a planned head with the cover on top)
        if (zone()) return el.clientHeight - pads();
        // the cover on top: three lines at the name's size
        if (!beside) return (parseFloat(getComputedStyle(el).lineHeight) || 1) * STACKED_LINES;
        // beside the cover: what the column leaves between the coming line (or the cover's top) and the artist
        const prev = el.previousElementSibling;
        const next = el.nextElementSibling;
        const top = prev ? prev.getBoundingClientRect().bottom : col.getBoundingClientRect().top;
        const foot = next ? next.getBoundingClientRect().top - parseFloat(getComputedStyle(next).marginTop || "0") : col.getBoundingClientRect().bottom;
        return foot - top;
      };
      // the name's own height, its lines at their line height, as if it had all the room it wanted
      const natural = () => {
        el.style.setProperty("height", "auto");
        el.style.setProperty("flex", "none");
        const h = el.offsetHeight - pads();
        el.style.removeProperty("height");
        el.style.removeProperty("flex");
        return h;
      };
      let step = false;
      let grow = false;
      const space = room();
      if (natural() > space + FIT_SLACK) {
        step = true;
        el.setAttribute("data-step", "");
        // at the floor, three lines with the cover on top are three of the smaller lines
        const now = beside || zone() ? space : room();
        if (natural() > now + FIT_SLACK) {
          grow = true;
          el.setAttribute("data-grow", "");
        }
      }
      setFit((f) => (f.step === step && f.grow === grow ? f : { step, grow }));
    };
    measure();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    if (el.parentElement) ro.observe(el.parentElement);
    // the type face arriving late re-measures the name in it
    void document.fonts?.ready.then(() => requestAnimationFrame(measure));
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [name, words]);
  return fit;
}

export function Hero({
  art,
  title,
  name,
  answer,
  meta,
  kind = "album",
  peek,
  line,
  children,
}: {
  /** The cover; none only in its waiting form (inside Bone.tsx's Waiting), where it is the cover's bone. */
  art?: ReactNode;
  /** The name; a page that edits it in place passes its field here. None only in its waiting form: a bone in the
      name's own type, as are the answer and the facts when they aren't known yet. */
  title?: ReactNode;
  /** The name as plain words, when `title` isn't (a link, a field): what the name's fit measures by. */
  name?: string;
  answer?: ReactNode;
  /** The facts line: words, or a held place for them while they're on their way. */
  meta?: ReactNode;
  /** Albums take 3pt corners, playlists 5, stations 4. */
  kind?: "album" | "playlist" | "station";
  /** Something tucked behind the cover and showing past its edge (a disc in its sleeve); placed by
      its own class against the cover's box, which doesn't clip it. */
  peek?: ReactNode;
  /** The coming line (the founder's "top line", 2026-11-24): one line on the cover's top edge for a passing
      note or link. Give it on a page whose notes come and go, null when there's none right now: its room is
      held either way, so the name never re-fits as a note comes and goes. Left out, there's no line. */
  line?: ReactNode;
  /** The pills. */
  children?: ReactNode;
}) {
  const nameRef = useRef<HTMLHeadingElement>(null);
  const words = name ?? (typeof title === "string" ? title : undefined);
  useFitName(nameRef, `${words ?? ""}|${line === undefined ? "" : "line"}`);
  const hasLine = line !== undefined;
  // its waiting form (round skeletons): the head's own slots, each a bone, the keys its caller gives drawn as theirs
  const waiting = useWaiting() && title === undefined;
  if (waiting) {
    art = <Bone shape="cover" />;
    // the words' column shrinks to its words, so its bones are as wide as words in its own letters, not a share of it
    title = <Bone shape="text" w="5.5em" />;
    answer = answer ?? <Bone shape="text" w="9em" />;
    meta = meta ?? <Bone shape="text" w="14em" />;
  }
  return (
    <header className={s.hero} data-line={hasLine || undefined}>
      {peek ? (
        <span className={s.heroStage} data-anchor="cover">
          {peek}
          <span className={s.heroArt} data-kind={kind}>
            {art}
          </span>
        </span>
      ) : (
        <span className={s.heroArt} data-kind={kind} data-anchor="cover">
          {art}
        </span>
      )}
      <span className={s.heroText}>
        {hasLine && (
          <span className={s.heroLine} data-anchor="line">
            {line}
          </span>
        )}
        <h1 ref={nameRef} className={s.heroTitle} data-anchor="name">
          {/* a word too long for a line breaks once, at its middle, with a hyphen (longWords.ts) */}
          {typeof title === "string" ? breakLong(title) : title}
        </h1>
        {answer && (
          <span className={s.heroAnswer} data-anchor="artist" title={typeof answer === "string" ? answer : undefined}>
            {answer}
          </span>
        )}
        {meta && (
          <span className={s.heroMeta} data-anchor="facts">
            {meta}
          </span>
        )}
        {children && (
          <span className={s.heroPills} data-anchor="keys">
            {children}
          </span>
        )}
      </span>
    </header>
  );
}
