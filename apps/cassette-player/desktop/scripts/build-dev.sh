#!/usr/bin/env bash
# build-dev.sh: a test build of the computer app for the founder's computers (docs/DESKTOP_DEV_CHANNEL.md), the Mac,
# Windows and Linux from one commit, in one command, then published to the dev channel in a second one. It is the
# recipe the first test build (0.5.62-dev.1, 2026-12-16) was made by hand, written down so it runs the same each time.
#
#   build-dev.sh build --branch <branch> [--onto-release] [--version x.y.z-dev.N] [--notes "What's in it"] [--past-budget]
#   build-dev.sh publish <x.y.z-dev.N>
#
# build:
#   0. it asks the Actions spend meter (scripts/ci/actions-spend.mjs --check, the founder's budget for the month) whether
#      the month has room for this build's GitHub runs, and stops before anything when it hasn't. It asks again just
#      before it starts GitHub. A meter it can't read refuses nothing, as the push hook: it says so and goes on.
#      --past-budget is the founder's word to build anyway (2026-12-17: "find a way to ensure we mostly stick to it");
#   1. the build copy (CASSETTE_BUILD_DIR: a full checkout of this repository kept warm for builds, its
#      apps/cassette/.env.local holding the desktop bucket's keys; default ~/Library/Caches/cassette-release-0.5.47)
#      goes to the branch's tip on GitHub, and installs;
#   2. --onto-release merges the release everyone has into the branch first and pushes the branch (never main). A
#      release run does this when the release lacks the test build's work (publish-desktop-release.mts says so), so a
#      computer on test builds gets both and never loses a test feature. A clash stops it: merge by hand, run again;
#   3. a test build must carry the live release (the founder, 2026-12-16: "ALWAYS be at or beyond the same version
#      level as my users"): without it, it stops and says to use --onto-release;
#   4. the number: --version, else the next after the open test build (dev-channel-info.mts, nextDevVersion);
#   5. the Mac builds here first (bundle-macos.sh --dev --rebuild --notarize --no-install, tried twice: notarytool now
#      and then can't read its Keychain profile, then can a minute later). It costs nothing, and it runs the same
#      website build, export, licence and bundle checks GitHub's builds do, so GitHub is paid only for a commit that
#      already builds here (the founder, 2026-12-17, raising the Actions budget: "pair that budget increase with
#      increased diligence in the way we ship"; most of December's failed Windows builds broke on what the Mac build
#      would have caught);
#   6. only then do Windows and Linux build on GitHub (windows-desktop.yml, linux-desktop.yml with dev_version),
#      after it says what they cost. A GitHub build that fails is never run again by this script: it says the step,
#      GitHub's note and what the run billed, and stops;
#   7. it waits for GitHub, downloads the builds, checks each carries the number and passes the bundle check, keeps
#      everything in ~/Library/Caches/cassette-dev-builds/<version>/, says what the runs billed, and deletes the runs'
#      artifacts from GitHub (they count against Actions storage, and a full store refuses every later build).
#      Nothing is published: it ends by saying what would go out.
#      Linux builds on two machines when the branch's linux-desktop.yml has the arch input (2026-12-18, the founder on
#      Fedora Asahi on an M1: x86_64 and ARM). ARM is the newer one: if its job fails or gets no machine, the build goes
#      on without ARM and says so, and the run is never started again; Mac, Windows and x86_64 Linux still go out.
#
# publish (only on the founder's yes; the yes for a release covers the rebuild that release asks for): signs the Mac
# archive and the Windows installer for updates (lib/updater-sign.sh), uploads all three to the dev channel
# (publish-desktop-release.mts --dev, publish-linux-download.mts --dev, which refuse a test build that lacks the live
# release), and asks the live feed what a computer on test builds is offered now.
#
# Long: the Mac bundle takes ~5-10 minutes warm, then GitHub ~30. Run it in the background and read its log.
#
# What GitHub charges (December 2026, past the plan's included minutes): Windows $0.010 a minute, Linux $0.006. A
# Windows build runs ~31-34 minutes (~$0.33), a Linux one ~21-31 (~$0.15), and the ARM Linux one is counted at Linux's
# price for about as long or a little longer (~$0.20; the meter prices it as Linux): ~$0.70 a test build.
set -euo pipefail

