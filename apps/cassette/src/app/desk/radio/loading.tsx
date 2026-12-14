import { Waiting } from "@discovery/cassette-kit";
import { RadioDialView } from "@/app/components/radio/RadioDial";
import { DeskPage } from "../heads";

/**
 * Radio in the window while its page comes back from the cloud (the founder, 2026-11-16: "a smidge slow ... clicks
 * feeling instant and offering a loading state"): the page's title at once, and the dial's own parts in their waiting
 * forms where they will stand. The window, the library, the side view and the player bar stay and keep playing; only
 * the page waits.
 */
export default function DeskRadioLoading() {
  return (
    <DeskPage title="Radio">
      <Waiting label="Loading Radio">
        <RadioDialView />
      </Waiting>
    </DeskPage>
  );
}
