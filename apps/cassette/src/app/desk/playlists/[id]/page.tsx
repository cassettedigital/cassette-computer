import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaylistPage } from "../../Shelves";
import { deskUser } from "../../session";
import { deskPlaylist, deskPlaylistFirst } from "../../source";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = await deskPlaylist((await deskUser()).id, id);
  return { title: p ? p.name : "Not found" };
}

/** The playlist from this Mac's copy at once, the cloud's answer taking its place when it comes (source.ts keptFirst);
    with no copy yet, the cloud's answer behind the loading screen. */
export default async function DeskPlaylist({ params }: Props) {
  const { id } = await params;
  const { kept, fresh } = await deskPlaylistFirst((await deskUser()).id, id);
  if (kept) return <PlaylistPage key={id} p={kept} fresh={fresh} />;
  const p = await fresh;
  if (!p) notFound();
  return <PlaylistPage key={p.id} p={p} />;
}
