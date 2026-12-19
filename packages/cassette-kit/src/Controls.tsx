"use client";

/**
 * The player's controls, one per iPhone component (the play disc, the pills and their pair fold into PlayKey, Button
 * and ActionRow at design wave 4):
 *
 *   PlayerTransport  PlayerControlView: previous, the big disc (PlayKey's player job, the transport's lead key: a disc in
 *                    the record's colour, board card 1804), next, spread across the row
 *                    (ActionRow's transport form, D44; its sizes provisional: never seen playing); previous and next
 *                    are bare glyphs
 *   PlayerFoot       the foot row: AirPlay on the left, the queue on the right (a filled capsule while
 *                    the queue is showing), 32pt in from the edges; `middle` sits between them (a
 *                    computer's volume, which a phone leaves to its side buttons)
 *   QueueModes       the Up Next header's shuffle and repeat (ContextQueueNextSectionHeader): shuffle on
 *                    lights its glyph in the live orange on a clear ground; repeat on is a filled
 *                    capsule, its glyph showing all or one
 */

import type { ReactNode } from "react";
import { ActionRow } from "./ActionRow";
import { Glyph, ICON } from "./Glyph";
import { PlayKey } from "./PlayKey";
import { useKitLink } from "./KitProvider";
import s from "./controls.module.css";

export type PlayState = "play" | "pause" | "stop";

export function PlayerTransport({
  state,
  busy,
  onToggle,
  onPrevious,
  onNext,
  previousLabel = "Previous",
  nextLabel = "Next",
}: {
  state: PlayState;
  /** waiting on the music: the play key wears the loading arc round what a press does */
  busy?: boolean;
  onToggle: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  previousLabel?: string;
  nextLabel?: string;
}) {
  return (
    <ActionRow form="transport">
      <button type="button" className={s.side} aria-label={previousLabel} disabled={!onPrevious} onClick={onPrevious}>
        <Glyph name="previous" size={28} />
      </button>
      <PlayKey
        job="player"
        lead
        state={state === "play" ? "idle" : "playing"}
        live={state === "stop"}
        label={state === "play" ? "Play" : state === "pause" ? "Pause" : "Stop"}
        busy={busy}
        onPress={onToggle}
      />
      <button type="button" className={s.side} aria-label={nextLabel} disabled={!onNext} onClick={onNext}>
        <Glyph name="next" size={28} />
      </button>
    </ActionRow>
  );
}

export function PlayerFoot({
  devicesHref,
  queueOn,
  onQueue,
  middle,
}: {
  /** Where the AirPlay glyph goes on a computer: the devices the music could play on. */
  devicesHref?: string;
  queueOn: boolean;
  onQueue?: () => void;
  middle?: ReactNode;
}) {
  const Link = useKitLink();
  return (
    <div className={s.foot}>
      {devicesHref ? (
        <Link href={devicesHref} className={s.footKey} aria-label="Devices">
          <Glyph name="airplay" size={ICON.control} />
        </Link>
      ) : (
        <span />
      )}
      {middle && <div className={s.footMiddle}>{middle}</div>}
      {onQueue && (
        <button type="button" className={s.footKey} aria-label="Up next" aria-pressed={queueOn} onClick={onQueue}>
          <Glyph name="list" size={ICON.control} />
        </button>
      )}
    </div>
  );
}

export type RepeatMode = "off" | "all" | "one";

export function QueueModes({
  shuffle,
  repeat,
  onShuffle,
  onRepeat,
  keepPlaying,
}: {
  shuffle: boolean;
  repeat: RepeatMode;
  onShuffle: () => void;
  onRepeat: () => void;
  /** Keep playing, after repeat: on, off, or waiting while repeat is on (a press turns repeat off). */
  keepPlaying?: { state: "on" | "off" | "waiting"; onToggle: () => void };
}) {
  const repeatLabel = repeat === "off" ? "Repeat: off" : repeat === "all" ? "Repeat: all" : "Repeat: this song";
  const keepLabel =
    keepPlaying?.state === "on" ? "Keep playing: on" : keepPlaying?.state === "waiting" ? "Keep playing: waiting while repeat is on" : "Keep playing: off";
  return (
    <span className={s.modes}>
      <button type="button" className={s.modeKey} data-mode="shuffle" aria-pressed={shuffle} aria-label="Shuffle" title={shuffle ? "Shuffle: on" : "Shuffle: off"} onClick={onShuffle}>
        <Glyph name="shuffle" size={ICON.row} />
      </button>
      <button type="button" className={s.modeKey} data-mode="repeat" aria-pressed={repeat !== "off"} aria-label={repeatLabel} title={repeatLabel} onClick={onRepeat}>
        <Glyph name={repeat === "one" ? "repeatOne" : "repeat"} size={ICON.row} />
      </button>
      {keepPlaying && (
        <button
          type="button"
          className={s.modeKey}
          data-mode="keep"
          data-waiting={keepPlaying.state === "waiting" || undefined}
          aria-pressed={keepPlaying.state === "on"}
          aria-label={keepLabel}
          title={keepLabel}
          onClick={keepPlaying.onToggle}
        >
          <Glyph name="keepPlaying" size={ICON.row} />
        </button>
      )}
    </span>
  );
}
