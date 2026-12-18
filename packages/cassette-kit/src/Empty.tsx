"use client";

/**
 * Empty (C-empty-jobs; empty.styles settled 2026-11-26 on board #1155): what a place says when it has nothing to show,
 * placed by its job, never picked per screen. Into the kit in design wave 5 stop 3b, so the website, the account panes
 * and the Mac and Windows windows draw one shape (the founder's "one component everywhere", 11-20); the frame's density
 * sets its letters.
 *
 *   EmptyInvite     for things people already want, and for a try that came up short: a head that invites (never
 *                   "nothing found"), two to six pieces of advice, at most one next step. A place that's gone (a
 *                   shelf, a made-for-you playlist) is invited back by its next step alone.
 *   Sell            for pages that fill with a person's own things over time. Held with Purchases and Stats (11-27).
 *
 * The reading shapes it is built from, each a part of its own (a screen passes words, destinations and one action,
 * never a class or a style):
 *
 *   ReadingColumn   one column at the reading measure, on the frame's left edge, a section apart from what's above it
 *   AdviceList      a bold name that runs in, then one or two sentences whose only links are the sentence's own
 *                   (the website's InlineLink): one link style in the list. Names in the button's capitals when
 *                   every one is short; when any runs longer (a lead that is a sentence of its own), every lead is set
 *                   in the reading face, bold (the merged reading kit's rule, by length, never by taste)
 *   NextStepCard    the one tinted box: one sentence and one action, somewhere to go (the arrow link) or something it
 *                   opens on this page (the same letters, no arrow)
 */

import type { ReactNode } from "react";
import { Glyph, ICON } from "./Glyph";
import { useKitLink } from "./KitProvider";
import { SectionHead } from "./SectionHead";
import { ARROW } from "./arrow-class";
import s from "./empty.module.css";
import { AdviceList, ReadingColumn, type Advice } from "./Reading";

export { AdviceList, ReadingColumn, RUN_IN_NAME_MAX, type Advice } from "./Reading";

/** The next step's action: it goes somewhere (an arrow) or opens something on this page (no arrow). */
export type NextStep = { line: string; action: { label: string; href: string } | { label: string; onPress: () => void } };

const offSite = (href: string) => /^https?:\/\//i.test(href);

export function NextStepCard({ line, action }: NextStep) {
  const Link = useKitLink();
  let act: ReactNode;
  if (!("href" in action))
    act = (
      <button type="button" className={ARROW} onClick={action.onPress}>
        {action.label}
      </button>
    );
  else if (offSite(action.href))
    act = (
      <a className={ARROW} href={action.href}>
        {action.label}
        <Glyph name="out" size={ICON.small} />
      </a>
    );
  else
    act = (
      <Link className={ARROW} href={action.href}>
        {action.label}
        <Glyph name="arrow" size={ICON.small} />
      </Link>
    );
  return (
    <aside className={s.card} aria-label={line}>
      <p className={s.cardLine}>
        <span className={s.cardWords}>{line}</span>
        {act}
      </p>
    </aside>
  );
}

export function EmptyInvite({ head, advice, next }: { head: string; advice?: Advice[]; next?: NextStep }) {
  return (
    <ReadingColumn label={head}>
      <SectionHead>{head}</SectionHead>
      {advice?.length ? <AdviceList items={advice} /> : null}
      {next ? <NextStepCard {...next} /> : null}
    </ReadingColumn>
  );
}
