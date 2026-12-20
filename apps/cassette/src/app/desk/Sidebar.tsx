"use client";

/**
 * The rail: where you are, what's on, and everything you keep, one click from playing.
 *
 *   top       the mark (the sidebar key, search and the account live in the window's header, WindowHeader: the
 *             rail is plain navigation, the founder 2026-12-19: "make the left purely for basic nav")
 *   places    Home, Albums, Artists, Playlists, Discover, Radio, Devices: names only (counts and a
 *             connected line were noise). Radio names the station that's on.
 *   library   your playlists, your stations and the records you've played lately, as rows with their
 *             art (a desktop player's library, not a list of words). The kit's switch along its head
 *             filters it; under the pointer the art becomes a play key; what's playing wears the bars;
 *             a click looks into it in the side view; a right click opens its menu. It runs to the
 *             rail's foot and scrolls on its own. The switch's keys go in the person's order and can be
 *             hidden, key and rows, from a key's right-click or by dragging a key (rail-kinds.ts; the
 *             founder, 2026-12-19, "B, key and rows"); the list under All follows the keys' order.
 *
 * Folded, the rail keeps the mark, the icons and the library's art, each where it was, with names as tooltips.
 * Nothing in it moves when the window's status changes: that is the header's (WindowHeader). No rules between
 * anything; the place you're on is a lit row.
 */

import { EDIT_HOME_LINE } from "./EditHome";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { LogoMark } from "@/app/_taste/Brand";
import { useRadio } from "@/app/components/radio/RadioProvider";
import { useSatelliteSide } from "./ThisComputer";
import { useOwned } from "./owned";
import { useDesk } from "./DeskShell";
import type { DeskAccount } from "./DeskShell";
import { signOut } from "@/lib/sign-out";
import { feedbackMenuItem } from "@/app/components/feedback-door";
import { AvatarDisc } from "@/app/components/AvatarDisc";
import type { useDesktopUpdate } from "@/app/components/UpdatePill";
import { inDesktopApp, openOutside } from "@/lib/open-outside";
import { PUBLIC_SITE_URL } from "@/lib/urls";
import { Glyph, Place, Places, useMenu, Waveform, WordArt, type Concept, type MenuEntry, ICON } from "@discovery/cassette-kit";
import { SegmentedMove } from "@discovery/cassette-kit/segmented-move";
import { playlistSongs } from "./playlists";
import { Art, albumCovers } from "./Art";
import { useListening } from "./listening";
import { useSavedStations } from "./saved-stations";
import { useStationMenu } from "./station-menu";
import { useLibraryIngest } from "@/lib/library-ingest";
import { importStatus, type ImportStatus } from "@/lib/import-status";
import { useDragging, useDragOver, useDropMusic } from "./drag";
import { KIND_WORD, LibraryRow, type LibraryItem, type LibraryKind } from "./LibraryRow";
import { useStartRecord } from "./Player";
import { useAddToPlaylist, useQueueLines, useRecordMenu } from "./Shelves";
import { useOnline } from "./network";
import { useHomePrefs } from "./use-home-prefs";
import { KIND_WORDS, hiddenKinds, moveKind, shownKinds, stepKind, withKindHidden, type RailKind } from "./rail-kinds";
import { useShell } from "@/app/dashboard/_shell/shell-context";
import { DESK, deskPlaylist, type OwnedTrack } from "./types";
import { DiscRow } from "./disc";
import d from "./desk.module.css";

/** A place on the rail (the kit's), lit while you're on its page, or one under it unless it's exact. */
/** Devices' line while music goes in: a small bar and the count ("12 of 58"), or what it's doing. */
function ImportLive({ s }: { s: ImportStatus }) {
  const count = /(\d+) of (\d+)/.exec(s.line);
  return (
    <>
      <span className={d.liveBar} data-run={s.progress === null || undefined} aria-hidden="true">
        <i style={{ width: `${Math.round((s.progress ?? 0) * 100)}%` }} />
      </span>
      {count ? `${count[1]} of ${count[2]}` : s.verb}
    </>
  );
}

function RailPlace({ href, label, glyph, live, exact, menu }: { href: string; label: string; glyph: Concept; live?: ReactNode; exact?: boolean; /** what a right-click on it offers */ menu?: MenuEntry[] }) {
  const path = usePathname();
  const cm = useMenu();
  const on = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return (
    <>
      <Place href={href} label={label} glyph={<Glyph name={glyph} size={ICON.row} />} current={on} live={live} onMenu={menu ? (e) => cm.open(e, menu) : undefined} />
      {menu && cm.menu}
    </>
  );
}

type Kind = "all" | LibraryKind;
type Item = LibraryItem;

