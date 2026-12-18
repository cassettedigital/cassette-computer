"use client";

/**
 * 5. Artists like them: worked out from the taste layers (lib/artist-taste-like.ts), closest first, only those
 * with a page here, up to 12. Each is their photo as a small circle (or, with no photo, their best-known cover,
 * square, as covers are) and their name, names only (founder, 2026-11-02). Every one is a door to their page in
 * the click-through. The rows, and the rule that the grid never ends on a short row (the founder, 2026-10-21),
 * are the kit's ArtistRows (promoted from here).
 *
 * Picking another side or kind of fan swaps the list in place, and the list holds its height through the swap
 * (the founder, 2026-11-17: "the page kicks me up before loading a new list"). React takes the old artists out
 * before it puts the new ones in, and Safari, seeing a page that is for a moment that much shorter, pulls the
 * window up to fit; this shelf is near the page's foot, so a person reading it lost their place every time.
 *
 * Every list's faces are in the page from the start, so once the shelf comes into view and the page is idle, the other
 * lists' faces are fetched at the sizes they will be drawn at (warmFaces), and a pick shows faces that are already here
 * (board #1453: they came in one by one over half a second). Again after each pick, for a kind the first list didn't
 * draw.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArtistRows } from "@/app/_taste/ArtistRows";
import { fullRows } from "@/app/_taste/rows";
import { AsWritten, SectionHead } from "@discovery/cassette-kit";
import k from "@/app/_taste/taste.module.css";
import { drawnRung, warmPictures, whenIdle } from "@/lib/images/warm";
import { aspectOf, pickRung } from "@discovery/cassette-kit/images";
import type { PhotoSize } from "@/lib/images/picture";
import type { Neighbour } from "../_lib/types";
import s from "./artist.module.css";
import { Menu, MenuRadio, glueName } from "@discovery/cassette-kit";

/**
 * The faces of `lists` that will show. A cover, square, at the rung `root`'s drawn covers took (ArtistPicture's
 * data-shows; one not chosen yet is waited for). A photo by its own shape (its stored size, else 3:2) in the face's box
 * at the screen's sharpness, as its srcset picks it: a portrait and a wide photo in the same circle take different
 * sizes (board #1457). Nothing is warmed for a kind with no face drawn.
 */
function warmFaces(root: HTMLElement | null, lists: Neighbour[][]) {
  const grid = root?.querySelector("ul");
  if (!root || !grid) return;
  // the rows a list shows at this width: whole rows at the grid's column count (ArtistRows)
  const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  const faces = lists.flatMap((l) => l.slice(0, fullRows(l.length, cols)));
  const box = root.querySelector<HTMLElement>("[data-shows]")?.getBoundingClientRect().width ?? 0;
  if (box > 0) {
    for (const f of faces) {
      if (f.photo) warmPictures([f.photo], faceRung(box, f.photoSize), "photo");
    }
  }
  const drawn = root.querySelector<HTMLImageElement>(`[data-shows="cover"] img`);
  if (!drawn) return;
  const rung = drawnRung(drawn);
  if (!rung) {
    drawn.addEventListener("load", () => warmFaces(root, lists), { once: true });
    return;
  }
  warmPictures(faces.map((f) => (f.photo ? null : f.cover)), rung, "cover");
}

/** The rung a photo's srcset gives a round face `box` wide: the kit's own rule, the photo's shape cropped to fill the circle. */
function faceRung(box: number, size: PhotoSize | null | undefined) {
  const aspect = aspectOf({ w: size?.w, h: size?.h, kind: "photo" });
  return pickRung({ w: box, h: box, scale: window.devicePixelRatio || 1, aspect, fit: "cover", natural: size ? Math.max(size.w, size.h) : null });
}

