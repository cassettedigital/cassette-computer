"use client";

/**
 * Save's one key, on every surface (round Save, card 1381; the founder, 2026-12-05: "one button that makes doing all
 * of those feel easy and natural"). The bookmark is Save's only glyph: outline until saved, then filled, and the fill
 * answers the press with the kit's spring. Plus and check are retired for Save. Its words are Save and Saved where
 * the key has room, held at the wider so nothing beside it moves (E-key-widest); in a row short of room it gives its
 * word up and keeps the bookmark (ActionRow's "word" step), and `round` is the bookmark alone in a circle (a cover's
 * keys, a song row, a rail). No toast, no line: the fill is the answer.
 *
 * It only draws and answers a press. Where the save goes is its caller's: the website's records and songs go to
 * /api/saves (SaveRecord), a station to the follow edge (SaveStationKey). `name` is what it saves, for a screen
 * reader: "Save Ride Lonesome", then "Saved Ride Lonesome. Remove it".
 */

import { useState } from "react";
import { Button, type Give } from "./Button";
import type { ButtonLook } from "./button-class";
import { Glyph } from "./Glyph";
import { Say } from "./Say";
import s from "./save-key.module.css";

export function SaveKey({
  saved,
  onPress,
  name,
  round = false,
  look = "line",
  give = "word",
  busy,
}: {
  saved: boolean;
  onPress: () => void;
  /** What it saves, for its spoken name. */
  name: string;
  /** The bookmark alone in a circle. */
  round?: boolean;
  look?: ButtonLook;
  give?: Give;
  busy?: boolean;
}) {
  // the spring plays on a press that saves, never when a page opens on something already saved
  const [presses, setPresses] = useState(0);
  const press = () => {
    if (!saved) setPresses((n) => n + 1);
    onPress();
  };
  const mark = (
    <span key={presses} className={s.mark} data-spring={saved && presses > 0 ? "" : undefined} data-ink={round && look === "word" ? "" : undefined} aria-hidden="true">
      <Glyph name="bookmark" filled={saved} size={round ? 16 : 14} />
    </span>
  );
  const label = saved ? `Saved ${name}. Remove it` : `Save ${name}`;
  if (round) return <Button look={look} round icon={mark} aria-pressed={saved} aria-label={label} busy={busy} onClick={press} />;
  return (
    <Button
      look={look}
      give={give}
      icon={mark}
      aria-pressed={saved}
      aria-label={label}
      busy={busy}
      onClick={press}
      states={[<Say key="save" whole="Save" />, <Say key="saved" whole="Saved" />]}
    >
      <Say whole={saved ? "Saved" : "Save"} />
    </Button>
  );
}
