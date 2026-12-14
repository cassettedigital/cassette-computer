import { FeedSkeleton } from "@/app/discover/_feed/DiscoverBody";
import { DeskPage } from "../heads";

/**
 * Discover in the window while its page comes back from the cloud: the title at once, and the feed's own parts in
 * their waiting forms where they will stand (the website's Discover loading). The window keeps playing; only the page
 * waits.
 */
export default function DeskDiscoverLoading() {
  return (
    <DeskPage title="Discover">
      <FeedSkeleton />
    </DeskPage>
  );
}
