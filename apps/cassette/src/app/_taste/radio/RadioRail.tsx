"use client";

/**
 * The radio in the website's right rail: the Mac app's side view with a station in it (the founder,
 * 2026-11-16: "we should make an effort to unify these"). The column itself is the desk's, as wide (its head
 * saying Live, then "…" and Close; the station under it, scrolling in itself), and what's in it is the one shared
 * station view (components/radio/StationSide), the desk's own drawing. It shows on any page in the taste
 * frame while a station is tuned, on a window wide enough for the rail; the page steps aside for it as it
 * does for the preview player's, and a preview takes the rail over (one sound at a time: starting one stops
 * the radio anyway). Narrower, and on pages outside the frame, the corner dock (RadioDock) keeps playing it;
 * it reads useRadioInRail to stay out of the way while this shows.
 *
 * What differs from the desk is only what a click does on the website: a song we carry goes to its record's
 * page (one we don't, to a search for it), the station's name and a station like it to their pages; the
 * station's website and where to support it are in "…", as in the app.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { forwardRef, useEffect, useLayoutEffect, useRef, type AnchorHTMLAttributes, type CSSProperties } from "react";
import { Glyph, KitProvider, tokens as kit, useMenu, type KitLinkProps, type MenuEntry, Button, PlayKey, ActionRow, SaveKey } from "@discovery/cassette-kit";
import { useRailWide } from "@/app/_taste/PlayerDock";
import { usePlayerMaybe } from "@/app/_taste/player";
import { accentVars, useCoverAccent } from "@/app/_taste/colour";
import { albumHref } from "@/app/_taste/links";
import { AlbumCover } from "@/app/components/AlbumCover";
import { useRadioNow } from "@/app/components/radio/RadioProvider";
import { setRadioInRail } from "@/app/components/radio/rail-claim";
import { StationSide, useStationPage, type SideSong } from "@/app/components/radio/StationSide";
import { inPanelFrame } from "@/lib/app-surface";
import { holdInPlace, notePresses, useOnPage } from "@/app/_taste/hold-in-place";
import r from "./rail.module.css";
import { giveMenu } from "@/lib/radio/give";

const KitLink = forwardRef<HTMLAnchorElement, KitLinkProps>(function KitLink({ href, ...rest }, ref) {
  return <Link ref={ref} href={href} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} />;
});

/** A song we don't carry, looked for (the desk's way: "Look for it on Cassette"). */
const searchFor = (x: SideSong) => `/search?q=${encodeURIComponent(`${x.artist} ${x.title}`.slice(0, 80))}`;

const outside = (href: string) => window.open(href, "_blank", "noopener");

