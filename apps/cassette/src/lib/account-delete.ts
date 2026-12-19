/**
 * Deleting an account (BUG-884, BUG-709): what a deletion does, in what order, and the word that confirms it.
 * Kept free of the database so it can be tested on its own (account-delete.test.ts); the route
 * (app/api/user/route.ts) hands in the real steps, and the Delete key (dashboard/account/DeleteAccount.tsx)
 * reads the word from here.
 *
 * A deletion, in this order:
 *   1. Every computer's and phone's sign-in ends, the same mark Sign out leaves on one. The next call any of
 *      them makes is refused, and the app says it was signed out.
 *   2. The person comes off any sale they bought; the sale itself stays for the artist's accounts and tax.
 *   3. The account is erased to a tombstone: name, email, photo and username gone, deletedAt set,
 *      sessionVersion moved on. The email becomes one nobody can sign in with.
 *   4. Apple is told to revoke the tokens it gave us at their Sign in with Apple (App Store rule 5.1.1(v),
 *      lib/apple-revoke.ts). Never fatal: Apple refusing or not answering sets that row aside for the weekly
 *      retry and is logged; the delete goes on.
 *   5. The website's own ways in go: the password, and the links to their Google and Apple accounts (which hold
 *      what each sent about them, and would otherwise sign a later Google or Apple sign-in straight back into the
 *      tombstone). Apple's go only after step 4 has had its turn with their tokens.
 *   6. The pictures they uploaded as their account picture (their own folder of the store, avatars/<id>/) are
 *      removed. Until 2026-12-13 they stayed there after the account was erased. Last and never fatal: the
 *      account is already erased by then, so a store that can't be reached is reported, not retried by hand.
 * Device sign-ins end first, so a failure part way never leaves an erased account a phone can still use. The
 * password and the Google link go last, so a failure before the erase leaves the person able to come back and
 * try again. Every step can run twice safely.
 *
 * The same deletion runs from Admin > Users (lib/admin-account-delete.ts), so an account the founder deletes there
 * loses exactly what a person deleting their own account loses. The address is free again at once: the email
 * column now holds the tombstone's, so the next sign-up at that address finds no account.
 *
 * Not here, on purpose: removing what the account still holds (library, playlists, history, devices). That is
 * the retention job's step 30 days later, one person at a time (account-erase.ts, BUG-709).
 */

export const CONFIRM_WORD = "DELETE";

/** What the person typed in the box confirms it: the word, in any case, spaces around it ignored. */
export function typedConfirms(typed: string): boolean {
  return typed.trim().toUpperCase() === CONFIRM_WORD;
}

/** The request must carry the word: a stray or forged DELETE with no body deletes nothing. */
export function confirmsDeletion(body: unknown): boolean {
  return typeof body === "object" && body !== null && (body as { confirm?: unknown }).confirm === CONFIRM_WORD;
}

/** The erased account's email: unique (the column is), never deliverable, nobody's sign-in. */
export function tombstoneEmail(userId: string): string {
  return `deleted-${userId}@cassette.invalid`;
}

/** What Apple said to the revoke step: tokens revoked, rows set aside for the retry, rows with nothing to revoke.
 * Here, not in apple-revoke.ts, so the Delete key's import of this file reaches nothing of the sign-in package. */
export type AppleRevokeTally = { revoked: number; setAside: number; nothingHeld: number };

export type DeleteAccountSteps = {
  /** End every live computer and phone sign-in; how many there were. */
  endDeviceSignIns: (userId: string) => Promise<number>;
  /** Take the person off the sales they bought. */
  anonymiseSales: (userId: string) => Promise<void>;
  /** Erase name, email, photo and username; set deletedAt; move sessionVersion on. */
  tombstone: (userId: string) => Promise<void>;
  /** Ask Apple to revoke every Apple token held for the person; a refused one is set aside, never thrown. */
  revokeApple: (userId: string) => Promise<AppleRevokeTally>;
  /** Remove the password and the Google and Apple links (never a row set aside for the Apple retry). */
  endWebSignIns: (userId: string) => Promise<void>;
  /** Remove the pictures in their own folder of the store; how many went. */
  removePictures: (userId: string) => Promise<number>;
};

export type DeleteAccountResult = {
  signInsEnded: number;
  /** Pictures removed from their folder, or null when the store couldn't be reached (the account is erased anyway). */
  picturesRemoved: number | null;
  /** What Apple said, or null when the step itself failed (logged; the account is erased anyway). */
  apple: AppleRevokeTally | null;
};

export async function deleteAccount(userId: string, steps: DeleteAccountSteps): Promise<DeleteAccountResult> {
  const signInsEnded = await steps.endDeviceSignIns(userId);
  await steps.anonymiseSales(userId);
  await steps.tombstone(userId);
  const apple = await steps.revokeApple(userId).catch((e: unknown) => {
    console.error(JSON.stringify({ event: "apple.revoke.step-failed", userId, error: String((e as Error)?.message ?? e) }));
    return null;
  });
  await steps.endWebSignIns(userId);
  const picturesRemoved = await steps.removePictures(userId).catch(() => null);
  return { signInsEnded, picturesRemoved, apple };
}
