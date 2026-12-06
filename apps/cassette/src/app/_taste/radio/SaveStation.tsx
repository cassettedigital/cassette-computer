"use client";

/**
 * Save for a station, drawn as the kit's one Save key (SaveKey, round Save): the outlined pill with a bookmark,
 * filled in while saved (the founder, 2026-11-19: never swapped for a check). A station's Save keeps it on the Radio
 * dial, its home; stations aren't in Saved. In a row short of room it gives up its word and keeps the
 * bookmark, as the artist page's Follow keeps its plus (ActionRow's "word" step). Storage is the site's general follow
 * edge (the same table that holds followed artists and labels), under the word people use for music
 * they keep: Save. Saved stations are what the hub mirrors down to the phones.
 *
 * Reads its state from the radio provider's saved set (one request per page, not one per card) and
 * saves through the provider's `toggleSaved`, the one save the Mac app's station view uses too; sends a
 * signed-out viewer to sign in and back.
 */

import { useRadio } from "@/app/components/radio/RadioProvider";
import { SaveKey } from "@discovery/cassette-kit";

export function SaveStationKey({ station }: { station: { slug: string; name: string } }) {
  const { saved, toggleSaved } = useRadio();
  const isSaved = saved.has(station.slug);

  async function toggle() {
    if ((await toggleSaved(station.slug)) === "signed-out") {
      const dest = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/sign-in?callbackUrl=${dest}`;
    }
  }

  // the kit's one Save key: the bookmark, filled once saved; in a row short of room the word goes and the bookmark stays
  return <SaveKey saved={isSaved} onPress={() => void toggle()} name={station.name} />;
}
