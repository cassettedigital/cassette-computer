/**
 * A form's key at the end of its field: the arrow alone in the filled circle (the founder, 2026-12-18: "a little
 * 'enter' or 'submit' arrow, instead of a full word"; "Build B"; then "Move the masthead search onto the arrow too"),
 * named by its words for a screen reader, the loading ring turning while it works. It does what Enter does in its
 * field. Its size is the field's to set: the place it sits in sets `--key-action` to the ladder's row step (34, a key
 * at a row's end; Field's `send`, the masthead's search), since the kit's Button takes a look, never a size.
 */

import { Glyph } from "@discovery/cassette-kit";
import { Button } from "./Button";

export function SendArrow({ name, busy, disabled }: { name: string; busy?: boolean; disabled?: boolean }) {
  return <Button look="fill" round type="submit" give="keep" disabled={disabled} busy={busy} aria-label={name} icon={<Glyph name={busy ? "loading" : "arrow"} />} />;
}
