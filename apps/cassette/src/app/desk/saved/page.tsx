import { SavedHere } from "../SavedHere";
import { viewFrom } from "@/lib/saved/shape";

/** Saved in the app's window (round Save): everything saved, in two switches of facts (the founder, 12-05). A view can be
 *  asked for (?view=yours.song); Saved songs, pinned first in Playlists, has its own page (/desk/saved-songs). */
export const metadata = { title: "Saved" };

export default async function DeskSaved({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  return <SavedHere page view={viewFrom(view)} />;
}
