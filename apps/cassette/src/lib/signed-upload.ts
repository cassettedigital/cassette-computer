/**
 * Putting a file on a signed upload link (the uploads store's or the feedback store's), from a browser or from the
 * computer app's window.
 *
 * Those stores let in a browser on www.cassette.digital only, so in the app the window's own PUT was refused
 * before it started and the picture never landed (BUG-1075). There it goes through the app's own server
 * (app/api/desktop/upload-put), which sends the same signed PUT on with no window to refuse. A browser goes
 * straight to the store, as before. An app server that doesn't have the relay yet (an older copy of these
 * pages, a local dev server) answers 404, and the window then tries the store itself.
 */

import { inDesktopApp } from "@/lib/open-outside";

/**
 * True when the file landed. Never throws: a failed upload is the caller's to say.
 *
 * `onSent`, when given, hears how many of the file's bytes have gone so far, for a picture that shows how far along it
 * is; and a PUT that sends nothing for a minute is given up, so it ends in words rather than going forever (the founder,
 * 2026-12-04, of a GIF that "just perpetually says 'uploading'").
 */
export async function putSignedUpload(link: string, body: Blob, contentType: string, onSent?: (bytes: number) => void): Promise<boolean> {
  const put = (to: string): Promise<number> =>
    onSent ? putWatched(to, body, contentType, onSent) : fetch(to, { method: "PUT", body, headers: { "Content-Type": contentType } }).then((r) => r.status);
  try {
    if (inDesktopApp()) {
      const relayed = await put(`/api/desktop/upload-put?to=${encodeURIComponent(link)}`);
      if (relayed !== 404) return relayed >= 200 && relayed < 300;
      onSent?.(0);
    }
    const status = await put(link);
    return status >= 200 && status < 300;
  } catch {
    return false;
  }
}

/** How long a PUT may send nothing before it is given up. */
const STALLED_MS = 60_000;

/** A PUT that says how far it has got (fetch can't, a request's own upload events can); 0 when it didn't go. */
function putWatched(to: string, body: Blob, contentType: string, onSent: (bytes: number) => void): Promise<number> {
  return new Promise((done) => {
    const put = new XMLHttpRequest();
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const waiting = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => put.abort(), STALLED_MS);
    };
    const end = (status: number) => {
      clearTimeout(quiet);
      done(status);
    };
    put.upload.onprogress = (e) => {
      onSent(e.loaded);
      waiting();
    };
    put.onload = () => {
      if (put.status >= 200 && put.status < 300) onSent(body.size);
      end(put.status);
    };
    put.onerror = put.onabort = put.ontimeout = () => end(0);
    put.open("PUT", to);
    put.setRequestHeader("Content-Type", contentType);
    waiting();
    put.send(body);
  });
}
