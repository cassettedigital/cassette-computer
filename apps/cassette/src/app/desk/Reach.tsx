"use client";

/**
 * The reaching row and All shelves (One Home, founder 2026-10-28). Home carries one shelf at a time
 * (lib/home/shelves: Loud ones, Quiet ones, Bops, Deep dive, Nostalgia, a corner of your library,
 * More like this month, Albums you haven't played); All shelves holds every shelf made today, and a
 * shelf opens as a page of its records. Deep dive is one record, drawn as one big card. Names only:
 * no line under a row's name says why (founder).
 */

import Link from "next/link";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { CardFrame, EmptyInvite, Grid, ShelfSection, Tile, useMenu, WordArt, type PlayState, PlayKey, SectionHead } from "@discovery/cassette-kit";
import type { HomeShelf } from "@/lib/home/types";
import { useCoverTiny } from "@/app/_taste/colour";
import { Art, albumCovers } from "./Art";
import { SetArt } from "./SetArt";
import { useAside } from "./DeskShell";
import { deskShelf, deskShelves, useHome, useOnMac, type OnMac } from "./home";
import { useOwned, useOwnedTime } from "./owned";
import { tintCover, useRecordDisc, useTint } from "./Player";
import { AlbumTile, PageHead, records, songs, usePlayAlbums, useRecordMenu } from "./Shelves";
import { DESK, deskAlbum, type DeskAlbum } from "./types";
import d from "./desk.module.css";

const NOSTALGIA_ACCENT = "#D4A020";

/** Nostalgia's mix: a tile that plays the songs from its years. */
function MixOfYears({ shelf, onMac }: { shelf: HomeShelf; onMac: OnMac }) {
  const owned = useOwned();
  const mix = shelf.mix ? onMac.mix(shelf.mix) : null;
  if (!mix) return null;
  return (
    <Tile
      disc="corner"
      art={<WordArt name={shelf.answer} accent={NOSTALGIA_ACCENT} />}
      title={shelf.shout}
      line={songs(mix.songs.length)}
      play={{ state: "play", label: `Play ${shelf.shout} ${shelf.answer}`, onClick: () => owned.playList(mix.songs, 0, { from: { kind: "mix", id: mix.id } }) }}
    />
  );
}

/**
 * Home's one big card, the now-playing card (the kit's CardFrame; the now-playing round, 2026-11-29): Resume, the record or
 * playlist to pick up, and Deep dive's record. A click on the picture selects it (the side view shows it), its name opens
 * its page, its one key plays. `tint` is the picture the record's colour, its wash's room and its light are read from,
 * the same one the side view reads, so the card's wash and its artist line are the colour that record wears when it is
 * opened (the founder, 2026-11-12: one accent). While the card's record is the one on (`seconds`, its song's length), a
 * quiet line says how far in. A playlist's `line` (how many songs) stands where a record's artist does.
 */
export function FeatureCard({
  size,
  art,
  href,
  onLook,
  title,
  by,
  line,
  seconds,
  play,
  tint,
  onContextMenu,
}: {
  size: "big" | "wide";
  art: ReactNode;
  tint?: string | null;
  href: string;
  onLook: () => void;
  title: string;
  by?: string;
  line?: string;
  /** the playing song's length, when the card's record is the one on */
  seconds?: number | null;
  play: { state: PlayState; word?: string; onClick: () => void };
  onContextMenu?: (e: MouseEvent) => void;
}) {
  const colour = useTint(tint) as Record<string, string>;
  const light = useCoverTiny(tint);
  const elapsed = useOwnedTime();
  const progress = seconds ? elapsed / seconds : null;
  const going = play.state !== "play";
  return (
    <CardFrame
      size={size}
      art={art}
      light={light}
      room={colour["--wash-room"]}
      ink={colour["--pk-tint-text"]}
      href={href}
      onLook={(e: MouseEvent) => {
        e.preventDefault();
        onLook();
      }}
      title={title}
      by={by ?? line}
      progress={progress}
      play={{ state: going ? "playing" : "idle", label: going ? `Pause ${title}` : `${play.word ?? "Play"} ${title}`, onPress: play.onClick }}
      onContextMenu={onContextMenu}
    />
  );
}

/** Deep dive's one record, given the row. */
function DeepDive({ a, shelf }: { a: DeskAlbum; shelf: HomeShelf }) {
  const disc = useRecordDisc();
  const aside = useAside();
  const play = disc(a);
  return (
    <section className={d.deepDive}>
      <SectionHead shout={shelf.shout} answer={shelf.answer || undefined} />
      <FeatureCard
        size="big"
        art={<Art src={albumCovers(a, 600)} sizes="320px" />}
        tint={tintCover(a)}
        href={deskAlbum(a)}
        onLook={() => aside.select({ kind: "record", key: a.key })}
        title={a.title}
        by={a.artist}
        play={{ state: play.state, onClick: play.onClick }}
      />
    </section>
  );
}