const FILTER_KEY = "desk-taste-rail-filter";

// The account key and the update key draw in the window's header (WindowHeader) and are kept in this file, their
// first home, until each moves onto a part of its own: the avatar's key and the accent key are raw buttons today.

/**
 * The account, at the window header's right (WindowHeader): the avatar opens the desk's own menu (the kit's, as every menu here is, kept inside the window). The
 * same places as every rail's account menu: the other workspaces you can go to, then one Account row (Account and
 * Settings are one place, round Account, the founder 2026-12-06: it opens the window's own Account on You), then
 * Feedback (the one door every menu shares, components/feedback-door) and signing out. The artist studio lives on the
 * website, so it opens in the browser rather than in a window that can't draw it.
 */
export function AccountKey({ account }: { account: DeskAccount & { studioLabel?: string } }) {
  const router = useRouter();
  const cm = useMenu();
  // isCreator: anyone Studio lets in (an artist, a writer, a site admin); studioLabel: "Studio" for everyone
  const { user, isCreator, isAdmin, studioLabel = "Studio" } = account;
  const name = user.name?.trim() || user.email?.split("@")[0] || "Account";
  const items: MenuEntry[] = [
    ...(user.email ? ([{ caption: user.email }] as MenuEntry[]) : []),
    // the website opens Studio in place; only the desktop app, which can't draw it, hands it to the browser
    ...(isCreator ? ([{ label: studioLabel, onSelect: () => (inDesktopApp() ? openOutside(`${PUBLIC_SITE_URL}/studio`) : router.push("/studio")) }] as MenuEntry[]) : []),
    ...(isAdmin ? ([{ label: "Admin", onSelect: () => (inDesktopApp() ? openOutside(`${PUBLIC_SITE_URL}/admin/pipeline`) : router.push("/admin/pipeline")) }] as MenuEntry[]) : []),
    ...(isCreator || isAdmin ? (["separator"] as MenuEntry[]) : []),
    { label: "Account", onSelect: () => router.push(`${DESK}/account`) },
    "separator",
    feedbackMenuItem(),
    { label: "Sign out", onSelect: signOut },
  ];
  return (
    <span className={d.accountKey}>
      <button type="button" className={d.avatarKey} aria-label={`Account menu for ${name}`} title={name} onClick={(e) => cm.open(e, items)}>
        <AvatarDisc image={user.image} preset={user.avatarPreset} name={user.name} email={user.email} size={30} />
      </button>
      {cm.menu}
    </span>
  );
}

/**
 * A newer app: one click installs it and the app restarts (the founder, 2026-10-27). Its one place is the window
 * header's right, beside the account, on every system (the founder, 2026-12-19: "We already make room on the top right for
 * 'update'"). Nothing while the app is current, or on the web.
 */
export function WindowUpdate({ version, installing, install }: Pick<ReturnType<typeof useDesktopUpdate>, "version" | "installing" | "install">) {
  if (!version) return null;
  return (
    <button
      type="button"
      className={d.winUpdate}
      onClick={() => void install()}
      disabled={installing}
      data-installing={installing || undefined}
      aria-label={installing ? "Updating Cassette" : `Update to ${version}`}
      title={installing ? "Updating Cassette…" : `Cassette ${version} is ready. Installing it restarts the app.`}
    >
      <span className={d.updateDot} aria-hidden="true" />
      <span>{installing ? "Updating…" : "Update"}</span>
    </button>
  );
}

/**
 * While music is being dragged, the library's first row: let go on it and a new playlist starts with what's
 * dragged, named after it (the founder's wife, 2026-11-21: dropping should make a playlist as well as fill one).
 */
function NewPlaylistDrop({ slim }: { slim: boolean }) {
  const dropping = useDragOver("new");
  return (
    <li className={d.libItem} data-drop-playlist="new" data-drop={dropping || undefined} data-new="">
      <span className={d.libArt} data-kind="new" aria-hidden="true">
        <Glyph name="plus" size={19} />
      </span>
      {!slim && (
        <span className={d.libText}>
          <span className={d.libTitle}>New playlist</span>
          <span className={d.libLine}>Drop here to start one</span>
        </span>
      )}
    </li>
  );
}

