"use client";

/**
 * The play disc a tile and a station row share: the one play key at the row step. No sheet of its own: the key's
 * rules are PlayKey's (playkey.module.css), and where it sits is its host's.
 *
 */

import { type PlayState } from "./Controls";
import { fromGlyph, PlayKey, type PlayGround } from "./PlayKey";

export type TilePlay = { state: PlayState; label: string; busy?: boolean; onClick: () => void };

/** A tile's or a station row's play key: the one play key at the row step, its glyph the play state's; over a tile's
    picture it wears the glass, at a station row's end it stands alone (round play). */
export function Disc({ state, label, busy, onClick, on }: TilePlay & { on?: PlayGround }) {
  return <PlayKey job="row" {...fromGlyph(state)} label={label} busy={busy} onPress={onClick} on={on} />;
}
