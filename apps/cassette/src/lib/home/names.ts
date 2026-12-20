/**
 * Home's rows' names (the founder's line-up, 2026-12-18, card #1822), as `shout` + `answer` (types.ts). Names only, with
 * no imports, so a browser can name any row (Edit Home names a hidden row, which the cloud no longer makes) without
 * bundling the composer (compose.ts, which re-exports these) or the taste code behind it.
 *
 * The made-for-you mix that was "Lately" is now "Right now" (lib/taste/made-for-you LATELY_MIX_TITLE); the two
 * deeper-cuts rows are "Deeper in your groove" and "Out of your groove" (the founder's picks).
 */

export const ROW_NAMES = {
  lately: { shout: "Lately", answer: "" },
  onRepeat: { shout: "On repeat", answer: "" },
  justAdded: { shout: "Just added", answer: "" },
  playlists: { shout: "Playlists", answer: "" },
  madeForYou: { shout: "Playlists", answer: "made for you" },
  deeperNear: { shout: "Deeper in", answer: "your groove" },
  deeperFar: { shout: "Out of", answer: "your groove" },
  aWhile: { shout: "Haven’t played", answer: "in a while" },
  fullListen: { shout: "Give it", answer: "a full listen" },
  neverPlayed: { shout: "Never played", answer: "" },
  fresh: { shout: "New from", answer: "artists you follow" },
  artists: { shout: "Artists", answer: "" },
  allShelves: { shout: "All shelves", answer: "today" },
  radio: { shout: "Radio", answer: "" },
} as const;

/** The same names by the row's id in the answer (a pin's name is its playlist's or album's, so it has none here). */
export const ROW_NAME_BY_ID: Readonly<Record<string, { shout: string; answer: string }>> = {
  resume: ROW_NAMES.lately,
  "on-repeat": ROW_NAMES.onRepeat,
  "recently-added": ROW_NAMES.justAdded,
  playlists: ROW_NAMES.playlists,
  "made-for-you": ROW_NAMES.madeForYou,
  "deeper-near": ROW_NAMES.deeperNear,
  "deeper-far": ROW_NAMES.deeperFar,
  "a-while": ROW_NAMES.aWhile,
  "from-your-mixes": ROW_NAMES.fullListen,
  "never-played": ROW_NAMES.neverPlayed,
  new: ROW_NAMES.fresh,
  artists: ROW_NAMES.artists,
  "all-shelves": ROW_NAMES.allShelves,
  radio: ROW_NAMES.radio,
};