function Library({ slim }: { slim: boolean }) {
  const data = useDesk();
  const radio = useRadio();
  const savedStations = useSavedStations();
  const stationMenu = useStationMenu();
  const recordMenu = useRecordMenu();
  const queue = useQueueLines();
  const { track, status, playList, toggle } = useOwned();
  const { recent } = useListening();
  const st = useStartRecord();
  const router = useRouter();
  const cm = useMenu();
  const online = useOnline();
  const { showToast } = useShell();
  const [kind, setKind] = useState<Kind>("all");
  const { prefs, change } = useHomePrefs();
  // the window's one drop (drag.tsx): onto a playlist, or onto "New playlist" to start one
  const { toNew, toPlaylist } = useAddToPlaylist();
  useDropMusic((target, music) => (target === "new" ? void toNew(music) : toPlaylist(target, music)));
  const dragging = useDragging();
  useEffect(() => {
    try {
      const k = localStorage.getItem(FILTER_KEY) as Kind | null;
      if (k === "playlist" || k === "station" || k === "record") setKind(k);
    } catch {}
  }, []);
  const pick = (k: Kind) => {
    setKind(k);
    try {
      localStorage.setItem(FILTER_KEY, k);
    } catch {}
  };
  const playing = status === "playing";
  const items = useMemo<Item[]>(() => {
    const playlists: Item[] = data.playlists.map((p) => ({
      key: `p-${p.id}`,
      kind: "playlist",
      title: p.name,
      line: `${p.songs} ${p.songs === 1 ? "song" : "songs"}`,
      look: { kind: "playlist", id: p.id },
      playlist: { id: p.id, name: p.name },
      art: p.cover ? <Art src={p.cover} sizes="40px" size={40} /> : <WordArt name={p.name} accent="#6B5A44" />,
      on: false,
      live: false,
      play: async () => {
        const list = await playlistSongs(p.id).catch(() => [] as OwnedTrack[]);
        if (list.length) playList(list, 0, { from: { kind: "playlist", id: p.id } });
        else router.push(deskPlaylist(p.id));
      },
      menu: [
        { label: "Play", onSelect: () => void playlistSongs(p.id).then((l) => l.length && playList(l, 0, { from: { kind: "playlist", id: p.id } })) },
        ...queue(() => playlistSongs(p.id)),
        "separator",
        { label: "Open the playlist", onSelect: () => router.push(deskPlaylist(p.id)) },
      ],
    }));
    const stations: Item[] = savedStations
      .map((slug) => data.stations.find((s) => s.slug === slug))
      .filter((s): s is (typeof data.stations)[number] => !!s)
      .map((s) => {
        const on = radio.isCurrent(s.slug) && radio.status !== "idle";
        return {
          key: `s-${s.slug}`,
          kind: "station",
          title: s.name,
          line: s.kicker,
          look: { kind: "station", slug: s.slug },
          art: s.image ? <Art src={s.image} sizes="40px" size={40} /> : <WordArt name={s.name} accent={s.accent} />,
          on,
          live: on && radio.status === "playing",
          play: () => (online || on ? radio.toggle(s.slug) : showToast("Radio needs the internet")),
          menu: stationMenu(s.slug),
        };
      });
    const records: Item[] = recent.slice(0, 8).map((a) => {
      const on = track?.albumKey === a.key;
      return {
        key: `r-${a.key}`,
        kind: "record",
        title: a.title,
        line: a.artist,
        look: { kind: "record", key: a.key },
        art: <Art src={albumCovers(a, 40)} sizes="40px" size={40} />,
        on,
        live: on && playing,
        play: () => (on ? toggle() : void st.start(a.key)),
        menu: recordMenu(a, { play: [{ label: on ? (playing ? "Pause" : "Resume") : "Play", onSelect: () => (on ? toggle() : void st.start(a.key)) }] }),
      };
    });
    return [...playlists, ...stations, ...records];
  }, [data, savedStations, stationMenu, recent, radio, track, playing, playList, toggle, st, router, recordMenu, queue, online, showToast]);
  // the keys in the person's order, a hidden kind gone with its rows (rail-kinds.ts); a lit key that was hidden is All
  const held = (["playlist", "station", "record"] as const).filter((k) => items.some((i) => i.kind === k));
  const kinds = shownKinds(prefs.library, held);
  const away = hiddenKinds(prefs.library, held);
  const lit = kind !== "all" && kinds.includes(kind) ? kind : "all";
  const listed = kinds.flatMap((k) => items.filter((i) => i.kind === k));
  // during a drag the playlists show whatever the switch says, since they're where it can land
  const shown = lit === "all" ? listed : items.filter((i) => i.kind === lit || (dragging && i.kind === "playlist"));
  const NOT_KEPT_HERE = "I couldn't save that, so your sidebar is back as it was.";
  const setLibrary = (next: (l: typeof prefs.library) => typeof prefs.library) => change((p) => ({ ...p, library: next(p.library) }), { notKept: NOT_KEPT_HERE });
  // the way back: each hidden kind's Show line, at the foot of a key's menu, or a row's once one kind is left
  const showLines: MenuEntry[] = away.map((k) => ({ label: `Show ${KIND_WORDS[k]}`, onSelect: () => setLibrary((l) => withKindHidden(l, k, false)) }));
  const keyMenu = (k: RailKind, e: MouseEvent) => {
    const left = stepKind(prefs.library, kinds, k, -1);
    const right = stepKind(prefs.library, kinds, k, 1);
    const word = KIND_WORDS[k];
    cm.open(e, [
      { label: "Move left", disabled: !left, onSelect: () => left && setLibrary(() => left) },
      { label: "Move right", disabled: !right, onSelect: () => right && setLibrary(() => right) },
      "separator",
      {
        label: `Hide ${word}`,
        onSelect: () => {
          setLibrary((l) => withKindHidden(l, k, true));
          showToast(`${word} are out of the sidebar`, { undo: () => setLibrary((l) => withKindHidden(l, k, false)) });
        },
      },
      ...(showLines.length ? (["separator", ...showLines] as MenuEntry[]) : []),
    ]);
  };
  const rowMenu = (i: Item): MenuEntry[] => (kinds.length > 1 || !showLines.length ? i.menu : [...i.menu, "separator", ...showLines]);

  return (
    <section className={d.library} aria-label="Your library">
      {/* no heading of its own: the switch over the list says what it holds (the founder, 2026-10-22) */}
      {!slim && kinds.length > 1 && (
        <div className={d.libHead}>
          {/* the kit's switch: one lit at a time, and pressing the lit one again shows everything */}
          <SegmentedMove<LibraryKind>
            label="Show only"
            size="small"
            clearable
            fill
            narrow={{ playlist: <Glyph name="playlist" size={ICON.small} />, station: <Glyph name="radio" size={ICON.small} />, record: <Glyph name="album" size={ICON.small} /> }}
            value={lit === "all" ? null : lit}
            onChange={(k) => pick(k ?? "all")}
            options={kinds.map((k) => [k, KIND_WORDS[k]])}
            onMenu={keyMenu}
            onMove={(k, before) => setLibrary((l) => moveKind(l, kinds, k, before))}
          />
        </div>
      )}
      <ul className={d.libList}>
        {dragging && <NewPlaylistDrop slim={slim} />}
        {shown.map((i) => (
          <LibraryRow key={i.key} i={i} slim={slim} kindWord={lit === "all" ? KIND_WORD[i.kind] : null} onMenu={(e) => cm.open(e, rowMenu(i))} />
        ))}
      </ul>
      {cm.menu}
    </section>
  );
}

