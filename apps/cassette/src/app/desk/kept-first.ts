"use client";

/**
 * A page drawn from this Mac's copy first, then the cloud's answer (source.ts keptFirst; the founder, 2026-12-18: "Couldn't
 * it load locally but load updates from the web?"). The body is handed what the page had at once, `given`: the copy kept
 * on this Mac with the cloud's answer still on its way (`fresh`), or, with no copy to stand in, the cloud's answer itself
 * (no `fresh`). It shows `given` and takes the answer when it lands, in place, so nothing the body holds is lost (a menu
 * open, a scroll, an edit in flight).
 *
 * Once the cloud has answered, a copy never takes the answer's place. A refresh after an edit (a rename, a song removed)
 * hands the body the copy again, as it was kept before the edit, with the cloud's new answer behind it: the body keeps
 * what it had (the edit, already drawn) until that answer comes, and never shows the playlist as it was.
 *
 * Gone: the cloud said the page isn't there any more (deleted on another device while its copy was showing), and the body
 * goes to the window's not-found page, as the page would have sent it there with no copy.
 */

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";

export type KeptFirstView<T> = { value: T; gone: boolean };

/** What decides the view, kept apart from React so it's tested on its own (kept-first.test.ts). */
export type Heard<T> = { value: T } | { gone: true } | null;

/** The view: the newest answer the cloud gave, else what the page was given. */
export function viewOf<T>(given: T, heard: Heard<T>): KeptFirstView<T> {
  if (heard && "gone" in heard) return { value: given, gone: true };
  return { value: heard ? heard.value : given, gone: false };
}

/** What was heard after the page hands the body something new: a body given the cloud's own answer (no `fresh`) has
    heard it; a body given a copy keeps what it heard. */
export function heardOnGiven<T>(heard: Heard<T>, given: T, fresh: unknown): Heard<T> {
  return fresh ? heard : { value: given };
}

/** What was heard once an answer lands: the page, or that it's gone. */
export const heardOnAnswer = <T,>(answer: T | null): Heard<T> => (answer === null ? { gone: true } : { value: answer });

export function useKeptFirst<T>(given: T, fresh?: Promise<T | null>): T {
  const [heard, setHeard] = useState<Heard<T>>(() => heardOnGiven<T>(null, given, fresh));
  // the page handed the body something new (a navigation, a refresh): as React's own "adjust state on new props"
  const [was, setWas] = useState<{ given: T; fresh?: Promise<T | null> }>({ given, fresh });
  if (was.given !== given || was.fresh !== fresh) {
    setWas({ given, fresh });
    setHeard((h) => heardOnGiven(h, given, fresh));
  }
  useEffect(() => {
    if (!fresh) return;
    let on = true;
    fresh.then(
      (answer) => on && setHeard(heardOnAnswer(answer)),
      // no answer (the cloud didn't reply, the Mac is offline with no newer copy): what's showing stays
      () => {},
    );
    return () => {
      on = false;
    };
  }, [fresh]);
  const view = viewOf(given, heard);
  if (view.gone) notFound();
  return view.value;
}
