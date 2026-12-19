import { Albums } from "../Shelves";
import { albumsQuery } from "./query";

export const metadata = { title: "Albums" };

export default async function DeskAlbums({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  return <Albums q={albumsQuery((await searchParams).q)} />;
}
