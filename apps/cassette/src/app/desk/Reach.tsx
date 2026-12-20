"use client";

/**
 * All shelves (One Home, founder 2026-10-28): every shelf made today (lib/home/shelves: Loud ones,
 * Quiet ones, Bops, Nostalgia, a corner of your library), none of them on Home since 2026-12-18 ("Special
 * shelves should be very rare"); a shelf opens as a page of its records. Names only: no line under a
 * row's name says why (founder).
 */

import Link from "next/link";
import type { MouseEvent } from "react";
import { EmptyInvite, Grid, ShelfSection, Tile, useMenu, WordArt } from "@discovery/cassette-kit";
import type { HomeShelf } from "@/lib/home/types";
import { albumCovers } from "./Art";
import { SetArt } from "./SetArt";
import { deskShelf, deskShelves, useHome, useOnMac, type OnMac } from "./home";
import { useOwned } from "./owned";
import { AlbumTile, PageHead, records, songs, usePlayAlbums, useRecordMenu } from "./Shelves";
import { DESK, type DeskAlbum } from "./types";
import d from "./desk.module.css";

const NOSTALGIA_ACCENT = "#D4A020";

/** Nostalgia's mix: a tile that plays the songs from its years. */
function MixOfYears({ shelf, onMac }: { shelf: HomeShelf; onMac: OnMac }) {
  const owned = useOwned();
  const mix = shelf.mix ? onMac.mix(shelf.mix) : null;
  if (!mix) return null;
  return (
    <Tile
      art={<WordArt name={shelf.answer} accent={NOSTALGIA_ACCENT} />}
      title={shelf.shout}
      line={songs(mix.songs.length)}
      play={{ state: "play", label: `Play ${shelf.shout} ${shelf.answer}`, onClick: () => owned.playList(mix.songs, 0, { from: { kind: "mix", id: mix.id } }) }}
    />
  );
}

/** A shelf of All shelves drawn as a row (no longer on Home: the founder, 2026-12-18, "Special shelves should be very
 *  rare"), at the normal shelf size: no shelf draws a big card. */
export function ReachRow({ shelf }: { shelf: HomeShelf }) {
  const onMac = useOnMac();
  const menu = useRecordMenu();
  const cm = useMenu();
  if (!onMac) return null;
  const albums = onMac.shelf(shelf);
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