export function RadioRail() {
  const radio = useRadioNow();
  const router = useRouter();
  const player = usePlayerMaybe();
  const wide = useRailWide();
  const { station, status } = radio;
  // in the account window's side panel the window plays the radio and shows it, never the page
  const on = !!station && status !== "idle" && wide && !player?.track && !inPanelFrame();
  const heard = on ? radio.nowPlaying?.track : null;
  const page = useStationPage(on ? station!.slug : null, heard ? `${heard.artist}\u0000${heard.title}` : null);
  // the station's colour from its mark, as the desk tints its side view (desk/Player useTint)
  const accent = useCoverAccent(on ? station!.image : null);
  const cm = useMenu();
  const own = useRef<HTMLElement>(null);

  useEffect(() => {
    setRadioInRail(on);
    return () => setRadioInRail(false);
  }, [on]);

  // the page steps aside for the rail, as it does for the preview player's, holding what was pressed at its height
  // (hold-in-place.ts): only for a station tuned or stopped by a press here, never for the rail arriving or leaving
  // with a page (Back, Forward, a link) or a window crossing the rail's width. Before the first paint, as the
  // player's is: a preview taking the rail over takes this off and sets its own in the same commit, and a layout
  // effect's going always comes before the next one's setting.
  useEffect(() => notePresses(), []);
  const onPage = useOnPage();
  //
  // The frame is the rail's own parent (PageFrame draws it straight inside its root), found from the rail itself, never
  // through the frame's ref: arriving on a new page with a station on (a link from one station's page to another's),
  // the rail mounts in the same commit as its frame, and React fills a parent's ref only after its children's layout
  // effects have run. Read through that ref, the frame was still empty here, so the page never stepped aside, the rail
  // stood at no width and the corner dock kept out of its way: no radio on screen at all (BUG-1520, card #1742).
  useLayoutEffect(() => {
    const root = own.current?.parentElement;
    if (!on || !root) return;
    // "radio": the rail as wide as the Mac app's side column, not the video player's (taste.module.css)
    if (onPage()) holdInPlace(root, { pressed: true });
    root.setAttribute("data-rail", "radio");
    return () => {
      if (onPage()) holdInPlace(root, { pressed: true });
      root.removeAttribute("data-rail");
    };
  }, [on, onPage]);

  if (!on || !station) return null;

  const paper = accentVars(accent) as Record<string, string>;
  const tint = { ...paper, "--pk-tint-text": paper["--accent-ink"], "--pk-tint-glow": accent } as CSSProperties;
  // where it's from, as the desk's line says it: its network where that isn't its name, its city, Live
  const kicker = [station.sourceLabel !== station.name ? station.sourceLabel : null, station.cityLabels[0], station.kind === "station" ? "Live" : null]
    .filter(Boolean)
    .join(" · ");
  const saved = radio.saved.has(station.slug);
  const save = async () => {
    if ((await radio.toggleSaved(station.slug, !saved)) === "signed-out") {
      router.push(`/sign-in?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  };
  const menu: MenuEntry[] = [
    { label: `Go to ${station.name}'s page`, onSelect: () => router.push(`/radio/${station.slug}`) },
    ...(station.homepage ? [{ label: `${station.name}'s website`, onSelect: () => outside(station.homepage!) }] : []),
    ...giveMenu(station, outside),
    "separator",
    { label: "Stop", onSelect: radio.stop },
  ];

  return (
    <KitProvider link={KitLink}>
      <aside ref={own} className={`${kit.kit} ${kit.follow} ${r.aside}`} aria-label="Radio">
        <div className={r.head}>
          {/* what the radio is doing, in the Mac app's own "Now" marker (the station's name and what's on take
              the column's top bar once its head scrolls away: components/radio/StationSide) */}
          <p className={r.status} data-state={status}>
            <i className={r.dot} aria-hidden="true" />
            {status === "playing" ? "Live" : status === "connecting" ? "Tuning in" : "No signal"}
          </p>
          <span className={r.keys}>
            <button type="button" className={r.key} aria-label="More" title="More" onClick={(e) => cm.open(e, menu)}>
              <Glyph name="more" size={19} />
            </button>
            <button type="button" className={r.key} aria-label="Stop the radio" title="Stop the radio" onClick={radio.stop}>
              <Glyph name="close" size={19} />
            </button>
          </span>
          {cm.menu}
        </div>
        <div className={r.body}>
          <StationSide
            style={tint}
            station={{ slug: station.slug, name: station.name, image: station.image, accent: station.accent, kicker }}
            page={page}
            live={radio.nowPlaying ?? page?.live ?? null}
            titleHref={`/radio/${station.slug}`}
            keys={
              <>
                <ActionRow halves>
                  {status === "error" ? (
                    <PlayKey job="action" state="idle" verb="Try again" onPress={() => radio.play(station.slug)} />
                  ) : (
                    <PlayKey job="action" state={status === "connecting" ? "loading" : "playing"} live onPress={radio.stop} />
                  )}
                  <SaveKey saved={saved} onPress={() => void save()} name={station.name} give="keep" />
                </ActionRow>
                {status === "error" && <p className={r.note}>{station.name} isn&apos;t answering right now.</p>}
              </>
            }
            picture={(src, px, opts) => <AlbumCover bare imageUrl={src} title="" size={px} sizes={`${px}px`} priority={opts?.priority} />}
            songHit={(x) =>
              x.match
                ? { href: albumHref(x.match.albumSlug), label: `See ${x.match.title} on Cassette` }
                : { href: searchFor(x), label: `Look for ${x.title} on Cassette` }
            }
            stationHit={(x) => ({ href: `/radio/${x.slug}`, label: `Go to ${x.name}` })}
          />
        </div>
      </aside>
    </KitProvider>
  );
}
