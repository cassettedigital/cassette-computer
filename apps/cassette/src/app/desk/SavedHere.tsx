"use client";

/**
 * Saved in the app's window (round Save): the website's own Saved page (_taste/saved/SavedPage), asked of the cloud as
 * the radio's saves are (/api/saves?v=2), so it is never part of the copy kept for no internet. Its links stay inside
 * the window (in-app-links.ts): a record or artist opens here, Buy goes to the browser.
 *
 * The window is a player, so (the founder, 12-05) Yours › Songs is the saved-songs playlist: Play and Shuffle over it
 * play exactly those songs, newest first, never a saved record; a song of yours plays from where it's pressed, and a
 * record of yours plays as a record. Add to playlist is the kit menu picking several, as on the website. It is also
 * pinned first in Playlists as Saved songs (Shelves.tsx). Shown at /desk/saved and as Discover's second view; asked
 * again whenever the internet comes back.
 */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ActionRow, Button, Glyph, PlayKey } from "@discovery/cassette-kit";
import { SavedPage } from "@/app/_taste/saved/SavedPage";
import type { SaveItem, SavedList, SavedView } from "@/lib/saved/shape";
import { useOwned } from "./owned";
import { useSongs } from "./songs";
import { inAppTarget } from "./in-app-links";
import { openOutside } from "@/lib/open-outside";
import { PUBLIC_SITE_URL } from "@/lib/urls";
import { useOnline } from "./network";
import { PageHead } from "./Shelves";
import type { OwnedTrack } from "./types";
import d from "./desk.module.css";

/** `page`: its own page (/desk/saved), with the window's page head; without, Discover's second view under its title.
 *  `view`: the view to open on (Saved songs in Playlists opens Yours › Songs). */
export function SavedHere({ page = false, view = null }: { page?: boolean; view?: SavedView | null }) {
  const router = useRouter();
  const online = useOnline();
  const [list, setList] = useState<SavedList | null>(null);
  useEffect(() => {
    if (!online) return;
    let alive = true;
    fetch("/api/saves?v=2", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<SavedList>) : null))
      .then((d) => {
        if (alive && d && Array.isArray(d.saves)) setList(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [online]);
  const owned = useOwned();
  const songs = useSongs(true);
  // your own song, as this computer's library knows it (by its library id)
  const yours = (x: SaveItem) => (x.localId ? (songs?.find((s) => s.cassetteLocalId === x.localId) ?? null) : null);
  // the saved-songs playlist: your saved songs this computer has, newest first
  const saved = useMemo(
    () => (list?.saves ?? []).filter((x) => x.kind === "song" && x.owned).flatMap((x) => songs?.find((s) => s.cassetteLocalId === x.localId) ?? []),
    [list, songs],
  );
  const playOwn = (x: SaveItem) => {
    if (x.kind === "record") {
      // a record of yours plays as a record, from this computer's own copy
      const key = x.slug ? songs?.find((s) => s.albumSlug === x.slug)?.albumKey : null;
      if (!key) return false;
      void owned.playRecords([key], { from: { kind: "record", id: key } });
      return true;
    }
    const t = yours(x);
    if (!t) return false;
    owned.playList(saved, Math.max(0, saved.indexOf(t)), { from: "saved songs" });
    return true;
  };
  const head = () => <SongsHead songs={saved} />;
  const go = (href: string) => {
    const t = inAppTarget(href, true);
    if (t?.to === "desk") router.push(t.path);
    // outside the window as the desk opens it everywhere: the browser, on the public site (hostile review 6)
    else if (t?.to === "outside") openOutside(/^https?:/.test(t.path) ? t.path : `${PUBLIC_SITE_URL}${t.path}`);
    else router.push(href);
  };
  // until the cloud answers, nothing drawn rather than an empty page that then fills
  const body = list ? <SavedPage list={list} first={view} go={go} playOwn={playOwn} songsHead={head} changed={() => router.refresh()} segmented surface="desk" /> : null;
  return page ? (
    <div className={d.page}>
      <PageHead title="Saved" />
      {body}
    </div>
  ) : (
    body
  );
}

/** Play and Shuffle over the saved-songs playlist, as over any playlist in the window (Made for you's head). */
function SongsHead({ songs }: { songs: OwnedTrack[] }) {
  const owned = useOwned();
  const mine = !!owned.track?.subsonicTrackId && songs.some((x) => x.subsonicTrackId === owned.track!.subsonicTrackId);
  return (
    <div className={d.heroKeys}>
      <ActionRow form="head" halves>
        <PlayKey job="action" state={mine && owned.status === "playing" ? "playing" : "idle"} disabled={!songs.length} onPress={() => (mine ? owned.toggle() : owned.playList(songs, 0, { from: "saved songs" }))} />
        <Button give="keep" look="line" icon={<Glyph name="shuffle" size={17} />} disabled={songs.length < 2} onClick={() => owned.shuffleList(songs, "saved songs")}>
          Shuffle
        </Button>
      </ActionRow>
    </div>
  );
}
