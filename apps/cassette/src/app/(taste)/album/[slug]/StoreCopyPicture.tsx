"use client";

import { useEffect, useState } from "react";
import { Bone } from "@discovery/cassette-kit";
import { pickRung } from "@discovery/cassette-kit/images";
import { Picture } from "@discovery/cassette-kit/picture";
import { storeCopyPicture } from "@/lib/buy/store-copy-picture";

/** A store copy's own picture in Buy's Rough Trade fold (BuyMenu.tsx), the one named exception to the ladder
 *  (CASSETTE_IMAGES.md, Store copies in Buy): the store's CDN asked for it at the ladder's width for its 52px frame
 *  (bar.css data-store-picture) on this screen. A file of its own, with no stylesheet, so checks can draw it. It
 *  lands as a cover does (lib/covers-land.ts, marked data-lands): one still on its way has the kit's bone in its frame
 *  and fades in over it on the covers-landing motion (the founder, 2026-12-18, of Rough Trade's: "take a beat to load
 *  and just POP in"); one the browser has appears at once. */
const COPY_FRAME = 52;
export function StoreCopyPicture({ src }: { src: string }) {
  const [scale, setScale] = useState(2);
  useEffect(() => setScale(window.devicePixelRatio || 1), []);
  const at = storeCopyPicture(src, pickRung({ w: COPY_FRAME, h: COPY_FRAME, scale, aspect: 1, fit: "contain" }));
  return at ? (
    <>
      <Bone shape="picture" />
      <Picture image={null} original={at} alt="" fit="contain" fill data-lands="" />
    </>
  ) : null;
}
