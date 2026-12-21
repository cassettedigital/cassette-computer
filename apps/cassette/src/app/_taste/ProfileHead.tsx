/**
 * The head of a profile page, the one shape for whoever a page is about: an artist, a label, an outlet (the founder,
 * 2026-12-19, of the outlet page: "I feel like we're fighting with a lot of the rules we established on our label page,
 * which also kinda felt like it fought with a lot of rules we established for our artist and album page"). The artist
 * page's head, made a part:
 *
 *   their records carry it, three covers fanned and lit by the front one's glow (right on a wide page, on top on a phone);
 *   pointing at a cover names it and its year in the line kept under the stack;
 *   beside them the facts, with their photo as a small circle before them when there is one (ProfilePhoto.tsx);
 *   the name, the one big moment, fitted to its column; or their own wordmark in its place (ProfileMark.tsx);
 *   who they are in a sentence or two, credited the way a press quote is (Wikipedia, or their own words);
 *   one row of keys, and under it their own places (a site, their socials) when they have claimed the page.
 *
 * Nothing moves on load: the name is measured where the page is built (name-fit.ts) and fitted by the stylesheet, so it
 * is drawn at its size from the first frame; a name the display face can't draw is fitted by useFitName. Below 760
 * (phones included), with the covers on top, everything under them is centred on their line, as the album page's top
 * is (the founder, 2026-11-17), the keys a centred ActionRow. `waiting` draws its waiting form, each slot a bone, so the
 * page arrives where its shape stood (round skeletons, 2026-12-09).
 *
 * Drawn on the server: only the stack (ProfileStack.tsx, pointing names a cover) and a name the stylesheet can't fit
 * (ProfileName.tsx) run in the browser, so a page pays for no more script than those two.
 */

import type { CSSProperties, ReactNode } from "react";
import { Facts, type Fact } from "./Facts";
import { ProfileName } from "./ProfileName";
import { ProfileStack } from "./ProfileStack";
import { Byline } from "./Byline";
import type { NameFit } from "@/app/(taste)/artist/_lib/name-fit";
import k from "./taste.module.css";
import h from "./profile-head.module.css";
import { Bone, BoneText, Glyph } from "@discovery/cassette-kit";

export type ProfileCover = {
  slug: string;
  title: string;
  year: string | null;
  src: string;
  small: string | null;
};
/** Who they are, a sentence or two, and where it is from: Wikipedia's article, or their own about page. */
export type ProfileLead = {
  text: string;
  by: string;
  url: string | null;
  icon?: string | null;
};
/** One of their own places, under the keys. */
export type ProfileLink = { key: string; label: string; href: string };

/** The stack's three covers while the page is on its way, fanned as the real ones are. */
function StackWaiting() {
  return (
    <div className={h.stackBox}>
      <div className={h.stack} data-n={3} data-anchor="stack">
        {/* each on an opaque card of the page's paper, so the front cover hides the ones behind as the real covers do */}
        {[0, 1, 2].map((i) => (
          <span key={i} className={h.stackCover} data-at={i}>
            <Bone shape="cover" paper />
          </span>
        ))}
      </div>
      <p className={h.stackCap} />
    </div>
  );
}

/**
 * The name's guess while the page is on its way, the commonest artist name's, measured, never the worst case
 * (E-eyeline): of 2,000 artist pages fitted at 390 (2026-12-09), a name is 11 characters long at the median, and the
 * name's own estimate at 13 letters gives the commonest size (57px, 49px tall).
 */
const GUESSED_SIZE_LETTERS = 13;

// bones: own slots (the head with nothing in it yet: the stack, the facts, the name and the lead each a bone in its slot)
export function ProfileHead({
  name,
  fit,
  title,
  covers,
  waiting = false,
  mark,
  facts,
  lead,
  keys,
  links,
}: {
  /** The name as they write it: the page's h1, fitted to its column. */
  name: string;
  /** The name's widths, measured where the page was built (nameFitOf), so it is drawn at its size from the first frame. */
  fit?: NameFit | null;
  /** Drawn in the name's place when they have a wordmark of their own (ProfileMark; the name stays the heading's words). */
  title?: ReactNode;
  covers: ProfileCover[];
  /** Its waiting form (inside the kit's Waiting): every slot its bone; the caller gives the keys' bones. */
  waiting?: boolean;
  /** Their photo before the facts (ProfilePhoto). */
  mark?: ReactNode;
  facts: Fact[];
  lead?: ProfileLead | null;
  /** Their one row of keys: the caller's <ActionRow centred>. */
  keys?: ReactNode;
  /** Their own places, under the keys. */
  links?: ProfileLink[];
}) {
  // the name: with its widths, one line or its two lines when one would fall under the floor, wrapping only where the
  // server split it; their wordmark in its place; waiting, its bone; without widths (a character the face hasn't got),
  // fitted in the browser (ProfileName)
  const fitted = !!fit && !waiting && !title;
  const heading =
    title || fit || waiting ? (
      <h1
        className={title ? h.mast : h.name}
        aria-label={title ? name : undefined}
        data-fit={fitted ? "" : undefined}
        style={
          title
            ? undefined
            : ((fitted
                ? { "--w1": fit!.one, "--w2": fit!.two?.width ?? fit!.one }
                : { "--L": GUESSED_SIZE_LETTERS }) as unknown as CSSProperties)
        }
        data-anchor="name"
      >
        {title ? (
          title
        ) : fitted ? (
          <span className={h.nameFit}>
            {fit!.two ? (
              <>
                <span className={h.nameWords}>{fit!.two.lines[0]}</span>{" "}
                <span className={h.nameWords}>{fit!.two.lines[1]}</span>
              </>
            ) : (
              name
            )}
          </span>
        ) : (
          <span className={h.nameLine}>
            <Bone shape="text" w="88%" />
          </span>
        )}
      </h1>
    ) : (
      <ProfileName name={name} />
    );
  return (
    <header
      className={`${k.ed} ${h.head}`}
      data-art={waiting || covers.length > 0 || undefined}
    >
      <div className={k.wrap}>
        <div className={h.grid}>
          {waiting ? (
            <StackWaiting />
          ) : (
            covers.length > 0 && <ProfileStack covers={covers} />
          )}
          <div className={h.text}>
            {(waiting || mark || facts.length > 0) && (
              <div className={h.factsRow} data-anchor="facts">
                {mark}
                {waiting ? <Facts waiting={2} /> : <Facts facts={facts} />}
              </div>
            )}
            {/* measured where the page was built (name-fit.ts): fitted by the stylesheet against its own column (the box
                is that column, .nameBox), so it is drawn at its size from the first frame (card 1451) */}
            {fitted ? (
              <div className={h.nameBox}>{heading}</div>
            ) : (
              heading
            )}
            {waiting ? (
              <div className={h.lead}>
                <BoneText lines={3} />
              </div>
            ) : (
              lead && (
                <>
                  <p className={h.lead}>{lead.text}</p>
                  {/* credited the way a press quote is: the source's mark, its name, the way out */}
                  <div className={h.leadBy}>
                    <Byline
                      by={{
                        outlet: lead.by,
                        url: lead.url,
                        icon: lead.icon ?? null,
                        source: true,
                      }}
                      mark={20}
                    />
                  </div>
                </>
              )
            )}
            {keys && (
              <div className={h.acts} data-anchor="keys">
                {keys}
              </div>
            )}
            {links && links.length > 0 && (
              <ul className={h.links}>
                {links.map((l) => (
                  <li key={l.key}>
                    <a
                      className={`${k.label} ${h.linkOut}`}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {l.label}
                      <Glyph name="out" size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
