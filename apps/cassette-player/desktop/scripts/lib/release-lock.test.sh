#!/usr/bin/env bash
# bash apps/cassette-player/desktop/scripts/lib/release-lock.test.sh
# One Mac build at a time in a checkout, and the app says its commit (release-lock.sh, BUG-1149, board #1173).
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPTS="$(cd "$HERE/.." && pwd)"
# shellcheck source=release-lock.sh
source "$HERE/release-lock.sh"
fail=0
ok() { echo "ok - $1"; }
bad() { echo "not ok - $1"; fail=1; }
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

# a second build while the first's builder lives is refused, and the first's lock is left alone
sleep 30 & alive=$!
mkdir -p "$T/a/.release-build.lock" && echo "$alive" > "$T/a/.release-build.lock/pid" && echo aaaa > "$T/a/.release-build.lock/commit"
if ( release_lock_take "$T/a" bbbb ) 2>/dev/null; then bad "a build while another lives is refused"; else ok "a build while another lives is refused"; fi
[[ "$(cat "$T/a/.release-build.lock/pid")" == "$alive" ]] && ok "the running build's lock is kept" || bad "the running build's lock is kept"
kill "$alive" 2>/dev/null; wait "$alive" 2>/dev/null

# a lock whose builder has gone is taken over, held with this pid and commit, and let go on exit
( release_lock_take "$T/a" cccc 2>/dev/null && [[ "$(cat "$T/a/.release-build.lock/commit")" == cccc && "$(cat "$T/a/.release-build.lock/pid")" == "$$" ]] ) \
  && ok "a lock left by a gone builder is taken over" || bad "a lock left by a gone builder is taken over"
[[ ! -e "$T/a/.release-build.lock" ]] && ok "the lock goes when the build ends" || bad "the lock goes when the build ends"

# a fresh lock
( release_lock_take "$T/b" dddd && [[ -d "$T/b/.release-build.lock" ]] ) && ok "a free checkout takes the lock" || bad "a free checkout takes the lock"

# the checkout moving mid-build stops it
git -C "$T" init -q r && git -C "$T/r" -c user.name=t -c user.email=t@t commit -q --allow-empty -m one
first="$(git -C "$T/r" rev-parse HEAD)"
release_lock_still "$T/r" "$first" && ok "an unmoved checkout passes" || bad "an unmoved checkout passes"
git -C "$T/r" -c user.name=t -c user.email=t@t commit -q --allow-empty -m two
release_lock_still "$T/r" "$first" 2>/dev/null && bad "a checkout moved mid-build stops it" || ok "a checkout moved mid-build stops it"

# the stamp: written beside the app, refused when missing or another commit's
mkdir -p "$T/Cassette.app"
release_stamp_check "$T/Cassette.app" eeee 2>/dev/null && bad "an app with no stamp is refused" || ok "an app with no stamp is refused"
release_stamp "$T/Cassette.app" eeee
release_stamp_check "$T/Cassette.app" eeee && ok "its own commit passes" || bad "its own commit passes"
release_stamp_check "$T/Cassette.app" ffff 2>/dev/null && bad "another commit's app is refused" || ok "another commit's app is refused"

# the scripts use it: bundle-macos.sh locks before it builds, checks before it stamps, and stamps the app;
# finish-release.sh checks the stamp against the commit it publishes
B="$SCRIPTS/bundle-macos.sh"; F="$SCRIPTS/finish-release.sh"
grep -q 'release_lock_take "$DESKTOP_DIR/src-tauri/target" "$BUILT_FROM"' "$B" && ok "bundle-macos.sh takes the lock" || bad "bundle-macos.sh takes the lock"
grep -q 'release_lock_still "$REPO_ROOT" "$BUILT_FROM"' "$B" && ok "bundle-macos.sh checks the checkout didn't move" || bad "bundle-macos.sh checks the checkout didn't move"
grep -q 'release_stamp "$APP_OUT" "$BUILT_FROM"' "$B" && ok "bundle-macos.sh stamps the app" || bad "bundle-macos.sh stamps the app"
take=$(grep -n 'release_lock_take ' "$B" | head -1 | cut -d: -f1); build=$(grep -n 'rm -rf "$APP_OUT/Contents/Resources/server"' "$B" | head -1 | cut -d: -f1)
[[ -n "$take" && -n "$build" && "$take" -lt "$build" ]] && ok "the lock comes before anything is written" || bad "the lock comes before anything is written"
grep -q 'release_stamp_check "$APP_OUT" "$PUBLISH_FROM"' "$F" && ok "finish-release.sh checks the app's commit" || bad "finish-release.sh checks the app's commit"
grep -q -- '--built-from "$PUBLISH_FROM"' "$F" && ok "and publishes it as that commit" || bad "and publishes it as that commit"

exit $fail
