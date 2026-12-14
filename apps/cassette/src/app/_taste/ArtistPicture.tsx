"use client";

/**
 * An artist's picture, wherever an artist is drawn: always a circle (D46), their photo, else one of their records'
 * covers in the same circle, never a letter. With neither (or both broken), their name typeset in the circle, as a
 * record with no cover is (Sleeve). The box is the caller's: it fills its width, square.
 *
 * It says nothing aloud: every caller draws the name beside it (a tile's title, a row's name), so a photo named too
 * read "Portishead Portishead" (the navigator's review, 2026-12-07). The cover and the typeset name were silent already.
 */

import { useState } from "react";
import { ArtistPhoto } from "@/app/components/ArtistPhoto";
import { Sleeve } from "./Sleeve";
import type { PhotoSize } from "@/lib/images/picture";
import p from "./artist-picture.module.css";

/** An artist with no picture at all, as every artist circle draws one: their name typeset in the middle, clear of the
 *  round edge, "The" left off (BUG-1313: a record's sleeve in a circle cut the name to "IGHT"). The desk's circles draw
 *  it where their own covers run out; ArtistPicture draws the same when it has neither photo nor cover. */
export function ArtistName({ name, sizes }: { name: string; sizes?: string }) {
  return <Sleeve src={null} title={name.replace(/^the\s+/i, "")} sizes={sizes} round />;
}

export function ArtistPicture({
  name,
  photo,
  photoSize,
  cover,
  sizes = "64px",
  className,
}: {
  name: string;
  photo: string | null | undefined;
  /** the photo's stored size, so the circle asks for it by its own shape (else it is assumed 3:2, board #1457) */
  photoSize?: PhotoSize | null;
  /** one of their records' covers, for an artist with no photo */
  cover?: string | null;
  /** how wide the circle is drawn, for the optimizer */
  sizes?: string;
  className?: string;
}) {
  const [gone, setGone] = useState<string | null>(null);
  const showPhoto = !!photo && gone !== photo;
  // which kind it draws: a photo and a cover in the same circle can take different sizes (lib/images/warm reads each)
  return (
    <span className={className ? `${p.picture} ${className}` : p.picture} data-shows={showPhoto ? "photo" : cover ? "cover" : undefined}>
      {showPhoto ? (
        <ArtistPhoto imageUrl={photo} imageSize={photoSize} name={name} alt="" bare sizes={sizes} onError={() => setGone(photo)} />
      ) : (
        <Sleeve src={cover ?? null} title={name.replace(/^the\s+/i, "")} sizes={sizes} round />
      )}
    </span>
  );
}
