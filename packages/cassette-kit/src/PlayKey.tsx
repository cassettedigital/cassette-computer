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
 *   shelf    a Discover shelf's run key right after its name (D1: the named 26, the founder's filled round key)
 *   card     the key ending a wide card: On now, Resume, Deep dive, the sure result, the dock (40)
 *   row      the key at a row's end or on a tile's corner (34, the finger's 44 reaching past it unseen)
 *   player   Now Playing's big key (78)
 *   panel    the website's YouTube panel's key between previous and next, down the right (the action step, 48)
 *   cover    the key in the middle of a picture a press plays, the shared song's arrival (the over-a-cover size, 64)
 *   over     the hover picture over art a click plays: a disc three quarters of the art, at most 64 (tokens.json,
 *            control.overCover); a picture of what the click does, never a key of its own (aria-hidden, no pointer).
 *            `always` shows it without a pointer (a video's still, waiting for its first press)
 *   number   the same picture where a track's number stands: the row's triangle alone, in the page's accent, centred on
 *            the middle of the capitals of the line it stands in (the song's name, where the number shares its line:
 *            its host sets --play-line-font to the name's font; else the number's own line)
 *
 * One model (round play; the founder, 2026-12-09, and their pick "B, paper glass"; tokens.json play): one triangle,
 * play.triangle.share of the key's room, its drawing written once (play.generated.ts). The backdrop is one question,
 * answered by the part that places the key and never by a screen: a picture under it (`on="picture"`: a tile's cover, a
 * station's art, a video's still) takes the paper glass; anything else (`on="calm"`, the default: a card, a row, the
 * player) takes nothing, the triangle alone in the page's ink, a wash of the ink growing in behind it while pointed at.
 *
 * The transport's lead key (`lead`: the key between previous and next on Now Playing, the Mac and Windows player and the
 * website's YouTube panel; board card 1804, the founder, 2026-12-18: "It's a PRIMARY PRIMARY PRIMARY action", "it should
 * feel like it matches the artist color") is the one exception to that question: whatever is under it, it wears a filled
 * disc its room's size in the record's colour as the artist's name wears it on that paper (--pk-tint-text in the kit's
 * frames, --accent-ink on the taste pages; the paper's ink where the record has none), its glyph in the paper's own
 * colour (tokens.json play.lead). The mini players keep the bare triangle ("the more reserved/standard play button").
 *
 * `state` is this key's music as the player sees it: not docked (idle), loading, playing or paused. A live stream
 * (`live`) stops rather than pauses. A key says what pressing it does, on the website and in the windows alike (the
 * design navigator's call, 2026-11-25): its verb while nothing of it is docked, "Pause" while it plays ("Stop" for a
 * live station), "Resume" while it's paused. While it loads it shows the action a press takes, with the loading arc
 * round its edge (the design navigator, 2026-12-11): a press on a loading song plays it, so its triangle and its verb;
 * a press on a station still tuning in stops it, so Stop. What is playing is shown by the orange bars and the lit cover.
 */

import type { CSSProperties, ReactNode } from "react";
import { Bone, useWaiting } from "./Bone";
import { buttonClass, waitingKeyClass } from "./button-class";
import { Glyph } from "./Glyph";
import { PLAY } from "./play.generated";
import { Say } from "./Say";
import o from "./playover.module.css";
import p from "./playkey.module.css";

/** This key's music, as the player sees it. */
export type Playing = "idle" | "loading" | "playing" | "paused";

export type PlayJob = "action" | "shelf" | "card" | "row" | "player" | "panel" | "cover" | "over" | "number";

/** What lies under a key without words, as the part that places it knows: a picture (a cover, a photo, a station's art,
    a video's still) takes the glass; anything else nothing (tokens.json play, round play). */
export type PlayGround = "picture" | "calm";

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
   * control): out of the tab order and unread, still there for a pointer. A key without words says what it does as
   * its tooltip instead (its label), the one way to read its name.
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
  | ({ job: "shelf"; label: string } & Pressed)
  | ({
      job: "card" | "row" | "player" | "panel";
      label: string;
      on?: PlayGround;
      /** The transport's lead key, between previous and next: a disc in the record's colour, whatever is under it. */
      lead?: boolean;
      /** The lead key's colour where its host knows the song but its page carries none: the record's colour as its
          artist's name wears it on this paper (accentVars' --accent-ink). Left out, it reads the page's. */
      ink?: string;
    } & Pressed)
  | ({ job: "cover"; label: string } & Pressed)
  | { job: "over"; always?: boolean }
  | { job: "number"; align?: "start" | "end" | "center" };

/** A tile's or a station's play as the player kit says it (the glyph showing: play, pause or stop), as the play key's. */
export function fromGlyph(glyph: "play" | "pause" | "stop"): { state: Playing; live: boolean } {
  return { state: glyph === "play" ? "idle" : "playing", live: glyph === "stop" };
}

/** The glyph of what a press does: Pause (Stop live) while it plays; while it loads, play, or Stop for a station tuning in. */
const glyphOf = (state: Playing, live?: boolean) => (state === "playing" || (state === "loading" && live) ? (live ? "stop" : "pause") : "play");

/** What pressing the key does, in its words. */
function wordsOf(state: Playing, verb: string, live?: boolean): string {
  if (state === "idle" || (state === "loading" && !live)) return verb;
  if (state === "paused") return "Resume";
  return live ? "Stop" : "Pause";
}

/** play, pause or stop in a key's room (play.generated.ts): drawn at the room's size, the triangle the model's share of it. */
function InRoom({ glyph }: { glyph: "play" | "pause" | "stop" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PLAY.room[glyph]} />
    </svg>
  );
}

