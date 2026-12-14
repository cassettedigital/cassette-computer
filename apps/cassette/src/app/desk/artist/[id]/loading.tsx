import { Waiting } from "@discovery/cassette-kit";
import { ArtistViewWaiting } from "../../heads";

/** An artist's page in the window while its trips to the cloud come back (D-P1): the page's own head and Albums grid in
 *  their waiting forms. */
export default function DeskArtistLoading() {
  return (
    <Waiting label="Loading the artist">
      <ArtistViewWaiting />
    </Waiting>
  );
}