# What one test build's Windows and Linux runs cost on GitHub (above), as the spend meter is asked about it.
TEST_BUILD_COST="0.70"
# The meter is this script's own repository's, not the build copy's: a test build's branch may be older than it.
SELF_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
SPEND_METER="$SELF_ROOT/scripts/ci/actions-spend.mjs"
# The meter's words when the month has no room (its check(); actions-spend.test.mjs keeps the two the same).
OVER_BUDGET="budget: ask the founder first"
PAST_BUDGET=0

BUILD_DIR="${CASSETTE_BUILD_DIR:-$HOME/Library/Caches/cassette-release-0.5.47}"
STATE_ROOT="${CASSETTE_DEV_BUILDS:-$HOME/Library/Caches/cassette-dev-builds}"
DESKTOP_REL="apps/cassette-player/desktop"

die() { echo "build-dev: $*" >&2; exit 1; }
say() { echo "==> $*"; }
usage() { sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

# One field of a JSON document on stdin, by a dotted path ("live.builtFrom"); empty when absent or null.
field() {
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let v=JSON.parse(s);for(const k of process.argv[1].split("."))v=v==null?v:v[k];process.stdout.write(v==null?"":String(v))})' "$1"
}

in_build() { ( cd "$BUILD_DIR" && "$@" ); }

# Ask the spend meter whether the month's Actions budget has room for $1 more of GitHub, and stop when it hasn't
# (exit 1 with its refusal line). Anything else it answers, or a meter that can't be run, refuses nothing: the same
# rule as the push hook. --past-budget (the founder's word) skips the question.
spend_check() {
  local out code=0
  if [[ "$PAST_BUDGET" == 1 ]]; then
    say "Not asking the Actions spend meter: --past-budget, on the founder's word"
    return 0
  fi
  out="$(cd "$SELF_ROOT" && node "$SPEND_METER" --check "$1" 2>&1)" || code=$?
  if [[ "$code" == 1 && "$out" == *"$OVER_BUDGET"* ]]; then
    printf '%s\n' "$out" | sed 's/^/    /' >&2
    die "no room in the month's Actions budget for this test build: nothing was started on GitHub. On the founder's yes, run it again with --past-budget"
  fi
  if [[ "$code" == 0 && -n "$out" ]]; then
    printf '%s\n' "$out" | sed 's/^/    /'
    return 0
  fi
  say "Couldn't read the Actions spend meter (exit $code): going ahead, as the push hook does; tell the founder it wasn't checked"
  [[ -z "$out" ]] || printf '%s\n' "$out" | tail -3 | sed 's/^/    /'
}

# What a GitHub run billed: each job's minutes, rounded up, as GitHub bills them. A job refused before its first step
# (a spent budget) ran nothing and bills nothing.
billed_minutes() {
  ( cd "$BUILD_DIR" && gh api "repos/{owner}/{repo}/actions/runs/$1/jobs" \
      --jq '[.jobs[] | select(.started_at and .completed_at and ((.steps // []) | length) > 0) | (((.completed_at|fromdate) - (.started_at|fromdate)) / 60 | ceil)] | add // 0' ) \
    2>/dev/null || echo "?"
}

