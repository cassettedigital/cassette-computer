/**
 * Hidden albums: the way back from Hide (BUG-638). The albums someone hid, each with Unhide, wired to POST
 * /api/sync/library/unhide. Deleted albums never show here (getHiddenAlbumCards): Delete moved their files
 * to the computer's Trash and can't be undone.
 *
 * Drawn in the website's Account window and in the desk's window, on the kit's PanePage in both. In the app (token mode, no
 * database) the list comes from the cloud over the device token; on the website the SAME read runs here.
 */

import { redirect } from "next/navigation";
import { Button } from "@discovery/cassette-kit";
import { isTokenMode, fetchPlayer } from "@/lib/player-client";
import { getDashboardSession } from "@/lib/dashboard/session";
import { loadHiddenPlayerData } from "@/lib/hidden-player-data";
import type { HiddenAlbumCard } from "@/lib/player-answers";
import { AlbumCover } from "@/app/components/AlbumCover";
import { DesktopNotice } from "@/app/dashboard/components/DesktopNotice";
import { UnhideButton } from "@/app/dashboard/library/hidden/UnhideButton";
import { Thumb } from "@/app/studio/_kit/parts";
import { Setting, SettingList, SettingsEmpty, SettingsPage } from "../_parts/parts";
import { named } from "@discovery/cassette-kit/names";

export async function HiddenBody({ here }: { here: string }) {
  const session = await getDashboardSession();
  if (session.kind === "unauth") redirect(`/sign-in?callbackUrl=${encodeURIComponent(here)}`);

  let loaded: HiddenAlbumCard[] | null;
  if (isTokenMode()) {
    try {
      loaded = await fetchPlayer<HiddenAlbumCard[]>("/api/player/library/hidden");
    } catch {
      return <DesktopNotice pageTitle="Hidden albums" cardTitle="You're offline" body="Reconnect to see your hidden albums." />;
    }
  } else {
    loaded = await loadHiddenPlayerData(session.user.id);
  }
  const cards = loaded ?? [];

  return <HiddenView cards={cards} />;
}

/** Hidden albums as drawn, from its cards (the stand-in page, proto/account-panes, hands it made-up ones). */
export function HiddenView({ cards }: { cards: HiddenAlbumCard[] }) {
  return (
    <SettingsPage
      title="Hidden albums"
      line="Albums you hid wait here with their files untouched. Unhide one to bring it back to your library and your phones."
    >
      {cards.length === 0 ? (
        <SettingsEmpty
          head="Nothing hidden"
          line="Hide an album from its menu in your library and it waits here, files untouched, until you bring it back."
        >
          <Button look="line" href="/desk">Open your library</Button>
        </SettingsEmpty>
      ) : (
        <SettingList label="Hidden albums">
          {cards.map((c) => (
            <Setting
              key={c.groupKey}
              art={
                <Thumb initials={c.coverUrl ? undefined : c.albumName.slice(0, 1).toUpperCase()}>
                  {c.coverUrl ? <AlbumCover bare imageUrl={c.coverUrl} title={c.albumName} size={64} sizes="64px" /> : undefined}
                </Thumb>
              }
              name={c.albumName}
              value={`${named(c.artistName)} · ${c.trackCount} ${c.trackCount === 1 ? "track" : "tracks"}`}
              end={<UnhideButton groupKey={c.groupKey} />}
            />
          ))}
        </SettingList>
      )}
    </SettingsPage>
  );
}
