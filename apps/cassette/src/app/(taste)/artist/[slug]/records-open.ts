/**
 * Which record the artist page's list has open after a tap or a change of view (Records.tsx). In the account window's
 * side panel the record open by itself (the lead) is drawn shut on the narrow page (artist.module.css, data-auto;
 * round Account search), so what a person sees, not what the state holds, decides: `drawnShut` is read from the page's
 * own CSS at the moment they act.
 */

/** A tap on a record's row. Wide: it opens (the panel beside always shows one). Narrow: the open row closes, any
 *  other opens, and the lead drawn shut opens, since that is what was seen as shut. */
export function afterTap({ open, slug, wide, drawnShut }: { open: string | null; slug: string; wide: boolean; drawnShut: boolean }): string | null {
  if (wide || drawnShut) return slug;
  return open === slug ? null : slug;
}

/** A new view (sort or show). The open record stays when the new list holds it; else the lead or the first row opens,
 *  except that a person changing it on a narrow page closes it rather than opening one they didn't pick. A lead drawn
 *  shut is shut for real once a person changes the view by hand, so it never pops open with its Buy. */
export function afterView({
  open,
  slugs,
  byHand,
  wide,
  drawnShut,
  first,
}: {
  open: string | null;
  slugs: readonly string[];
  byHand: boolean;
  wide: boolean;
  drawnShut: boolean;
  first: string | null;
}): string | null {
  if (byHand && drawnShut) return null;
  if (open && slugs.includes(open)) return open;
  return byHand && !wide ? null : first;
}