export function Sidebar({ slim }: { slim: boolean }) {
  const radio = useRadio();

  const tuned = radio.station && radio.status !== "idle" ? radio.station : null;
  // music going in: Devices says how far, quietly, wherever you are (the note at the window's foot can be tucked)
  const ingest = useLibraryIngest();
  const imported = importStatus(ingest);
  const importing = imported?.busy ? imported : null;
  // a computer that isn't the main one: a word only while its music is still coming or has paused (ThisComputer)
  const satSide = useSatelliteSide();

  return (
    <nav className={d.side} aria-label="Library" data-slim={slim || undefined}>
      <div className={d.sideTop}>
        <Link href={DESK} className={d.brand} title="Home" aria-label="Home">
          <LogoMark className={d.brandMark} />
          {/* folded, the mark alone, in the same place */}
          {!slim && <span>Cassette</span>}
        </Link>
      </div>

      <Places folded={slim}>
        {/* Home, right-clicked: Edit Home, the sheet over Home (the founder, 2026-12-19, "A, the sheet") */}
        <RailPlace href={DESK} label="Home" glyph="home" exact menu={[EDIT_HOME_LINE]} />
        <RailPlace href={`${DESK}/albums`} label="Albums" glyph="album" />
        <RailPlace href={`${DESK}/artists`} label="Artists" glyph="artist" />
        <RailPlace href={`${DESK}/playlists`} label="Playlists" glyph="playlist" exact />
        <RailPlace href={`${DESK}/discover`} label="Discover" glyph="discover" />
        <RailPlace
          href={`${DESK}/radio`}
          label="Radio"
          glyph="radio"
          live={
            tuned ? (
              <>
                <Waveform live={radio.status === "playing"} />
                {tuned.name}
              </>
            ) : undefined
          }
        />
        <RailPlace href={`${DESK}/devices`} label="Devices" glyph="laptop" live={importing ? <ImportLive s={importing} /> : (satSide ?? undefined)} />
      </Places>

      <Library slim={slim} />

      {/* a disc in the drive: one row in a fixed seat at the sidebar's foot, only while it's in, so the library
          list above never moves as a disc goes in or comes out (desk/disc.tsx, design wave 1c) */}
      <DiscRow slim={slim} />
    </nav>
  );
}
