/**
 * The picture picker's Save requests (making a letter's or a face's picture, then wearing it), each with a time limit
 * as the upload's steps have (round Panes' build, review 2): with none, a request that never answered left Save
 * saying "Saving" for good, with no way out, since every way out waits on it. Past the limit the request is given up;
 * Save says the picker's own "didn't save" and Cancel works again.
 */

/** As long as an upload's request for its link gets. */
export const SAVE_LIMIT = 30_000;

export function saveRequest(url: string, init: RequestInit, go: typeof fetch = fetch, limit = SAVE_LIMIT): Promise<Response> {
  return go(url, { ...init, credentials: "include", signal: AbortSignal.timeout(limit) });
}
