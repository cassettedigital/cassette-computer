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

/**
 * Whether a picture address is in this person's own folder of the store (`<base>/avatars/<their id>/<one file>`), so
 * PATCH /api/account/avatar can wear it. Until 2026-12-13 any address under the store passed, so a person could wear
 * someone else's uploaded photo by pasting its address (security audit, board card #1518). One file name of plain
 * characters, nothing after it: a `..`, an escaped slash, a query or a second folder never reaches another folder.
 */
export function isOwnAvatarUpload(url: string, userId: string, base: string | null | undefined): boolean {
  const root = base?.trim().replace(/\/+$/, "");
  if (!root || !userId || !/^[A-Za-z0-9_-]+$/.test(userId)) return false;
  const prefix = `${root}/avatars/${userId}/`;
  if (!url.startsWith(prefix)) return false;
  return /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/.test(url.slice(prefix.length));
}
