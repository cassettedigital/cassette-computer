"use client";

/**
 * The one play key (design wave 4, C-play-sizes; the founder, 2026-11-22: "Oh thank god you captured all of these
 * stupid different play buttons. Yes yes yes, let's unify them."). Play, pause or stop, on every surface, at a size
 * picked by its job and never typed. It folds in the website's PlayButton (and HearIt, which wires it), the kit's
 * PlayDisc, PlayPill and PlayOver.
 *
 * The jobs, each one size from the scales (tokens.json, control.steps; the frame's density decides where it can):
 *   action   a page's play key with its words: "Preview album", "Play" (the action step, 48 on the website, the compact
 *            34 in the panes and windows); in a row of keys it gives way first (give "play": its short word, then its
 *            glyph)
 *   shelf    a Discover shelf's run key right after its name (D1: the named 26)
 *   card     the disc ending a wide card: On now, Resume, the sure result (40)
 *   row      the disc on a cover or at a row's end (34, 44 to hit)
 *   player   Now Playing's big disc (78, provisional: nothing was seen playing)
 *   over     the hover picture over art a click plays: a round disc three quarters of the art, at most 64 (tokens.json,
 *            control.overCover); a picture of what the click does, never a key of its own (aria-hidden, no pointer)
 *   number   the same picture where a track's number stands: the play triangle alone, in the page's accent
 *
 * `state` is this key's music as the player sees it: not docked (idle), loading, playing or paused. A live stream
 * (`live`) stops rather than pauses. A key says what pressing it does, on the website and in the windows alike (the
 * design navigator's call, 2026-11-25): its verb while nothing of it is docked, "Pause" while it plays or loads ("Stop"
 * for a live station), "Resume" while it's paused. What is playing is shown by the orange bars and the lit cover.
 */

import type { ReactNode } from "react";
import { buttonClass } from "./button-class";
import { Glyph } from "./Glyph";
import { Say } from "./Say";
import k from "./kit.module.css";
import o from "./playover.module.css";
import p from "./playkey.module.css";

/** This key's music, as the player sees it. */
export type Playing = "idle" | "loading" | "playing" | "paused";

export type PlayJob = "action" | "shelf" | "card" | "row" | "player" | "over" | "number";

type Pressed = {
  state: Playing;
  /** A live stream: it stops rather than pauses. */
  live?: boolean;
  /** What a press does; a sample key drawn by a server page (Admin's kit) has none. */
  onPress?: () => void;
  disabled?: boolean;
  /** Waiting on the music (a stream tuning in): the disc dims, the key says so to a screen reader. */
  busy?: boolean;
  /** What it does, for a screen reader: "Preview album, OK Computer, starting with Airbag". */
  label?: string;
  /**
   * A key that repeats what the thing it sits on already does (the search panel's top result, whose whole row is the
   * control): out of the tab order and unread, still there for a pointer.
   */
  echo?: boolean;
};

export type PlayKeyProps =
  | ({
      job: "action";
      /** The words while nothing of this is docked: "Preview album", "Play", "Tune in". */
      verb?: string;
      /** The verb's short form for a row with little room: "Preview". */
      short?: string;
      /** The words now, when they are none of those ("Try again", "Tuning in"). */
      word?: string;
      /** Every `word` it may say, held like its verb so the key never grows when one comes ("Try again"). */
      states?: string[];
    } & Pressed)
  | ({ job: "shelf" | "card" | "row" | "player"; label: string } & Pressed)
  | { job: "over" }
  | { job: "number"; align?: "start" | "end" | "center" };

/** A tile's or a station's play as the player kit says it (the glyph showing: play, pause or stop), as the play key's. */
export function fromGlyph(glyph: "play" | "pause" | "stop"): { state: Playing; live: boolean } {
  return { state: glyph === "play" ? "idle" : "playing", live: glyph === "stop" };
}

const glyphOf = (state: Playing, live?: boolean) => (state === "playing" || state === "loading" ? (live ? "stop" : "pause") : "play");

/** What pressing the key does, in its words. */
function wordsOf(state: Playing, verb: string, live?: boolean): string {
  if (state === "idle") return verb;
  if (state === "paused") return "Resume";
  return live ? "Stop" : "Pause";
}

const stop = (e: { preventDefault(): void; stopPropagation(): void }) => {
  e.preventDefault();
  e.stopPropagation();
};

export function PlayKey(props: PlayKeyProps): ReactNode {
  if (props.job === "over") {
    return (
      <span className={o.over} aria-hidden="true">
        <span className={o.face}>
          <Glyph name="play" />
        </span>
      </span>
    );
  }
  if (props.job === "number") {
    return (
      <span className={o.over} data-bare="" data-align={props.align ?? "start"} aria-hidden="true">
        {/* the triangle drawn tight to its own box, so it starts exactly where the number does */}
        <svg className={o.tri} viewBox="0 0 16 18" focusable="false">
          <path d="M1.5 1.9C1.5 1 2.5.4 3.3.9l11.6 7.2c.8.5.8 1.6 0 2.1L3.3 17.1c-.8.5-1.8-.1-1.8-1V1.9z" />
        </svg>
      </span>
    );
  }
  const { state, live, onPress, disabled, busy, label, echo } = props;
  const quiet = echo ? ({ tabIndex: -1, "aria-hidden": true } as const) : {};
  const glyph = glyphOf(state, live);
  const playing = state === "playing";
  if (props.job === "action") {
    const verb = props.verb ?? "Play";
    const word = props.word ?? wordsOf(state, verb, live);
    return (
      <button
        type="button"
        className={buttonClass("fill")}
        data-give="play"
        data-live={playing || undefined}
        aria-pressed={playing}
        aria-label={label}
        aria-busy={busy || undefined}
        disabled={disabled}
        {...quiet}
        onClick={(e) => {
          if (echo) e.stopPropagation();
          onPress?.();
        }}
      >
        {/* the key holds the room of its widest words across its states (its verb, Pause or Stop, Resume), so the keys
            beside it never move when the music starts or stops (E-eyeline). Each state's glyph and words travel
            together, centred as one in that room; the states it isn't in sit unseen in the same place, each giving way
            with the row as the shown one does */}
        <span className={p.words}>
          <span className={p.face}>
            <Glyph name={glyph} />
            <Say whole={word} short={state === "idle" && !props.word ? props.short : undefined} />
          </span>
          {[verb, live ? "Stop" : "Pause", "Resume", ...(props.states ?? [])]
            .filter((w, i, all) => w !== word && all.indexOf(w) === i)
            .map((w) => (
              <span key={w} className={`${p.face} ${p.held}`} aria-hidden="true">
                <Glyph name={glyph} />
                <Say whole={w} short={w === verb ? props.short : undefined} />
              </span>
            ))}
        </span>
      </button>
    );
  }
  if (props.job === "shelf") {
    return (
      <button
        type="button"
        className={`${buttonClass("fill")} ${p.shelf}`}
        data-round=""
        data-give="keep"
        data-live={playing || undefined}
        aria-pressed={playing}
        aria-label={label}
        disabled={disabled}
        onClick={(e) => {
          stop(e);
          onPress?.();
        }}
      >
        <Glyph name={glyph} />
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`${k.disc} ${p.disc}`}
      data-job={props.job}
      data-state={glyph}
      data-busy={busy || undefined}
      aria-label={label}
      aria-pressed={playing}
      disabled={disabled}
      onClick={(e) => {
        stop(e);
        onPress?.();
      }}
    >
      <span className={k.discFace}>
        <Glyph name={glyph} />
      </span>
    </button>
  );
}
