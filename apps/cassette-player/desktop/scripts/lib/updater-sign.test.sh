#!/usr/bin/env bash
# Checks scripts/lib/updater-sign.sh with stand-ins for `security` and `pnpm` (no Keychain, no signing).
# Run: bash scripts/lib/updater-sign.test.sh   (or `pnpm test:sign` in apps/cassette-player/desktop)
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin"
cat > "$T/bin/pnpm" <<'P'
#!/bin/bash
echo "signed with: ${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-nothing}"
P
cat > "$T/security" <<'P'
#!/bin/bash
[[ "${FAKE_ITEM:-0}" == 1 ]] || exit 44
for a; do [[ $a == -w ]] && { [[ "${FAKE_DENY:-0}" == 1 ]] && exit 51; echo "from-keychain"; exit 0; }; done
exit 0
P
chmod +x "$T/bin/pnpm" "$T/security"

fails=0
run() { # item deny envpw -> output
  env -i HOME="$HOME" USER="${USER:-me}" PATH="$T/bin:/usr/bin:/bin" FAKE_ITEM="$1" FAKE_DENY="$2" \
    UPDATER_SECURITY="$T/security" DESKTOP_DIR=/nowhere ${3:+TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$3} \
    bash -c 'source "$0"; updater_sign a.tar.gz; echo "rc=$?"; echo "left: ${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-nothing}"' "$HERE/updater-sign.sh" 2>&1
}
expect() { # name output needle
  if grep -qF -- "$3" <<<"$2"; then echo "ok   $1"; else echo "FAIL $1: wanted '$3' in:"; sed 's/^/     /' <<<"$2"; fails=$((fails+1)); fi
}
o=$(run 1 0 "");          expect "keychain is used"                    "$o" "signed with: from-keychain"
                          expect "keychain password isn't left behind" "$o" "left: nothing"
o=$(run 1 0 from-env);    expect "keychain wins over the environment"  "$o" "signed with: from-keychain"
o=$(run 0 0 from-env);    expect "environment is the fallback"         "$o" "signed with: from-env"
o=$(run 0 0 "");          expect "no password: the signer asks"        "$o" "signed with: nothing"
o=$(run 1 1 from-env);    expect "a denied Keychain stops, unsigned"   "$o" "rc=1"
                          expect "a denied Keychain signs nothing"     "$(grep -c 'signed with' <<<"$o")" "0"
[[ $fails == 0 ]] && echo "all passed" || { echo "$fails failed"; exit 1; }
