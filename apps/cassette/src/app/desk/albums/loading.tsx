import { Waiting } from "@discovery/cassette-kit";
import { AlbumsWaiting } from "../Shelves";

/** Albums in the window while the page draws its records (the founder, 0.5.62-dev.3: clicking Albums "feels unresponsive
 *  for a beat"): the page's own head and tools at once, then its tiles (or its list's rows) in their waiting forms where
 *  they will stand. Having it also lets the rail fetch the page ahead, so the first click after the app opens is warm. */
export default function DeskAlbumsLoading() {
  return (
    <Waiting label="Loading your albums">
      <AlbumsWaiting />
    </Waiting>
  );
}
