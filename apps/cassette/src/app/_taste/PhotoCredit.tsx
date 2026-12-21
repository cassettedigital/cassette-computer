/**
 * A photo's credit, wherever a person's photo from Wikimedia Commons is drawn: "Photo: Gruesome Gary · CC BY-SA 4.0 ·
 * Wikimedia Commons", its author cleaned of Commons' markup (lib/photo-credit.ts, BUG-482), its licence and its file
 * page linked. The artist page's foot and the writer page's draw it (the founder, 2026-12-19, of a writer's photo: "Yes,
 * with credit"); the gallery's theater has its own caption for the photo on show (ArtistGallery.tsx).
 */

import { InlineLink } from "./Button";
import { cleanPhotoCredit } from "@/lib/photo-credit";
import c from "./photo-credit.module.css";

export type PhotoCreditFacts = { author: string | null; license: string | null; licenseUrl: string | null; sourceUrl: string | null };

export function PhotoCredit({ credit }: { credit: PhotoCreditFacts }) {
  const author = cleanPhotoCredit(credit.author);
  return (
    <p className={c.credit}>
      Photo{author ? `: ${author}` : ""}
      {credit.license && (
        <>
          {" · "}
          {credit.licenseUrl ? (
            <InlineLink href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">
              {credit.license}
            </InlineLink>
          ) : (
            credit.license
          )}
        </>
      )}
      {credit.sourceUrl && (
        <>
          {" · "}
          <InlineLink href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
            Wikimedia Commons
          </InlineLink>
        </>
      )}
    </p>
  );
}
