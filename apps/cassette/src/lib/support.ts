/**
 * Canonical support contact for Cassette.
 *
 * ONE address across every human-facing surface: web mailto links and the iOS
 * SupportSettingsView. This folds in the old support@cassette.digital and the old
 * for-artists address on cassette.is. Machine/API addresses (contact@, fork@, admin@,
 * noreply@cassette.digital) are a SEPARATE bucket and must not route here.
 */
export const SUPPORT_EMAIL = "hello@cassette.digital";

/**
 * The public "who to write to" address: /about and the site's footer, for people, shops and affiliate networks
 * reaching the person who makes Cassette. The founder, 2026-12-17: "michael@cassette.digital - I want it to feel
 * like a direct line. Even if they both go to the exact same place." Support links keep SUPPORT_EMAIL.
 */
export const CONTACT_EMAIL = "michael@cassette.digital";

/**
 * Build a `mailto:` URL for the support address, encoding the subject/body so
 * spaces and punctuation survive. `supportMailto("Delete my account")` yields
 * `mailto:hello@cassette.digital?subject=Delete%20my%20account` — matching the
 * previously hand-encoded literals without regressing to raw spaces.
 */
export function supportMailto(subject?: string, body?: string): string {
  const params: string[] = [];
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  const query = params.join("&");
  return query ? `mailto:${SUPPORT_EMAIL}?${query}` : `mailto:${SUPPORT_EMAIL}`;
}