/** `lead` names the shelf: the old "Artists like", or the new profile shelf's "Sounds like".
 *  `twoLines`: the Sounds like reasons wrap to a second line rather than cut off.
 *  `by`: the artist's sides, each with its own shelf. With it the head asks "If you like Hole for their
 *  SOUND", the word a menu in the head's own face and the record's colour, with a round chevron key, so the
 *  sentence reads as one: their sound (the shelf as made) or one side ("abrasive noise punk").
 *  `fans`: `by` holds the kinds of fan the band has instead (the taste mesh, lib/mesh/artist-like.ts), and the head reads
 *  "Artists like The Strokes, for THE DOWNTOWN MINIMALIST PURISTS". `lead` is the fan type `rows` belongs to; with none,
 *  `rows` blends them all and leads the menu as "all their fans". */
export function ArtistsLike({
  name,
  rows,
  lead = "Artists like",
  id = "like-title",
  twoLines = false,
  by = [],
  fans,
}: {
  name: string;
  rows: Neighbour[];
  lead?: string;
  id?: string;
  twoLines?: boolean;
  by?: { label: string; rows: Neighbour[] }[];
  fans?: { kind: "fans"; lead: string | null };
}) {
  const ALL = "all their fans";
  const [pick, setPick] = useState(fans ? (fans.lead ?? ALL) : "sound");
  // the list's height, held from the pick until the new artists are in (the comment above)
  const list = useRef<HTMLDivElement>(null);
  const choose = (label: string) => {
    if (label === pick) return;
    const el = list.current;
    if (el) el.style.minHeight = `${el.offsetHeight}px`;
    setPick(label);
  };
  useLayoutEffect(() => {
    if (list.current) list.current.style.minHeight = "";
  }, [pick]);
  const shown = by.find((b) => b.label === pick)?.rows ?? rows;
  // the other lists' faces, fetched ahead (the comment above): once the shelf is in view and the page idle, then after each pick
  const near = useRef(false);
  const others = () => [rows, ...by.map((b) => b.rows)].filter((l) => l !== shown);
  useEffect(() => {
    const el = list.current;
    if (!el || by.length === 0 || typeof IntersectionObserver === "undefined") return;
    let cancel = () => {};
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        near.current = true;
        cancel = whenIdle(() => warmFaces(list.current, others()));
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancel();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (near.current) warmFaces(list.current, others());
  }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = fans ? [...(fans.lead ? [] : [{ label: ALL }]), ...by] : [];
  return (
    <section className={s.ownSec} aria-labelledby={id}>
      <div className={k.wrap}>
        {fans && options.length > 1 ? (
          <SectionHead
            id={id}
            inline
            after={
              <span className={s.likeWord}>
                <Menu trigger="word" align="start" label={`Which of ${name}'s fans`} title={glueName(pick)}>
                  {options.map((b) => (
                    <MenuRadio key={b.label} checked={b.label === pick} onPick={() => choose(b.label)}>
                      {b.label}
                    </MenuRadio>
                  ))}
                </Menu>
              </span>
            }
          >
            {lead} <AsWritten>{name}</AsWritten>, for
          </SectionHead>
        ) : !fans && by.length > 0 ? (
          <SectionHead
            id={id}
            inline
            after={
              <span className={s.likeWord}>
                <Menu trigger="word" align="start" label={`What you like ${name} for`} title={glueName(pick)}>
                  {[{ label: "sound" }, ...by].map((b) => (
                    <MenuRadio key={b.label} checked={b.label === pick} onPick={() => choose(b.label)}>
                      {b.label === "sound" ? "their sound" : b.label}
                    </MenuRadio>
                  ))}
                </Menu>
              </span>
            }
          >
            If you like <AsWritten>{name}</AsWritten> for their
          </SectionHead>
        ) : (
          <SectionHead id={id}>
            {lead} <AsWritten>{name}</AsWritten>
          </SectionHead>
        )}
        <div ref={list}>
          <ArtistRows rows={shown.map((n) => ({ slug: n.slug, name: n.name, photo: n.photo, photoSize: n.photoSize, cover: n.cover, line: n.shares.join(" · ") }))} twoLines={twoLines} big />
        </div>
      </div>
    </section>
  );
}
