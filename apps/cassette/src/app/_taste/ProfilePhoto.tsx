"use client";

/**
 * A member of ProfileHead (ProfileHead.tsx): a page that has no photo (a label's, an outlet's) never loads the lightbox.
 */

import { ArtistGallery } from "./ArtistGallery";
import { ArtistPhoto } from "@/app/components/ArtistPhoto";
import { Glyph } from "@discovery/cassette-kit";
import type {
  ArtistPayload,
  HeaderPhoto,
} from "@/app/(taste)/artist/_lib/types";
import h from "./profile-photo.module.css";

/**
 * Their photo as a small circle before the facts; with 2 or more photos it opens the lightbox. A photo that fails is
 * simply gone. Every photo, a raw Wikimedia Commons file included, comes from the image ladder (the picture server takes
 * Commons' file host, board #1457), at the circle's own size (64px, 72px from 760) by the photo's own shape when its size
 * is stored.
 */
const PHOTO_FRAME = "(max-width: 759px) 64px, 72px";

export function ProfilePhoto({
  photo,
  name,
  gallery,
  onGone,
}: {
  photo: HeaderPhoto;
  name: string;
  gallery: ArtistPayload["gallery"];
  onGone: () => void;
}) {
  return (
    <span className={h.photo}>
      <span className={h.photoClip}>
        <ArtistPhoto
          imageSize={photo.size}
          imageUrl={photo.src}
          name={name}
          bare
          sizes={PHOTO_FRAME}
          priority
          onError={onGone}
        />
      </span>
      {gallery.length >= 2 && (
        <>
          <ArtistGallery images={gallery} artistName={name} />
          {/* the count, only when the photo is pointed at or focused (always on a touch screen) */}
          <span className={h.photoCount} aria-hidden="true">
            <Glyph name="photos" size={12} />
            {gallery.length}
          </span>
        </>
      )}
    </span>
  );
}
