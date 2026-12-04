"use client";

/**
 * An artist's picture, wherever an artist is drawn: always a circle (D46), their photo, else one of their records'
 * covers in the same circle, never a letter. With neither (or both broken), their name typeset in the circle, as a
 * record with no cover is (Sleeve). The box is the caller's: it fills its width, square.
 */

import { useState } from "react";
import { ArtistPhoto } from "@/app/components/ArtistPhoto";
import { Sleeve } from "./Sleeve";
import p from "./artist-picture.module.css";

export function ArtistPicture({
  name,
  photo,
  cover,
  sizes = "64px",
  className,
}: {
  name: string;
  photo: string | null | undefined;
  /** one of their records' covers, for an artist with no photo */
  cover?: string | null;
  /** how wide the circle is drawn, for the optimizer */
  sizes?: string;
  className?: string;
}) {
  const [gone, setGone] = useState<string | null>(null);
  const showPhoto = !!photo && gone !== photo;
  return (
    <span className={className ? `${p.picture} ${className}` : p.picture}>
      {showPhoto ? (
        <ArtistPhoto imageUrl={photo} name={name} bare sizes={sizes} onError={() => setGone(photo)} />
      ) : (
        <Sleeve src={cover ?? null} title={name.replace(/^the\s+/i, "")} sizes={sizes} round />
      )}
    </span>
  );
}