# Why a GitHub run failed, in a line or two: the step, GitHub's own note (a refused job, a full artifact store), and
# what it billed. Then stop: running it again is a choice made after reading this, never a reflex.
run_failed() {
  local name="$1" id="$2" step note
  step="$(cd "$BUILD_DIR" && gh run view "$id" --json jobs --jq '[.jobs[].steps[] | select(.conclusion == "failure") | .name] | join(", ")' 2>/dev/null || true)"
  note="$(cd "$BUILD_DIR" && gh api "repos/{owner}/{repo}/actions/runs/$id/jobs" --jq '.jobs[0].id' 2>/dev/null \
    | xargs -I{} gh api "repos/{owner}/{repo}/check-runs/{}/annotations" --jq '[.[] | select(.annotation_level == "failure") | .message][0] // empty' 2>/dev/null \
    | head -1 | cut -c1-240 || true)"
  echo "build-dev: $name run $id failed${step:+ at \"$step\"}; it billed $(billed_minutes "$id") min" >&2
  [[ -n "$note" ]] && echo "    GitHub: $note" >&2
  echo "    Not run again. Read why, fix it, then build again." >&2
  exit 1
}

# Delete a run's build artifact from GitHub once its copy is kept here: Actions storage is billed by the hour, and a
# full store refuses every later build's upload (two December Windows builds died at their last step that way). Only
# the named artifact (the installer, the packages: ~150-300 MB); the first-run proofs are small and stay.
free_artifact() {
  local id="$1" want="$2" aid size name
  while read -r aid size name; do
    [[ -n "$aid" && "$name" == "$want" ]] || continue
    if ( cd "$BUILD_DIR" && gh api -X DELETE "repos/{owner}/{repo}/actions/artifacts/$aid" ) >/dev/null 2>&1; then
      echo "    deleted $name from run $id ($((size / 1048576)) MB of Actions storage)"
    else
      echo "    couldn't delete $name from run $id: delete it on GitHub"
    fi
  done < <(cd "$BUILD_DIR" && gh api "repos/{owner}/{repo}/actions/runs/$id/artifacts" --jq '.artifacts[] | "\(.id) \(.size_in_bytes) \(.name)"' 2>/dev/null)
}
channel_info() { ( cd "$BUILD_DIR/apps/cassette" && pnpm dlx tsx scripts/dev-channel-info.mts ); }

install_build_copy() {
  local logs="$1"
  in_build pnpm install --frozen-lockfile --prefer-offline >"$logs/install.log" 2>&1 || die "install failed: $logs/install.log"
  in_build pnpm --filter "cassette^..." run build >"$logs/dists.log" 2>&1 || die "the shared packages didn't build: $logs/dists.log"
  ( cd "$BUILD_DIR/$DESKTOP_REL" && pnpm install --ignore-workspace --frozen-lockfile --prefer-offline ) >"$logs/desktop-deps.log" 2>&1 \
    || die "the desktop app's own install failed: $logs/desktop-deps.log"
}