/** Home's reaching row: the one shelf the moment picked. */
export function ReachRow({ shelf }: { shelf: HomeShelf }) {
  const onMac = useOnMac();
  const menu = useRecordMenu();
  const cm = useMenu();
  if (!onMac) return null;
  const albums = onMac.shelf(shelf);
  if (shelf.kind === "deep-dive") return albums[0] ? <DeepDive a={albums[0]} shelf={shelf} /> : null;
  const mix = shelf.mix ? onMac.mix(shelf.mix) : null;
  if (albums.length < 2 && !mix) return null;
  const onMenu = (e: MouseEvent, a: DeskAlbum) => cm.open(e, menu(a));
  return (
    <>
      <ShelfSection shout={shelf.shout} answer={shelf.answer || undefined} href={deskShelves}>
        <MixOfYears shelf={shelf} onMac={onMac} />
        {albums.map((a) => (
          <AlbumTile key={a.key} a={a} onMenu={onMenu} />
        ))}
      </ShelfSection>
      {cm.menu}
    </>
  );
}

/**
 * The way from Home to every shelf made today: a row like any other (its name opens All shelves), of
 * the shelves Home didn't show, each one a tile into its own page. It was a lone outlined box, unlike
 * anything else on Home (founder, 2026-10-28).
 */
export function AllShelvesRow() {
  const home = useHome();
  const playAlbums = usePlayAlbums();
  const onMac = useOnMac();
  if (!home || !onMac) return null;
  const shelves = home.shelves
    .filter((s) => !s.onHome)
    .map((s) => ({ s, albums: onMac.shelf(s) }))
    .filter(({ albums }) => albums.length > 0);
  if (!shelves.length) return null;
  return (
    <ShelfSection shout="All shelves" answer="today" href={deskShelves}>
      {shelves.map(({ s, albums }) => (
        <Tile
          key={s.id}
          art={<SetArt records={albums.slice(0, 4).map((a) => albumCovers(a, 120))} one={albumCovers(albums[0], 200)} sizes="200px" />}
          title={[s.shout, s.answer].filter(Boolean).join(" ")}
          line={records(albums.length)}
          href={deskShelf(s.id)}
          disc="corner"
          play={{ state: "play", label: `Play ${[s.shout, s.answer].filter(Boolean).join(" ")}`, onClick: () => playAlbums(albums) }}
        />
      ))}
    </ShelfSection>
  );
}

/*
 * The window's invites (Empty's Invite, the kit's EmptyInvite; design wave 5 stop 3b, the founder's logic 11-26): a
 * place that's gone, or a day with none, is invited back by its next step. Exported for the stop's pictures.
 */

/** A shelf that's gone (#52): the way back to today's shelves. */
export function GoneShelf() {
  return (
    <div className={d.page}>
      <EmptyInvite head="Made fresh each day" next={{ line: "That shelf isn’t in today’s.", action: { label: "All shelves", href: deskShelves } }} />
    </div>
  );
}

/** No shelves today (#51): the way to Home. */
export function NoShelves() {
  return <EmptyInvite head="Made fresh each day" next={{ line: "No shelves today.", action: { label: "Home", href: DESK } }} />;
}

/** All shelves: every shelf made today, the one on Home first. */
export function AllShelves() {
  const home = useHome();
  const playAlbums = usePlayAlbums();
  const onMac = useOnMac();
  const shelves = home && onMac ? [...home.shelves].sort((a, b) => Number(b.onHome) - Number(a.onHome)) : null;
  return (
    <div className={d.page}>
      <PageHead title="All shelves" />
      {!shelves ? null : shelves.length === 0 ? (
        <NoShelves />
      ) : (
        <Grid min={168}>
          {shelves.map((s) => {
            const albums = onMac!.shelf(s);
            if (!albums.length) return null;
            return (
              <Tile
                key={s.id}
                art={<SetArt records={albums.slice(0, 4).map((a) => albumCovers(a, 120))} one={albumCovers(albums[0], 200)} sizes="200px" />}
                title={[s.shout, s.answer].filter(Boolean).join(" ")}
                line={s.onHome ? "On Home" : records(albums.length)}
                href={deskShelf(s.id)}
                disc="corner"
                play={{ state: "play", label: `Play ${[s.shout, s.answer].filter(Boolean).join(" ")}`, onClick: () => playAlbums(albums) }}
              />
            );
          })}
        </Grid>
      )}
    </div>
  );
}

/** One shelf, opened: its records (Nostalgia's mix first). */
export function ShelfPage({ id }: { id: string }) {
  const home = useHome();
  const onMac = useOnMac();
  const menu = useRecordMenu();
  const cm = useMenu();
  if (!home || !onMac) return <div className={d.page} />;
  const shelf = home.shelves.find((s) => s.id === id);
  if (!shelf) return <GoneShelf />;
  const albums = onMac.shelf(shelf);
  const onMenu = (e: MouseEvent, a: DeskAlbum) => cm.open(e, menu(a));
  return (
    <div className={d.page}>
      <PageHead title={[shelf.shout, shelf.answer].filter(Boolean).join(" ")} />
      <Grid min={168}>
        <MixOfYears shelf={shelf} onMac={onMac} />
        {albums.map((a) => (
          <AlbumTile key={a.key} a={a} onMenu={onMenu} />
        ))}
      </Grid>
      {cm.menu}
    </div>
  );
}
