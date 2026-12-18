/**
 * What a failed fetch hands back, with its answer let go (BUG-1221, card #1277).
 *
 * A fetch whose answer isn't ok and whose body is never read or cancelled keeps its connection until the answer is
 * collected as garbage: in a browser, one connection to the site per miss (a page of Buy menus asking for records a
 * store doesn't have held every connection, and a picture run waited four minutes a page for the network to go
 * quiet); on the server, one socket per miss. Write a miss as
 *
 *   .then((r) => (r.ok ? r.json() : missed(r, null)))
 *   if (!res.ok) return missed(res, null);
 *
 * and the speed check's unread-misses rule fails on one written without it.
 */

/** What letGo needs of an answer: a Response, or a stand-in a test hands in for fetch. */
type Answer = { ok?: boolean; body?: ReadableStream<Uint8Array> | null; bodyUsed?: boolean } | null | undefined;

/** Cancel an answer's body unless something already reads it. Never throws. */
export function letGo(answer: Answer): void {
  const body = answer?.body;
  if (!body || answer.bodyUsed || body.locked) return;
  body.cancel().catch(() => {});
}

/** `value`, with `answer`'s body let go. */
export function missed<V>(answer: Answer, value: V): V {
  letGo(answer);
  return value;
}