# The newest run of a workflow started by hand for this commit, once GitHub lists it.
run_for() {
  local wf="$1" sha="$2" id="" i
  for i in $(seq 1 30); do
    id="$(cd "$BUILD_DIR" && gh run list --workflow "$wf" -L 10 --json databaseId,headSha,event \
      --jq "[.[] | select(.headSha == \"$sha\" and .event == \"workflow_dispatch\")][0].databaseId // empty")"
    [[ -n "$id" ]] && { echo "$id"; return 0; }
    sleep 4
  done
  die "GitHub never listed the $wf run for $sha"
}

# One Linux machine's job in a run (its name carries the arch: "build (aarch64, ubuntu-22.04-arm)"): its status or
# conclusion, empty while GitHub hasn't listed it.
linux_job() {
  ( cd "$BUILD_DIR" && gh api "repos/{owner}/{repo}/actions/runs/$1/jobs" \
      --jq "[.jobs[] | select(.name | contains(\"$2\")) | .$3 // \"\"][0] // \"\"" ) 2>/dev/null || true
}

# Wait for a two-machine Linux run. ARM is the newer one: if GitHub has given it no machine by the time x86_64 is done,
# the run is cancelled (a job can't be cancelled alone; x86_64's packages are kept as soon as its job uploads them),
# never started again. Each look is one call to GitHub, every 30 s.
ARM_GOT_NO_MACHINE=""
wait_linux() {
  local id="$1" log="$2" x a
  : >"$log"
  while :; do
    x="$(linux_job "$id" x86_64 status)"; a="$(linux_job "$id" aarch64 status)"
    echo "$(date -u +%T) x86_64 ${x:-?} aarch64 ${a:-?}" >>"$log"
    [[ "$x" == completed && "$a" == completed ]] && return 0
    # x86_64 failed: the build stops on it, so ARM's minutes would buy nothing
    if [[ "$x" == completed && "$(linux_job "$id" x86_64 conclusion)" != success ]]; then
      echo "$(date -u +%T) x86_64 failed: cancelling the run so ARM stops billing" >>"$log"
      ( cd "$BUILD_DIR" && gh run cancel "$id" ) >>"$log" 2>&1 || true
      sleep 20
      return 0
    fi
    if [[ "$x" == completed && ( "$a" == queued || "$a" == waiting || "$a" == pending ) ]]; then
      ARM_GOT_NO_MACHINE=1
      echo "$(date -u +%T) ARM still $a with x86_64 done: cancelling the run" >>"$log"
      ( cd "$BUILD_DIR" && gh run cancel "$id" ) >>"$log" 2>&1 || true
      sleep 20
      return 0
    fi
    sleep 30
  done
}

build() {
  local branch="" onto=0 version="" notes=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --branch) branch="${2:-}"; shift 2 ;;
      --onto-release) onto=1; shift ;;
      --version) version="${2:-}"; shift 2 ;;
      --notes) notes="${2:-}"; shift 2 ;;
      --past-budget) PAST_BUDGET=1; shift ;;
      *) die "unknown option $1" ;;
    esac
  done
  [[ -n "$branch" ]] || die "--branch is required: the branch the test build is made from"
  [[ "$branch" != "main" && "$branch" != "master" ]] || die "a test build is made from its own branch, never main"
  say "Asking the Actions spend meter whether the month has room for this build's GitHub runs (about \$$TEST_BUILD_COST)"
  spend_check "$TEST_BUILD_COST"
  git -C "$BUILD_DIR" rev-parse --git-dir >/dev/null 2>&1 || die "no build copy at $BUILD_DIR (set CASSETTE_BUILD_DIR)"
  if pgrep -f "bundle-macos.sh" >/dev/null; then die "a Mac bundle is already running"; fi

  # The number the last build wrote is never committed: put it back before moving.
  git -C "$BUILD_DIR" checkout -q -- "$DESKTOP_REL/src-tauri/tauri.conf.json"
  [[ -z "$(git -C "$BUILD_DIR" status --porcelain --untracked-files=no)" ]] || die "the build copy has changes of its own: $BUILD_DIR"

  say "Build copy to $branch on GitHub"
  git -C "$BUILD_DIR" fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch" "+refs/heads/main:refs/remotes/origin/main" \
    || die "couldn't fetch $branch: is it pushed?"
  git -C "$BUILD_DIR" checkout -q --detach "origin/$branch"

  local tmp; tmp="$(mktemp -d "${TMPDIR:-/tmp}/build-dev.XXXXXX")"
  install_build_copy "$tmp"
  local info; info="$(channel_info)" || die "couldn't read the dev channel's records"
  local live_v live_from
  live_v="$(field live.version <<<"$info")"
  live_from="$(field live.builtFrom <<<"$info")"
  [[ -n "$live_from" ]] || die "the commit of the live release $live_v is unknown"
  git -C "$BUILD_DIR" cat-file -e "$live_from^{commit}" 2>/dev/null || git -C "$BUILD_DIR" fetch -q origin "$live_from" \
    || die "the live release's commit $live_from isn't on GitHub"

  if ! git -C "$BUILD_DIR" merge-base --is-ancestor "$live_from" HEAD; then
    [[ "$onto" == 1 ]] || die "$branch doesn't carry $live_v, the release everyone has: run again with --onto-release"
    say "Merging the release $live_v (${live_from:0:12}) into $branch"
    if ! git -C "$BUILD_DIR" merge --no-verify --no-edit -m "Merge release $live_v into the test build ($branch)" "$live_from" >"$tmp/merge.log" 2>&1; then
      git -C "$BUILD_DIR" merge --abort || true
      die "the release and $branch change the same lines: merge ${live_from:0:12} into $branch by hand, push it, run again"
    fi
    git -C "$BUILD_DIR" push -q origin "HEAD:refs/heads/$branch" || die "couldn't push $branch"
    install_build_copy "$tmp"
  fi
  local sha; sha="$(git -C "$BUILD_DIR" rev-parse HEAD)"
  git -C "$BUILD_DIR" fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch"
  [[ "$(git -C "$BUILD_DIR" rev-parse "origin/$branch")" == "$sha" ]] || die "$branch on GitHub isn't at ${sha:0:12}: push it first"

  [[ -n "$version" ]] || version="$(field next <<<"$info")"
  local state="$STATE_ROOT/$version"
  [[ ! -e "$state/build.env" ]] || die "$version was built already ($state): pick the next number with --version"
  mkdir -p "$state/logs"
  mv "$tmp"/*.log "$state/logs/" 2>/dev/null || true
  rmdir "$tmp" 2>/dev/null || true
  node "$BUILD_DIR/$DESKTOP_REL/scripts/set-dev-version.mjs" "$version" >/dev/null || die "$version can't follow the release in tauri.conf.json"
  say "Test build $version from $branch at ${sha:0:12} (carries $live_v)"

  say "Mac: building, notarizing (log: $state/logs/mac.log)"
  local tries
  for tries in 1 2; do
    if ( cd "$BUILD_DIR/$DESKTOP_REL" && RELEASE_NOTES="$notes" ./scripts/bundle-macos.sh --dev --rebuild --notarize --no-install ) \
      >"$state/logs/mac.log" 2>&1; then
      break
    fi
    [[ "$tries" == 2 ]] && die "the Mac build failed twice: $state/logs/mac.log"
    cp "$state/logs/mac.log" "$state/logs/mac-1.log"
    say "Mac: failed once (often notarytool's Keychain profile); trying again in a minute"
    sleep 60
  done
  local bundle="$BUILD_DIR/$DESKTOP_REL/src-tauri/target/release/bundle/macos"
  local built; built="$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$bundle/Cassette.app/Contents/Info.plist")"
  [[ "$built" == "$version" ]] || die "the Mac app says $built, not $version"
  xcrun stapler validate "$bundle/Cassette.app" >/dev/null || die "the Mac app isn't notarized"
  xcrun stapler validate "$bundle/Cassette.dmg" >/dev/null || die "the disk image isn't notarized"
  COPYFILE_DISABLE=1 tar --no-mac-metadata -czf "$state/Cassette-$version.app.tar.gz" -C "$bundle" Cassette.app
  cp "$bundle/Cassette.dmg" "$state/Cassette.dmg"

  say "The Mac build passed. Asking the Actions spend meter again before GitHub"
  spend_check "$TEST_BUILD_COST"
  # Linux on both machines when the branch's workflow has the arch input; an older branch builds x86_64 alone.
  local lin_arches=(x86_64) two_linux=0
  if git -C "$BUILD_DIR" show HEAD:.github/workflows/linux-desktop.yml | grep -qE '^      arch:'; then
    lin_arches=(x86_64 aarch64); two_linux=1
  fi
  say "Windows and Linux (${lin_arches[*]}): starting on GitHub, about \$$TEST_BUILD_COST of the Actions budget (Windows ~31-34 min at \$0.010, each Linux ~21-35 at \$0.006)"
  ( cd "$BUILD_DIR" && gh workflow run windows-desktop.yml --ref "$branch" -f release=false -f dev_version="$version" ) >/dev/null \
    || die "couldn't start windows-desktop.yml"
  if [[ "$two_linux" == 1 ]]; then
    ( cd "$BUILD_DIR" && gh workflow run linux-desktop.yml --ref "$branch" -f release=false -f dev_version="$version" -f arch=both ) >/dev/null \
      || die "couldn't start linux-desktop.yml"
  else
    ( cd "$BUILD_DIR" && gh workflow run linux-desktop.yml --ref "$branch" -f release=false -f dev_version="$version" ) >/dev/null \
      || die "couldn't start linux-desktop.yml"
  fi
  local win_run lin_run
  win_run="$(run_for windows-desktop.yml "$sha")" || exit 1
  lin_run="$(run_for linux-desktop.yml "$sha")" || exit 1
  echo "    Windows run $win_run, Linux run $lin_run"

  say "Waiting for GitHub"
  ( cd "$BUILD_DIR" && gh run watch "$win_run" --exit-status ) >"$state/logs/windows-run.log" 2>&1 || run_failed Windows "$win_run"
  local arm_note=""
  if [[ "$two_linux" == 0 ]]; then
    ( cd "$BUILD_DIR" && gh run watch "$lin_run" --exit-status ) >"$state/logs/linux-run.log" 2>&1 || run_failed Linux "$lin_run"
  else
    wait_linux "$lin_run" "$state/logs/linux-run.log"
    [[ "$(linux_job "$lin_run" x86_64 conclusion)" == success ]] || run_failed "Linux (x86_64)" "$lin_run"
    local arm; arm="$(linux_job "$lin_run" aarch64 conclusion)"
    if [[ "$arm" != success ]]; then
      local arm_step; arm_step="$(cd "$BUILD_DIR" && gh run view "$lin_run" --json jobs --jq '[.jobs[] | select(.name | contains("aarch64")) | .steps[] | select(.conclusion == "failure") | .name] | join(", ")' 2>/dev/null || true)"
      if [[ -n "$ARM_GOT_NO_MACHINE" ]]; then
        arm_note="ARM's Linux job got no machine from GitHub and was cancelled"
      else
        arm_note="ARM's Linux job ended ${arm:-unknown}"
        [[ -z "$arm_step" ]] || arm_note="$arm_note at \"$arm_step\""
      fi
      arm_note="$arm_note: not run again; this build has no ARM Linux"
      say "$arm_note"
      lin_arches=(x86_64)
    fi
  fi
  ( cd "$BUILD_DIR" && gh run download "$win_run" -n cassette-windows-installer -D "$state/windows" ) || die "couldn't download the Windows installer"
  local a
  for a in "${lin_arches[@]}"; do
    local name="cassette-linux-$a"; [[ "$two_linux" == 1 ]] || name=cassette-linux
    ( cd "$BUILD_DIR" && gh run download "$lin_run" -n "$name" -D "$state/linux/$a" ) || die "couldn't download the Linux packages ($a)"
  done
  local exe deb appimage deb_arm="" appimage_arm=""
  exe="$(find "$state/windows" -name "Cassette_${version}_x64-setup.exe" | head -1)"
  deb="$(find "$state/linux/x86_64" -name "Cassette_${version}_amd64.deb" | head -1)"
  appimage="$(find "$state/linux/x86_64" -name "Cassette_${version}_amd64.AppImage" | head -1)"
  [[ -f "$exe" && -f "$deb" && -f "$appimage" ]] || die "GitHub's builds aren't numbered $version"
  if [[ " ${lin_arches[*]} " == *" aarch64 "* ]]; then
    deb_arm="$(find "$state/linux/aarch64" -name "Cassette_${version}_arm64.deb" | head -1)"
    appimage_arm="$(find "$state/linux/aarch64" -name "Cassette_${version}_aarch64.AppImage" | head -1)"
    [[ -f "$deb_arm" && -f "$appimage_arm" ]] || die "GitHub's ARM Linux build isn't numbered $version"
  fi
  # The programs the app can't work without, looked for in the installer itself: a build script's soft "not staged"
  # once let a Windows installer through without ffmpeg (0.5.62-dev.3's first build, 2026-12-17).
  if command -v 7zz >/dev/null; then
    7zz l "$exe" >"$state/logs/windows-contents.txt" 2>&1 || die "couldn't list the Windows installer"
    local need
    for need in bin/ffmpeg.exe bin/mpv.exe cassette-desktop.exe; do
      grep -q " $need\$" "$state/logs/windows-contents.txt" || die "the Windows installer has no $need: $state/logs/windows-contents.txt"
    done
  else
    say "No 7zz here (brew install sevenzip): the Windows installer's programs weren't looked for"
  fi
  local f
  for f in "$exe" "$deb" "$appimage" ${deb_arm:+"$deb_arm"} ${appimage_arm:+"$appimage_arm"}; do
    in_build node apps/cassette-player/export/bundle-check.mjs --installer "$f" --version "$version" --dev >>"$state/logs/bundle-check.log" 2>&1 \
      || die "the bundle check refused $(basename "$f"): $state/logs/bundle-check.log"
  done

  say "GitHub billed: Windows $(billed_minutes "$win_run") min, Linux $(billed_minutes "$lin_run") min (every machine). Freeing their storage:"
  free_artifact "$win_run" cassette-windows-installer
  if [[ "$two_linux" == 0 ]]; then free_artifact "$lin_run" cassette-linux; else
    free_artifact "$lin_run" cassette-linux-x86_64; free_artifact "$lin_run" cassette-linux-aarch64
  fi

  cat >"$state/build.env" <<EOF
VERSION=$version
SHA=$sha
BRANCH=$branch
NOTES=$(printf %q "$notes")
WIN_EXE=$(printf %q "$exe")
DEB=$(printf %q "$deb")
APPIMAGE=$(printf %q "$appimage")
DEB_ARM=$(printf %q "$deb_arm")
APPIMAGE_ARM=$(printf %q "$appimage_arm")
ARM_NOTE=$(printf %q "$arm_note")
EOF
  say "Built $version from $branch at ${sha:0:12}; nothing published. What would go out, to the dev channel only:"
  echo "    Mac:     $(du -h "$state/Cassette-$version.app.tar.gz" | cut -f1) update archive + the disk image"
  echo "    Windows: $(basename "$exe") (Windows run $win_run)"
  echo "    Linux:   $(basename "$deb") and $(basename "$appimage") (Linux run $lin_run)"
  if [[ -n "$deb_arm" ]]; then echo "    ARM:     $(basename "$deb_arm") and $(basename "$appimage_arm") (the same run)"; fi
  if [[ -n "$arm_note" ]]; then echo "    ARM:     none. $arm_note"; fi
  echo "    Publish: $0 publish $version"
}

publish() {
  local version="${1:-}"
  [[ -n "$version" ]] || die "publish needs the test build's number"
  local state="$STATE_ROOT/$version"
  [[ -f "$state/build.env" ]] || die "no build of $version in $state: run build first"
  local VERSION SHA BRANCH NOTES WIN_EXE DEB APPIMAGE DEB_ARM="" APPIMAGE_ARM="" ARM_NOTE=""
  # shellcheck source=/dev/null
  source "$state/build.env"
  [[ "$(git -C "$BUILD_DIR" rev-parse HEAD)" == "$SHA" ]] || die "the build copy moved on from ${SHA:0:12}: publish from a copy at it"

  local desktop="$BUILD_DIR/$DESKTOP_REL"
  if [[ -z "${TAURI_SIGNING_PRIVATE_KEY:-}" && -z "${TAURI_SIGNING_PRIVATE_KEY_PATH:-}" ]]; then
    export TAURI_SIGNING_PRIVATE_KEY_PATH="$HOME/.cassette/updater.key"
  fi
  # shellcheck source=lib/updater-sign.sh
  DESKTOP_DIR="$desktop" source "$desktop/scripts/lib/updater-sign.sh"
  local web="$BUILD_DIR/apps/cassette"

  say "Mac: signing the update archive, uploading to the dev channel"
  local tarball="$state/Cassette-$VERSION.app.tar.gz"
  rm -f "$tarball.sig"
  DESKTOP_DIR="$desktop" updater_sign "$tarball"
  ( cd "$web" && pnpm dlx tsx scripts/publish-desktop-release.mts --dev --target darwin --arch aarch64 \
      --archive "$tarball" --sig "$tarball.sig" --dmg "$state/Cassette.dmg" --version "$VERSION" \
      --notes "$NOTES" --built-from "$SHA" --branch "$BRANCH" )

  say "Windows: signing the installer for updates, uploading to the dev channel"
  rm -f "$WIN_EXE.sig"
  DESKTOP_DIR="$desktop" updater_sign "$WIN_EXE"
  ( cd "$web" && pnpm dlx tsx scripts/publish-desktop-release.mts --dev --target windows --arch x86_64 \
      --archive "$WIN_EXE" --sig "$WIN_EXE.sig" --version "$VERSION" --notes "$NOTES" --built-from "$SHA" --branch "$BRANCH" )

  say "Linux: signing the .deb and AppImage for updates, uploading to the dev channel"
  rm -f "$DEB.sig" "$APPIMAGE.sig"
  ( cd "$web" && pnpm dlx tsx scripts/publish-linux-download.mts --dev --built-from "$SHA" --deb "$DEB" --appimage "$APPIMAGE" )
  if [[ -n "$DEB_ARM" ]]; then
    say "Linux on ARM: signing the .deb and AppImage for updates, uploading to the dev channel"
    rm -f "$DEB_ARM.sig" "$APPIMAGE_ARM.sig"
    ( cd "$web" && pnpm dlx tsx scripts/publish-linux-download.mts --dev --built-from "$SHA" --deb "$DEB_ARM" --appimage "$APPIMAGE_ARM" )
  elif [[ -n "$ARM_NOTE" ]]; then
    say "Linux on ARM: nothing to upload. $ARM_NOTE"
  fi

  # The feed hands test builds only to an admin's signed-in computer (the lock), and this script holds no sign-in, so
  # it checks the records themselves, then that a stranger asking for test builds still isn't offered this one.
  say "The dev channel's records now"
  local info; info="$(channel_info)" || die "couldn't read the dev channel's records"
  local t got offer
  for t in darwin windows linux; do
    got="$(field "devs.$t" <<<"$info")"
    printf "    %-8s %s\n" "$t" "${got:-(none)}"
    [[ "$got" == "$VERSION" ]] || die "the $t record says ${got:-nothing}, not $VERSION"
  done
  say "What a stranger asking for test builds is offered (must not be $VERSION)"
  for t in darwin/aarch64 windows/x86_64 linux/x86_64; do
    offer="$(curl -s -H "X-Cassette-Channel: dev" -H "X-Cassette-Package: deb" "https://www.cassette.digital/api/desktop/update/$t/0.0.1" || true)"
    got="$( [[ -n "$offer" ]] && field version <<<"$offer" || true)"
    printf "    %-15s %s\n" "$t" "${got:-(nothing)}"
    [[ "$got" != "$VERSION" ]] || die "the feed offers $VERSION to a computer with no sign-in: the lock isn't holding"
  done
  echo "$(date -u +%FT%TZ) published" >>"$state/build.env.published"
  say "Published $VERSION to the dev channel"
}

cmd="${1:-}"
[[ $# -gt 0 ]] && shift
case "$cmd" in
  build) build "$@" ;;
  publish) publish "$@" ;;
  *) usage ;;
esac
