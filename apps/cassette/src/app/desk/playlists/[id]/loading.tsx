import { Waiting } from "@discovery/cassette-kit";
import { PlaylistWaiting } from "./PlaylistHead";

/** A playlist's page in the window while its songs come back from the cloud: the page's own head and song table in
 *  their waiting forms, as a record's page waits (album/[id]/loading.tsx). */
export default function DeskPlaylistLoading() {
  return (
    <Waiting label="Loading the playlist">
      <PlaylistWaiting />
    </Waiting>
  );
}
