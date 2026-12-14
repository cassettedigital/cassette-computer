import { Waiting } from "@discovery/cassette-kit";
import { OwnedRecordWaiting } from "./RecordHead";

/** A record's page in the window while its two or three trips to the cloud come back (D-P1): the page's own head and
 *  song table in their waiting forms. */
export default function DeskAlbumLoading() {
  return (
    <Waiting label="Loading the album">
      <OwnedRecordWaiting />
    </Waiting>
  );
}
