"use client";

/**
 * Something on its way, on the website, in the account panes and in the Mac and Windows windows: the kit's one bone and
 * the set it waits in (round skeletons, 2026-12-09). The founder, 2026-12-09: "Is there a reason we can't make our
 * skeleton state truly responsive to the shape of the overall site?" A loading state is the page's own parts with
 * nothing in them yet, never a second drawing of the page: the parts lay their bones out in their own slots, so a part
 * that changes its layout changes its loading state with it. The bone's look and motion are the ones the founder signed
 * off on 2026-11-17 (bone.module.css), unchanged.
 *
 *   Waiting    the set: "Loading" for a screen reader, nothing in it answers a pointer or takes the focus, and every
 *              kit part inside it knows it is waiting. Its parts' waiting forms:
 *                - a key (Button, PlayKey's action key, SaveKey) draws as its bone: its own box, its own words held
 *                  unseen, so it is as wide as it will be and gives way in its ActionRow as it will (one line, the
 *                  row's gaps, its density, its centring, its head form)
 *                - a part given no data draws its bones in its own slots: Hero (the record head in the panes and
 *                  windows), RecordTile, SongTable, SectionHead, PanePage's setting rows, the website's Facts
 *              A page's top that is a component draws itself with no data inside a Waiting (the album's Opener, the
 *              artist's Intro), and its loading.tsx is that.
 *   Bone       one bone, for a slot a part draws itself: a line (sized by `w` and `h`), text (one line of the slot's
 *              own type, the bone as tall as its letters on the line's baseline, `w` wide), a cover (a square its
 *              slot's width), a circle, fill (the whole of a box: a key's face), or picture (the whole of a picture's
 *              frame, drawn just before the picture: it shows only once that picture has waited on screen, and stays
 *              under it while it lands; AlbumCover's, the founder, 2026-12-14); `paper` sets it on an opaque card of
 *              the page's paper, for bones that overlap. It takes no class and no style; where it sits is its part's
 *              business.
 *   BoneText   a paragraph: its lines in the type of the slot around it, the last one short.
 *
 * Never a bone shaped as a key outside a key's own waiting form (the rows check), and never a loading state drawn with a
 * page's own stylesheet (the bones check): that copy is what drifted (the album's keys stood as a column, 2026-12-09).
 */

import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import bo from "./bone.module.css";

type Size = number | string;

const WaitingCtx = createContext(false);

/** True inside a waiting set: a kit part draws its waiting form. */
export function useWaiting(): boolean {
  return useContext(WaitingCtx);
}

const px = (v: Size | undefined) => (typeof v === "number" ? `${v}px` : v);

export function Bone({
  shape = "line",
  w,
  h,
  paper,
}: {
  shape?: "line" | "text" | "cover" | "circle" | "fill" | "picture";
  w?: Size;
  h?: Size;
  /** On an opaque card of the page's paper, for bones that overlap (a fanned stack of covers), so the one in front
      hides the ones behind as the real things do; the bone's own look is unchanged. */
  paper?: boolean;
}) {
  const size = { ...(w !== undefined ? { "--bone-w": px(w) } : {}), ...(h !== undefined ? { "--bone-h": px(h) } : {}) } as CSSProperties;
  const bone = <span aria-hidden="true" data-shape={shape} data-bone="" className={bo.bone} style={size} />;
  if (paper)
    return (
      <span className={bo.paper} data-shape={shape} data-bone="" aria-hidden="true">
        {bone}
      </span>
    );
  // a line of type is one line of its slot's own type, the bone sitting on its baseline
  return shape === "text" ? (
    <span className={bo.line} data-bone="" aria-hidden="true">
      {bone}
    </span>
  ) : (
    bone
  );
}

// a paragraph's line ends, so it reads as text and not as a ruled pad
const ENDS = [100, 96, 98, 93, 97];

export function BoneText({ lines = 3, last = "62%" }: { lines?: number; last?: string }) {
  return (
    <span className={bo.text} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} shape="text" w={i === lines - 1 && lines > 1 ? last : `${ENDS[i % ENDS.length]}%`} />
      ))}
    </span>
  );
}

/**
 * The waiting set: what a loading.tsx or a Suspense fallback draws its parts in. It has no box of its own, so the parts
 * inside lay out exactly as they do on the page; `label` is what a screen reader hears ("Loading the record").
 */
export function Waiting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <WaitingCtx.Provider value>
      <div className={bo.set} aria-busy="true" data-waiting="">
        <span className={bo.srOnly} role="status">
          {label}
        </span>
        {/* the bones and the parts' empty slots around them say nothing to a screen reader and take no focus */}
        <div className={bo.held} inert>
          {children}
        </div>
      </div>
    </WaitingCtx.Provider>
  );
}
