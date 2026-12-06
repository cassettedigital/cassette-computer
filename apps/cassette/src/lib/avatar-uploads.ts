/**
 * A person's past account picture uploads, from what sits in their own folder of the store (GET
 * /api/account/avatar/uploads). Plain, so it can be tested.
 */

/** As many as the picker offers: two whole lines of six, or one of twelve. */
export const UPLOADS_SHOWN = 12;

export type PastUpload = { url: string; moving: boolean };

/** Uploads in the order given, each once, as many as the picker offers. */
export function joinUploads(list: PastUpload[]): PastUpload[] {
  const seen = new Set<string>();
  return list.filter((u) => !seen.has(u.url) && Boolean(seen.add(u.url))).slice(0, UPLOADS_SHOWN);
}

/**
 * The uploads among a folder's files, newest first: a photo as it went up (<id>.jpg, .png, .webp), a GIF by the still
 * the account wears (<id>.still.jpg), its moving copy (<id>.gif) left out since the still stands for it; faces and
 * letters (head-*, letter-*) left out, being drawn again from their looks. Anything else in the folder is passed over.
 */
export function uploadsIn(found: { key: string; at: number }[], prefix: string, base: string): PastUpload[] {
  return found
    .filter((o) => o.key.startsWith(prefix))
    .map((o) => ({ name: o.key.slice(prefix.length), at: o.at, key: o.key }))
    .filter((o) => /^[0-9a-f-]{36}\.(still\.jpg|jpe?g|png|webp)$/i.test(o.name))
    .sort((a, b) => b.at - a.at)
    .map((o) => ({ url: `${base}/${o.key}`, moving: o.name.endsWith(".still.jpg") }));
}