const stop = (e: { preventDefault(): void; stopPropagation(): void }) => {
  e.preventDefault();
  e.stopPropagation();
};

export function PlayKey(props: PlayKeyProps): ReactNode {
  // inside a waiting set the action key draws its waiting form (Bone.tsx): its own box, its words held unseen
  const waiting = useWaiting();
  if (props.job === "over") {
    return (
      <span className={o.over} data-always={props.always || undefined} aria-hidden="true">
        <span className={o.face} data-play-glass="">
          <InRoom glyph="play" />
        </span>
      </span>
    );
  }
  if (props.job === "number") {
    return (
      <span className={o.over} data-play-number="" data-align={props.align ?? "start"} aria-hidden="true">
        {/* a line in the number's own font, so its baseline is the number's; the anchor on it carries the name's font
            (--play-line-font), and the triangle stands centred on the middle of that font's capitals (play.css) */}
        <span data-play-line="">
          <span data-play-at="">
            <svg data-play-tri="" viewBox={PLAY.tight.viewBox} focusable="false">
              <path d={PLAY.tight.play} />
            </svg>
          </span>
        </span>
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
    // the key holds the room of its widest words across its states (its verb, Pause or Stop, Resume), so the keys beside
    // it never move when the music starts or stops (E-eyeline). Each state's glyph and words travel together, centred as
    // one in that room; the states it isn't in sit unseen in the same place, each giving way with the row as the shown
    // one does
    const words = (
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
    );
    if (waiting) {
      return (
        <span className={waitingKeyClass} data-give="play" data-waiting="" aria-hidden="true">
          <Bone shape="fill" />
          {words}
        </span>
      );
    }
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
        {words}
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
  // card, row, player, panel and cover: the triangle in its room, glass over a picture, nothing on calm ground; the
  // transport's lead key its disc in the record's colour, whatever is under it
  const lead = props.job !== "cover" && !!props.lead;
  const leadInk = props.job !== "cover" && lead ? props.ink : undefined;
  const on: PlayGround | "lead" = lead ? "lead" : props.job === "cover" ? "picture" : (props.on ?? "calm");
  const loading = busy || state === "loading";
  return (
    <button
      type="button"
      className={p.disc}
      data-play-disc=""
      data-job={props.job}
      data-on={on}
      data-state={glyph}
      data-busy={loading || undefined}
      style={leadInk ? ({ "--play-lead": leadInk } as CSSProperties) : undefined}
      aria-label={label}
      aria-pressed={playing}
      aria-busy={loading || undefined}
      disabled={disabled}
      {...quiet}
      title={echo ? label : undefined}
      onClick={(e) => {
        stop(e);
        onPress?.();
      }}
    >
      <span className={p.discFace} data-play-face="" data-play-glass={on === "picture" ? "" : undefined}>
        <InRoom glyph={glyph} />
      </span>
    </button>
  );
}
