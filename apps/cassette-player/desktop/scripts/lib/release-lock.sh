# One Mac build at a time in a checkout, and the app it leaves says which commit it is (BUG-1149, board #1173).
#
# On 2026-11-23 two sessions built in the same warm release copy at once: one built 0.5.52 while the other checked the
# folder out to another commit and started 0.5.53 with --rebuild. Both wrote into src-tauri/target/release/bundle, and
# the 0.5.52 app left there failed Gatekeeper. So:
#   release_lock_take <target-dir> <commit>   takes the build's lock (a folder holding its pid and commit), refused
#                                             while that pid lives; a lock whose builder is gone is taken over
#   release_lock_still <repo-root> <commit>   stops the build when the checkout moved off its commit mid-build
#   release_stamp <app> <commit>              writes the commit beside the app (Cassette.app.built-from)
#   release_stamp_check <app> <commit>        refuses to ship an app whose stamp is missing or another commit's
# Sourced by bundle-macos.sh and finish-release.sh. Tested by release-lock.test.sh.

release_lock_take() {
  local dir="$1/.release-build.lock" commit="$2" held_pid held_commit
  mkdir -p "$1"
  if ! mkdir "$dir" 2>/dev/null; then
    held_pid="$(cat "$dir/pid" 2>/dev/null || true)"
    held_commit="$(cat "$dir/commit" 2>/dev/null || true)"
    if [[ -n "$held_pid" ]] && kill -0 "$held_pid" 2>/dev/null; then
      echo "FATAL: another build is running in this checkout (pid $held_pid, commit ${held_commit:0:12}); wait for it, or build in a copy of your own" >&2
      return 1
    fi
    echo "    (a build's lock was left by pid ${held_pid:-?}, which has gone; taking it over)" >&2
    rm -rf "$dir"
    mkdir "$dir" || { echo "FATAL: couldn't take the build's lock at $dir" >&2; return 1; }
  fi
  echo "$$" > "$dir/pid"
  echo "$commit" > "$dir/commit"
  RELEASE_LOCK_DIR="$dir"
  trap release_lock_drop EXIT
}

release_lock_drop() {
  if [[ -n "${RELEASE_LOCK_DIR:-}" && "$(cat "$RELEASE_LOCK_DIR/pid" 2>/dev/null)" == "$$" ]]; then
    rm -rf "$RELEASE_LOCK_DIR"
  fi
  RELEASE_LOCK_DIR=""
}

release_lock_still() {
  local now
  now="$(git -C "$1" rev-parse HEAD)"
  if [[ "$now" != "$2" ]]; then
    echo "FATAL: the checkout moved from ${2:0:12} to ${now:0:12} during the build; this app is neither. Build again from one commit" >&2
    return 1
  fi
}

release_stamp() {
  echo "$2" > "$1.built-from"
}

release_stamp_check() {
  local stamp
  stamp="$(cat "$1.built-from" 2>/dev/null || true)"
  if [[ -z "$stamp" ]]; then
    echo "FATAL: $(basename "$1") carries no commit ($1.built-from is missing): build it again with bundle-macos.sh" >&2
    return 1
  fi
  if [[ "$stamp" != "$2" ]]; then
    echo "FATAL: $(basename "$1") was built from ${stamp:0:12}, not ${2:0:12}, the commit this would publish it as" >&2
    return 1
  fi
}
