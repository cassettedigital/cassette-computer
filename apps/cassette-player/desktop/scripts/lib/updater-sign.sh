# shellcheck shell=bash
# Sign an update archive with the updater key (card #69, BUG-860).
#
# The key's password lives in the login Keychain, under the service name below, stored once with:
#
#   security add-generic-password -a "$USER" -s cassette-updater-key -T "" -U -w
#
# (-w last makes `security` ask for it twice, so it never sits in the shell history; -T "" trusts no program, so macOS
# asks before anything reads it, this script included: press Allow, not Always Allow.)
#
# Where it comes from, in order:
#   1. the Keychain item, read only for the one `tauri signer sign` call, never exported to the rest of the build;
#   2. TAURI_SIGNING_PRIVATE_KEY_PASSWORD already in the environment (the old way, kept as a fallback);
#   3. neither: `tauri signer sign` asks for it.
#
# Usage: source this file, then `updater_sign <archive>` (DESKTOP_DIR must be set).

UPDATER_KEYCHAIN_SERVICE="${UPDATER_KEYCHAIN_SERVICE:-cassette-updater-key}"
# The `security` tool (the test swaps in a stand-in).
UPDATER_SECURITY="${UPDATER_SECURITY:-/usr/bin/security}"

# Prints where the password will come from: keychain, environment or prompt. Never the password.
updater_password_source() {
  if "$UPDATER_SECURITY" find-generic-password -a "$USER" -s "$UPDATER_KEYCHAIN_SERVICE" >/dev/null 2>&1; then
    echo keychain
  elif [[ -n "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}" ]]; then
    echo environment
  else
    echo prompt
  fi
}

updater_sign() {
  local archive="$1"
  case "$(updater_password_source)" in
    keychain)
      echo "==> Signing with the password from the Keychain ($UPDATER_KEYCHAIN_SERVICE). macOS may ask: press Allow."
      local pw
      if ! pw="$("$UPDATER_SECURITY" find-generic-password -a "$USER" -s "$UPDATER_KEYCHAIN_SERVICE" -w 2>/dev/null)"; then
        echo "The Keychain didn't hand over the updater password (denied?). Run again and press Allow." >&2
        return 1
      fi
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$pw" pnpm -C "$DESKTOP_DIR" tauri signer sign "$archive"
      ;;
    environment)
      echo "==> Signing with TAURI_SIGNING_PRIVATE_KEY_PASSWORD from the environment (no Keychain item $UPDATER_KEYCHAIN_SERVICE yet)."
      pnpm -C "$DESKTOP_DIR" tauri signer sign "$archive"
      ;;
    *)
      echo "==> Signing: enter the updater key password when asked."
      pnpm -C "$DESKTOP_DIR" tauri signer sign "$archive"
      ;;
  esac
}
