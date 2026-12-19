import { Waiting } from "@discovery/cassette-kit";
import { DevicesWaiting } from "../Shelves";

/** Devices in the window on a Mac that hasn't opened it yet, while the cloud answers (one that has draws from the copy it
 *  keeps, kept-first.ts): the page's head, Add music, the map with this computer in the middle and the computer's own
 *  detail, each drawn by its own part, with what only the cloud knows waiting in its own slot. */
export default function DeskDevicesLoading() {
  return (
    <Waiting label="Loading your devices">
      <DevicesWaiting />
    </Waiting>
  );
}
