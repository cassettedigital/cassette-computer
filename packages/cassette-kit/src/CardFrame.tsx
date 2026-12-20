"use client";

import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useKitLink } from "./KitProvider";
import { PlayKey, type Playing } from "./PlayKey";
import { Ambient } from "./Ambient";
import s from "./nowcard.module.css";

/** The now-playing card's one key: what it does, and the state the card's record is in. */
export type CardFramePlay = { state: Playing; label: string; busy?: boolean; onPress: () => void };

/**
 * The now-playing card (the now-playing round; CardFrame's job, #1266, un-parked for it): "this is what you were
 * playing", Home's Resume and Deep dive in the windows (the phones draw the same card from nowplaying/spec.md). The
 * founder's pick of 2026-11-29, Beside: "Beside is better", with the key on the card's right ("There's so much room on
 * the righthand side - I think we can keep it there on all sizes"; "the play button being on the bottom right of the
 * album cover ain't it") and no song line ("adding the song name on the header - it's just messy feeling"):
 *   - the record's own wash behind the whole card (Ambient, the light frost; `light` from the app's read of the cover);
 *   - the cover at the card's start, settling in once on the kit's spring (never a fade);
 *   - the record's name in the page-title role, never cut: it wraps and grows up the card;
 *   - the artist in the record's ink (`ink`), the italic serif, as the player draws it;
 *   - a quiet progress line while it plays (`progress`, 0 to 1);
 *   - one key, the card disc, on the card's right, centred on its height.
 * No label over the name (the section head says Resume). With motion off it holds still.
 */
/**
 * The now-playing card's words never pass the cover's top or foot, and its name is never cut: measured at the name's own
 * role, a block taller than the cover, or a word wider than the words' room, steps the name down a role at a time
 * (data-step), to the section heading's size, its floor: the record head's rule for a name past its room
 * (E-record-head). At the floor a word may break (data-floor); past it the name keeps every line it needs and the card
 * grows, its cover and disc centred on the grown block (data-grow on the name, the record head's own mark: the
 * navigator, round 1129, on the founder's "we should always print it in full"). Measured again when the card's width or
 * the name changes, and once the fonts are in.
 */
function useNowNameFit(card: { current: HTMLElement | null }, title: string, size: string | undefined) {
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const floor = size === "big" ? 3 : 2;
    let width = -1;
    const fit = () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      const words = el.querySelector<HTMLElement>(`.${s.nowWords}`);
      const cover = el.querySelector<HTMLElement>(`.${s.nowCover}`);
      const name = el.querySelector<HTMLElement>(`.${s.nowName}`);
      delete el.dataset.step;
      delete el.dataset.floor;
      name?.removeAttribute("data-grow");
      if (!words || !cover || !name) return;
      const past = () => words.offsetHeight > cover.offsetHeight || name.scrollWidth > name.clientWidth + 1;
      for (let step = 1; step <= floor && past(); step++) el.dataset.step = String(step);
      if (el.dataset.step === String(floor)) el.dataset.floor = "";
      if (words.offsetHeight > cover.offsetHeight) name.setAttribute("data-grow", "");
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    void document.fonts?.ready.then(() => {
      width = -1;
      fit();
    });
    return () => watch.disconnect();
  }, [card, title, size]);
}

export function CardFrame({
  size = "wide",
  art,
  light,
  lift,
  ink,
  title,
  by,
  progress = null,
  href,
  onLook,
  play,
  onContextMenu,
}: {
  /** wide: Resume, leading Home; big: Deep dive's, a row of its own */
  size?: "wide" | "big";
  art: ReactNode;
  light: string | null;
  /** the paper laid over a dark light on the light paper (the app's useCoverFrost's lift) */
  lift?: string;
  /** the record's ink on the frost (frostInk, the app's useCoverFrost): the artist line and the progress line wear it */
  ink?: string;
  title: string;
  by?: string;
  progress?: number | null;
  href: string;
  /** a press on the cover: the host shows the record beside (the windows' single-click rule); without it the cover opens it */
  onLook?: (e: MouseEvent) => void;
  play: CardFramePlay;
  onContextMenu?: (e: MouseEvent) => void;
}) {
  const Link = useKitLink();
  const playing = play.state === "playing";
  const at = progress == null ? null : Math.min(1, Math.max(0, progress));
  const card = useRef<HTMLElement>(null);
  useNowNameFit(card, title, size);
  return (
    <article
      ref={card}
      className={s.nowCard}
      data-size={size}
      data-playing={playing || undefined}
      style={{ "--now-ink": ink } as CSSProperties}
      onContextMenu={onContextMenu}
    >
      <Ambient light={light} playing={playing} ramp="across" lift={lift} />
      <Link className={s.nowCover} href={href} aria-label={title} onClick={onLook}>
        {art}
      </Link>
      <div className={s.nowWords}>
        <Link className={s.nowName} href={href}>
          {title}
        </Link>
        {by ? <span className={s.nowBy}>{by}</span> : null}
        {at != null ? (
          <span className={s.nowTrack} role="progressbar" aria-label="Played" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)}>
            <span className={s.nowPlayed} style={{ "--now-at": at } as CSSProperties} />
          </span>
        ) : null}
      </div>
      <span className={s.nowKey}>
        <PlayKey job="card" state={play.state} label={play.label} busy={play.busy} onPress={play.onPress} />
      </span>
    </article>
  );
}
