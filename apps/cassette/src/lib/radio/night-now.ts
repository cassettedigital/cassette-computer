/**
 * Where a radio night is at an instant, for its card in On now (components/radio/RadioDial, RadioNightCard): whether
 * its shows are on, and which station's card it stands in for. Pure, so the dial and its test read the same answer.
 */

type NightHours = { start: string; end: string; slots: ReadonlyArray<{ start: string; end: string; kind: string; slug?: string | null }> };

/** Whether a night's shows are on at `now`, from its first show to its end: the hours its card stands in On now. */
export function nightOnAir(night: Pick<NightHours, "start" | "end">, now: number): boolean {
  return now >= Date.parse(night.start) && now < Date.parse(night.end);
}

/**
 * The dial's slug of the station the night is playing at `now`, whose own card gives way to the night's (founder,
 * 2026-12-18: "why are there two stations playing the same thing"). Null in the intermission, between shows, or for an
 * hour whose station the dial doesn't carry.
 */
export function nightPlaying(night: NightHours, now: number): string | null {
  const on = night.slots.find((s) => now >= Date.parse(s.start) && now < Date.parse(s.end));
  return on?.kind === "show" ? (on.slug ?? null) : null;
}
