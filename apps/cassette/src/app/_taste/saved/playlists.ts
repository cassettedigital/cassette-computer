"use client";

/**
 * Add to playlist from Saved, on the website and in the windows alike (round Save, 12-05; the founder: "Add to a playlist
 * quickly and easily (or multiple playlists!)"): the kit menu's pick-several lines, one per playlist of yours, ticked
 * where the song already is. A tick adds it there at once, an un-tick takes it out, and the song stays in Saved either
 * way (nothing settles). New playlist makes one named after the song, with the song on it. Through the cloud's own
 * playlist routes (/api/sync/playlists, its ops), as every client's playlist edits go.
 */

import type { MenuEntry } from "@discovery/cassette-kit";
import { missed } from "@/lib/fetch-missed";

type Item = { id: string; cassette_local_id: string; removed_at?: string | null };
type Playlist = { id: string; name: string; items?: Item[] };

const LOCAL_ID = /^[0-9a-f]{32}$/;
const uuid = () => crypto.randomUUID();

async function ops(playlistId: string, list: Array<Record<string, unknown>>): Promise<void> {
  const res = await fetch(`/api/sync/playlists/${playlistId}/ops`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ops: list }) });
  if (!res.ok) throw missed(res, new Error(`playlist ops ${res.status}`));
}

/** Put the song on a playlist; answers the new item's id, so an un-tick in the same menu can take it off again. */
async function add(playlistId: string, localId: string, mbid: string | null): Promise<string> {
  const item_id = uuid();
  await ops(playlistId, [{ op: "add", item_id, cassette_local_id: localId, mbid, position: Date.now(), added_at: new Date().toISOString(), added_by_device: "web" }]);
  return item_id;
}

async function create(name: string): Promise<string> {
  const id = uuid();
  const res = await fetch("/api/sync/playlists", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name }) });
  if (!res.ok) throw missed(res, new Error(`new playlist ${res.status}`));
  return id;
}

/** The menu's lines for one song of yours: New playlist, then a tick line per playlist. Null when the song has no
 *  library id to put on a playlist, or the playlists can't be read. `changed` runs after each change lands. */
export async function playlistTicks(song: { localId?: string; mbid?: string | null; title: string }, changed?: () => void): Promise<MenuEntry[] | null> {
  const localId = song.localId?.toLowerCase();
  if (!localId || !LOCAL_ID.test(localId)) return null;
  const res = await fetch("/api/sync/playlists?include=items", { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return missed(res, null);
  const data = (await res.json()) as { playlists?: Playlist[] };
  const lists = data.playlists ?? [];
  // what's on each one now: its items of this song, so an un-tick takes every copy out
  const on = new Map(lists.map((p) => [p.id, (p.items ?? []).filter((i) => !i.removed_at && i.cassette_local_id.toLowerCase() === localId).map((i) => i.id)]));
  const lines: MenuEntry[] = [
    {
      label: "New playlist",
      onSelect: () =>
        void create(song.title)
          .then((id) => add(id, localId, song.mbid ?? null))
          .then(() => changed?.())
          .catch(() => {}),
    },
  ];
  if (lists.length) lines.push("separator");
  for (const p of lists) {
    lines.push({
      label: p.name,
      ticked: (on.get(p.id) ?? []).length > 0,
      onTick: async (yes: boolean) => {
        if (yes) on.set(p.id, [...(on.get(p.id) ?? []), await add(p.id, localId, song.mbid ?? null)]);
        else {
          const items = on.get(p.id) ?? [];
          if (items.length) await ops(p.id, items.map((item_id) => ({ op: "remove", item_id })));
          on.set(p.id, []);
        }
        changed?.();
      },
    });
  }
  return lines;
}
