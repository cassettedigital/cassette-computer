#!/usr/bin/env bash
#
# Build the Cassette desktop app for Windows: a signed NSIS installer (the Windows port, 2026-11-07,
# docs/CASSETTE_WINDOWS_PORT_PLAN_2026-11-07.md). The Windows twin of bundle-macos.sh, run with Git Bash on a
# Windows computer (GitHub's hosted Windows machines have it; .github/workflows/windows-desktop.yml runs this).
#
# Everything is built from source or fetched from its own publisher at a pinned version, never taken from the
# building computer: the UI server (Next.js standalone), the hub (Go), Navidrome from our fork (never the stock
# download, so no Last.fm or Deezer), an official Node, mpv for playback, an LGPL ffmpeg for transcodes, and the
# disc tools.
#
# What it never carries: a database address, an auth secret, a signing key. The UI is built in Next's
# compile-only mode, so no page is drawn from the database at build time (BUG-593); a stand-in token puts the
# build in token mode and never leaves this machine (checked below).
#
# Signing (2026-11-20): Microsoft Artifact Signing, account cassettesigning, profile cassette, under the founder's
# own verified name. There is no key to carry: the build machine signs in with a sign-only app login
# (AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET from the workflow's secrets) and Microsoft signs each
# file. Every program in the install is signed, not only the installer: Smart App Control checks each exe and
# DLL as it starts, so one unsigned DLL is enough to get the app blocked. Without the three values the build is
# unsigned and says so, unless WINDOWS_SIGNING=required (the workflow), when it stops instead.
#
# Needs: Git Bash, pnpm, Node 22+, Go, Rust (MSVC), 7-Zip, and MSYS2's MinGW gcc (Navidrome's database driver is C)
# at $MSYS2_ROOT. NAVIDROME_REF is the fork commit to build (the release pins it). To sign: the Windows SDK's
# signtool and the .NET 10 runtime (Microsoft's signing plug-in runs on it).
#
# Usage:  NAVIDROME_REF=<sha> MSYS2_ROOT=/c/msys64 ./scripts/bundle-windows.sh
set -euo pipefail

: "${NAVIDROME_REF:?set NAVIDROME_REF to the fork commit to build}"
MSYS2_ROOT="$(cygpath -u "${MSYS2_ROOT:-C:\\msys64}" 2>/dev/null || echo "${MSYS2_ROOT:-/c/msys64}")"
# MinGW's own tools, called by full path: Git Bash has a /mingw64 of its own that is not MSYS2's.
MINGW_BIN="$MSYS2_ROOT/mingw64/bin"
NAVIDROME_URL="https://github.com/cassettedigital/cassette-navidrome"
# This app's own public source, exported per release and tagged v<version> (apps/cassette-player/export)
CASSETTE_URL="https://github.com/cassettedigital/cassette-computer"
CLOUD="https://www.cassette.digital"

DESKTOP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REPO_ROOT="$(cd "$DESKTOP_DIR/../../.." && pwd)"
NATIVE_DIR="$REPO_ROOT/apps/cassette-player"
EXPORT_DIR="$NATIVE_DIR/export"
DISTDIR=".next-desktop"
APP_VERSION="$(node -p 'require(process.argv[1]).version' "$(cygpath -w "$DESKTOP_DIR/src-tauri/tauri.conf.json" 2>/dev/null || echo "$DESKTOP_DIR/src-tauri/tauri.conf.json")")"

# A dev build (docs/DESKTOP_DEV_CHANNEL.md) is never a release: its number has no public tag, and its seal must say
# it is a test build, so only the dev channel's publish (--dev) ever takes it.
case "$APP_VERSION" in
  *-dev.*)
    if [ "${CASSETTE_SCREENS_RELEASE:-}" = 1 ]; then
      echo "FATAL: $APP_VERSION is a dev build; run it with release off (the workflow's dev_version input)"
      exit 1
    fi ;;
esac
RES="$DESKTOP_DIR/src-tauri/resources-win"
BIN="$RES/bin"
WORK="${RUNNER_TEMP:-$DESKTOP_DIR/.bundle-windows}/cassette-win"
WORK="$(cygpath -u "$WORK" 2>/dev/null || echo "$WORK")"

# A missing optional tool is a flag, not a failed build: the testers' build still starts without it.
FLAGS=()
flag() { FLAGS+=("$1"); echo "FLAG: $1"; }
fetch() { curl -fsSL --retry 3 --max-time 600 -o "$2" "$1"; }
unpack() { 7z x -y -o"$2" "$1" >/dev/null; }
# Copy into $2 every MinGW DLL that $1 needs, and the DLLs those need in turn. Windows' own DLLs are not in
# MinGW's folder, so they are skipped by themselves.
with_dlls() {
  local dll
  for dll in $("$MINGW_BIN/objdump.exe" -p "$1" 2>/dev/null | awk '/DLL Name:/ { print $3 }'); do
    if [ -f "$MINGW_BIN/$dll" ] && [ ! -f "$2/$dll" ]; then
      cp "$MINGW_BIN/$dll" "$2/"
      with_dlls "$MINGW_BIN/$dll" "$2"
    fi
  done
}

rm -rf "$RES" "$WORK"
mkdir -p "$RES" "$BIN" "$WORK"
# The programs fetched ready-made, each with its licence texts and where its source is, for the Licenses folder
# (collect-notices.py --staged; BUG-1415): file in the app, name, version, licence, licence texts (|-separated,
# Windows paths, since Windows' Python reads them), source. MSYS2's programs need no line: MSYS2's own records say.
STAGED="$WORK/staged.tsv"
: > "$STAGED"
staged() { printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" "$5" "$6" >> "$STAGED"; }
LICENCES="$DESKTOP_DIR/licences"

# ─── Signing: set up first, so a bad login stops the build in a minute, not after half an hour ───────────────
SIGN_ENDPOINT="https://eus.codesigning.azure.net"
SIGN_ACCOUNT="cassettesigning"
SIGN_PROFILE="cassette"
TIMESTAMP_URL="http://timestamp.acs.microsoft.com"
# Microsoft's signing plug-in for signtool (NuGet Microsoft.ArtifactSigning.Client), pinned and checked like
# everything else fetched here. It runs on .NET 10.
SIGN_CLIENT_VERSION="1.0.151"
SIGN_CLIENT_SHA256="35375a4bc4e1102da729fc3d8d9925f774c3baae6b8b7ff6398d948ca9ab0d8a"
SIGNING=""
if [ -n "${AZURE_TENANT_ID:-}" ] && [ -n "${AZURE_CLIENT_ID:-}" ] && [ -n "${AZURE_CLIENT_SECRET:-}" ]; then
  SIGNING=1
  echo "==> [sign] Microsoft Artifact Signing, ${SIGN_ACCOUNT} / ${SIGN_PROFILE}…"
  KITS="/c/Program Files (x86)/Windows Kits/10/bin"
  SIGNTOOL=""
  for v in $(ls -1 "$KITS" 2>/dev/null | grep -E '^10\.' | sort -V); do
    [ -f "$KITS/$v/x64/signtool.exe" ] && SIGNTOOL="$KITS/$v/x64/signtool.exe"
  done
  [ -n "$SIGNTOOL" ] || { echo "FATAL: no signtool.exe under $KITS (install the Windows SDK)"; exit 1; }
  echo "    signtool: $SIGNTOOL"
  fetch "https://www.nuget.org/api/v2/package/Microsoft.ArtifactSigning.Client/$SIGN_CLIENT_VERSION" "$WORK/sign-client.nupkg"
  [ "$(sha256sum "$WORK/sign-client.nupkg" | cut -c1-64)" = "$SIGN_CLIENT_SHA256" ] \
    || { echo "FATAL: the signing plug-in's checksum doesn't match"; exit 1; }
  unpack "$WORK/sign-client.nupkg" "$WORK/sign-client"
  DLIB="$WORK/sign-client/bin/x64/Azure.CodeSigning.Dlib.dll"
  [ -f "$DLIB" ] || { echo "FATAL: no Azure.CodeSigning.Dlib.dll in the signing plug-in"; exit 1; }
  # Only the build machine's own login (the three AZURE_ values) is tried; the plug-in skips its slower guesses.
  cat > "$WORK/sign-metadata.json" <<META
{
  "Endpoint": "$SIGN_ENDPOINT",
  "CodeSigningAccountName": "$SIGN_ACCOUNT",
  "CertificateProfileName": "$SIGN_PROFILE",
  "CorrelationId": "cassette-windows-${GITHUB_RUN_ID:-local}",
  "ExcludeCredentials": [
    "ManagedIdentityCredential", "WorkloadIdentityCredential", "SharedTokenCacheCredential",
    "VisualStudioCredential", "VisualStudioCodeCredential", "AzureCliCredential",
    "AzurePowerShellCredential", "AzureDeveloperCliCredential", "InteractiveBrowserCredential"
  ]
}
META
  DLIB_W="$(cygpath -w "$DLIB")"
  META_W="$(cygpath -w "$WORK/sign-metadata.json")"
  # Git Bash turns any argument that starts with / into a path (/fd would reach signtool as C:/Program
  # Files/Git/fd), hence MSYS_NO_PATHCONV. Files are passed in Windows form.
  sign() {
    MSYS_NO_PATHCONV=1 "$SIGNTOOL" sign /fd SHA256 /tr "$TIMESTAMP_URL" /td SHA256 /d Cassette \
      /dlib "$DLIB_W" /dmdf "$META_W" "$@"
  }
  signed() { MSYS_NO_PATHCONV=1 "$SIGNTOOL" verify /pa /q "$1" >/dev/null 2>&1; }
  # One signature now, on a throwaway copy of signtool itself: the login, the signer role, the account and the
  # profile name are all proved before anything is built.
  cp "$SIGNTOOL" "$WORK/sign-probe.exe"
  sign "$(cygpath -w "$WORK/sign-probe.exe")" \
    || { echo "FATAL: Microsoft refused to sign (check the app login's secret, its Certificate Profile Signer role, and the account and profile names above)"; exit 1; }
  signed "$(cygpath -w "$WORK/sign-probe.exe")" || { echo "FATAL: the probe was signed but doesn't verify"; exit 1; }
  echo "    signing works"
elif [ "${WINDOWS_SIGNING:-}" = "required" ]; then
  echo "FATAL: WINDOWS_SIGNING=required, but AZURE_TENANT_ID, AZURE_CLIENT_ID or AZURE_CLIENT_SECRET is missing"
  exit 1
else
  flag "unsigned: no signing login (AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET), so Windows will warn on install"
fi

# ─── The player screens ─────────────────────────────────────────────────────────────────────────────────────
# The window's server is built from the public copy of the player screens, never from the website itself
# (board #1207; bundle-macos.sh says why). In Cassette's own repository export/screens.mjs makes the copy:
# with CASSETTE_SCREENS_RELEASE=1 (the workflow's release runs) the public repo's tag v<version>, which must
# have been exported from this very commit; otherwise an export of this folder, for a test build that is never
# published (the installer's seal says which, and the uploader refuses a test build). In the public copy (no
# export/ folder) the copy is this folder itself.
win() { cygpath -w "$1" 2>/dev/null || echo "$1"; }
if [ -f "$EXPORT_DIR/screens.mjs" ]; then
  SCREENS_ROOT="$WORK/screens"
  if [ "${CASSETTE_SCREENS_RELEASE:-}" = 1 ]; then
    node "$(win "$EXPORT_DIR/screens.mjs")" --out "$(win "$SCREENS_ROOT")" --release "$APP_VERSION" --commit "$(git -C "$REPO_ROOT" rev-parse HEAD)"
    SCREENS_FROM="public tag v$APP_VERSION"
  else
    node "$(win "$EXPORT_DIR/screens.mjs")" --out "$(win "$SCREENS_ROOT")"
    SCREENS_FROM="a test export of this folder, not for release"
  fi
  echo "==> [ui] the screens' packages (their own lockfile) and the shared ones…"
  ( cd "$SCREENS_ROOT" && pnpm install --frozen-lockfile --config.node-linker=hoisted --reporter=silent && pnpm --filter "cassette^..." run build )
else
  SCREENS_ROOT="$REPO_ROOT"
  SCREENS_FROM="this public copy"
fi
WEB_DIR="$SCREENS_ROOT/apps/cassette"
STANDALONE="$WEB_DIR/$DISTDIR/standalone"

# ─── The UI server ──────────────────────────────────────────────────────────────────────────────────────────
echo "==> [ui] Next.js standalone, compile-only, no database, from ${SCREENS_FROM}…"
STAND_IN="cassette-build-stand-in-$(date +%s)"
# The window's hub address is set inside Node, never in Git Bash: Git Bash rewrites an environment value that
# looks like a path when it starts a Windows program, so NEXT_PUBLIC_SIDECAR_URL=/sidecar reached Next as a
# Windows folder (the 0.5.57 release run stopped at the hub check below for it). MSYS_NO_PATHCONV is no way
# around it: it also stops the rewrite pnpm's own launcher needs (the 0.5.58 run).
cat > "$WORK/next-build.cjs" <<'JS'
// next build in the current folder, in the mode given, with the window's hub address set here, inside Node.
process.env.NEXT_PUBLIC_SIDECAR_URL = "/sidecar";
const { spawnSync } = require("node:child_process");
const next = require.resolve("next/dist/bin/next", { paths: [process.cwd()] });
const r = spawnSync(process.execPath, [next, "build", `--experimental-build-mode=${process.argv[2]}`], { stdio: "inherit" });
if (r.error) throw r.error;
process.exit(r.status ?? 1);
JS
next_build() {
  ( cd "$WEB_DIR" && env -u DATABASE_URL -u DATABASE_URL_APP -u NEXT_PUBLIC_SIDECAR_URL \
      DESKTOP_BUILD=1 CASSETTE_PLAYER_TOKEN="$STAND_IN" CASSETTE_CLOUD_BASE=http://127.0.0.1:9 \
      node "$(win "$WORK/next-build.cjs")" "$1" )
}
next_build compile
[ -f "$STANDALONE/apps/cassette/server.js" ] || { echo "FATAL: no standalone server.js"; exit 1; }

# Compile-only leaves the window's public settings blank: Next writes window.NEXT_PUBLIC_SIDECAR_URL in their
# place, for a later generate-env step to fill in. Skip that step and the window doesn't know it has a hub, so
# it acts like the website in a browser: play and Next never reach the hub, a second computer is never asked
# whether to bring its music, and the shelf is the cloud's (board card 325, BUG-1298). Fill them in, then hand
# the standalone server the new names of the files that changed. bundle-windows.sh and bundle-linux.sh carry
# this same step.
echo "==> [ui] fill in the window's settings (where its hub is)…"
next_build generate-env
SA_DIST="$STANDALONE/apps/cassette/$DISTDIR"
while IFS= read -r f; do
  if [ -f "$WEB_DIR/$DISTDIR/$f" ]; then cp "$WEB_DIR/$DISTDIR/$f" "$SA_DIST/$f"; fi
done < <(cd "$SA_DIST" && find . -type f)
if grep -rlq 'window\.NEXT_PUBLIC_' "$WEB_DIR/$DISTDIR/static" "$SA_DIST"; then
  echo "FATAL: the window's settings are still blank (window.NEXT_PUBLIC_ in the build)"; exit 1
fi
if ! grep -rlq '"/sidecar"' "$WEB_DIR/$DISTDIR/static"; then
  echo "    what the window's code says about its hub instead:"
  grep -rhoE '.{0,40}sidecar.{0,12}' "$WEB_DIR/$DISTDIR/static" | sort -u | head -5 || true
  echo "FATAL: the window doesn't know where its hub is"; exit 1
fi

echo "==> [ui] copy the server tree (links followed, so the installer carries real files)…"
cp -RL "$STANDALONE" "$RES/server"
rm -rf "$RES/server/apps/cassette/$DISTDIR/static" "$RES/server/apps/cassette/public"
cp -R "$WEB_DIR/$DISTDIR/static" "$RES/server/apps/cassette/$DISTDIR/static"
cp -R "$WEB_DIR/public" "$RES/server/apps/cassette/public"
# No source maps in the app (BUG-1009): a browser source map carries the website's original code. The
# desktop build makes none (next.config.ts); this removes any that slip in.
find "$RES/server/apps/cassette/$DISTDIR" -name '*.map' -delete
# The shipped server's settings: the cloud's address and nothing else (the same rule as bundle-macos.sh).
printf 'CASSETTE_CLOUD_BASE=%s\n' "$CLOUD" > "$RES/server/.env"
if grep -rqF "$STAND_IN" "$RES/server"; then
  echo "FATAL: the build's stand-in token ended up in the server tree"; exit 1
fi
# The tripwire (board #1207): the server may carry the player screens and nothing else. Before the installer,
# so a server that fails never becomes one; the installer is sealed below once it exists.
if [ -f "$EXPORT_DIR/bundle-check.mjs" ]; then
  node "$(win "$EXPORT_DIR/bundle-check.mjs")" --server "$(win "$RES/server")"
fi
# Windows paths stop at 260 characters in many tools, the installer included. Report the longest one under the
# install folder (about 40 characters of C:\Users\<name>\AppData\Local\Cassette\ come before it).
LONGEST="$(cd "$RES" && find . -type f | awk '{ print length($0) }' | sort -n | tail -1)"
echo "    longest path inside the app: $LONGEST characters"
[ "$LONGEST" -lt 200 ] || flag "a file path inside the app is $LONGEST characters; Windows may refuse it"

# ─── The hub ────────────────────────────────────────────────────────────────────────────────────────────────
echo "==> [hub] build the sidecar…"
SIDECAR_VERSION="$(git -C "$NATIVE_DIR/sidecar" rev-parse --short HEAD 2>/dev/null || echo nogit)-win+$(date +%H%M%S)"
( cd "$NATIVE_DIR/sidecar" && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 \
    go build -trimpath -ldflags "-X main.buildVersion=$SIDECAR_VERSION" -o "$RES/cassette-sidecar.exe" . )
for marker in "/api/rip/reset" "/api/sync/pending" "lanTlsPin"; do
  grep -aqF "$marker" "$RES/cassette-sidecar.exe" || { echo "FATAL: the sidecar is missing '$marker' (stale build)"; exit 1; }
done

echo "==> [hub] Navidrome from the fork at ${NAVIDROME_REF:0:12}…"
ND_SRC="$WORK/navidrome"
git init -q "$ND_SRC"
git -C "$ND_SRC" remote add origin "$NAVIDROME_URL"
git -C "$ND_SRC" fetch -q --depth 1 origin "$NAVIDROME_REF"
git -C "$ND_SRC" checkout -q FETCH_HEAD
ND_TAG="$(git -C "$ND_SRC" describe --tags --abbrev=0 2>/dev/null || echo untagged)"
# Its own web pages are left out: nothing reaches them (the hub's gateway passes only /rest/ and /ping), and a
# stale build of them is the one place Last.fm or Deezer names could come back. The embed needs a file there.
[ -f "$ND_SRC/ui/build/.gitkeep" ] || touch "$ND_SRC/ui/build/.gitkeep"
( cd "$ND_SRC" && PATH="$MINGW_BIN:$PATH" CGO_ENABLED=1 CC=gcc GOOS=windows GOARCH=amd64 \
    go build -trimpath -tags=netgo,sqlite_fts5 \
    -ldflags "-X github.com/navidrome/navidrome/consts.gitSha=${NAVIDROME_REF:0:8} -X github.com/navidrome/navidrome/consts.gitTag=${ND_TAG}-cassette" \
    -o "$RES/navidrome.exe" . )
# No Last.fm and no Deezer, ever (CLAUDE.md; Patch 009, BUG-864).
# (grep finds nothing in a clean binary and says so with a failing status, hence the || true.)
BANNED="$( { LC_ALL=C grep -aoiE 'audioscrobbler|last[._-]?fm|deezer|dzcdn' "$RES/navidrome.exe" || true; } | wc -l | tr -d ' ')"
[ "$BANNED" = "0" ] || { echo "FATAL: Navidrome mentions Last.fm or Deezer $BANNED times"; exit 1; }
# A program built with MinGW may need its runtime DLLs: into bin/, which the shell puts first on the hub's PATH.
with_dlls "$RES/navidrome.exe" "$BIN"

# ─── Node for the UI server ─────────────────────────────────────────────────────────────────────────────────
NODE_VERSION="v24.22.2"
echo "==> [ui] Node $NODE_VERSION (official build, checked against Node's published checksum)…"
NODE_ZIP="node-$NODE_VERSION-win-x64.zip"
fetch "https://nodejs.org/dist/$NODE_VERSION/$NODE_ZIP" "$WORK/$NODE_ZIP"
fetch "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" "$WORK/SHASUMS256.txt"
WANT="$(awk -v f="$NODE_ZIP" '$2 == f { print $1 }' "$WORK/SHASUMS256.txt")"
GOT="$(sha256sum "$WORK/$NODE_ZIP" | awk '{ print $1 }')"
[ -n "$WANT" ] && [ "$WANT" = "$GOT" ] || { echo "FATAL: Node checksum mismatch"; exit 1; }
unpack "$WORK/$NODE_ZIP" "$WORK"
cp "$WORK/node-$NODE_VERSION-win-x64/node.exe" "$RES/node.exe"
"$RES/node.exe" --version

# ─── Playback: mpv (your call 3; the first build plays through it) ──────────────────────────────────────────
# zhongfly keeps only recent builds (a pinned one was gone by the first hosted run), so take the newest plain
# x86-64 player and check it against the checksum list published beside it. The build's name and checksum are
# printed for the record.
echo "==> [play] mpv (zhongfly/mpv-winbuild, newest plain x86-64 build)…"
MPV_REL="$(gh api repos/zhongfly/mpv-winbuild/releases/latest --jq '.tag_name' 2>/dev/null | tr -d '\r' || true)"
MPV_NAME="$(gh api repos/zhongfly/mpv-winbuild/releases/latest --jq '.assets[].name' 2>/dev/null | tr -d '\r' \
  | grep -E '^mpv-x86_64-[0-9]{8}-git-[0-9a-f]+\.7z$' | head -1 || true)"
MPV_BASE="https://github.com/zhongfly/mpv-winbuild/releases/download/$MPV_REL"
if [[ "$MPV_REL" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9a-f]+$ ]] && [ -n "$MPV_NAME" ] \
   && fetch "$MPV_BASE/$MPV_NAME" "$WORK/mpv.7z" && fetch "$MPV_BASE/sha256.txt" "$WORK/mpv-sha256.txt" \
   && grep -qiF "$(sha256sum "$WORK/mpv.7z" | cut -c1-64)" "$WORK/mpv-sha256.txt" \
   && unpack "$WORK/mpv.7z" "$WORK/mpv"; then
  echo "    $MPV_NAME (checksum matches the published list)"
  cp "$(find "$WORK/mpv" -name mpv.exe | head -1)" "$BIN/mpv.exe"
  "$BIN/mpv.exe" --no-config --version | head -1 || { echo "FATAL: mpv.exe won't start: no playback in this build"; exit 1; }
  echo "    sha256 $(sha256sum "$BIN/mpv.exe" | cut -c1-64)"
  # The archive holds no licence, so it comes from mpv's own source at the commit this build is of (its name ends
  # git-<commit>): the GPL 2 it is under by default, the LGPL some of it is under, and its Copyright notes.
  MPV_SHA="${MPV_NAME##*-git-}"; MPV_SHA="${MPV_SHA%.7z}"
  mkdir -p "$WORK/mpv-licence"
  for f in LICENSE.GPL LICENSE.LGPL Copyright; do
    fetch "https://raw.githubusercontent.com/mpv-player/mpv/$MPV_SHA/$f" "$WORK/mpv-licence/$f" \
      || { echo "FATAL: mpv's $f at $MPV_SHA couldn't be fetched, so mpv can't ship with its licence"; exit 1; }
  done
  staged "bin/mpv.exe" "mpv" "git-$MPV_SHA" "GPL-2.0-or-later" \
    "$(win "$WORK/mpv-licence/LICENSE.GPL")|$(win "$WORK/mpv-licence/LICENSE.LGPL")|$(win "$WORK/mpv-licence/Copyright")" \
    "https://github.com/mpv-player/mpv/tree/$MPV_SHA, built with the libraries in https://github.com/zhongfly/mpv-winbuild/releases/tag/$MPV_REL"
else
  # Never a flag: an installer without its player plays nothing, and a flag never stopped a build (0.5.62-dev.3's
  # first Windows build, 2026-12-17, shipped without ffmpeg past one).
  echo "FATAL: mpv not staged: no playback in this build"; exit 1
fi

# ─── Transcodes: an LGPL ffmpeg, like the Mac's (BUG-780) ───────────────────────────────────────────────────
echo "==> [hub] ffmpeg (BtbN, LGPL, release 7.1)…"
# A release line, LGPL, not the shared-library build; 7.1 first, else the newest line BtbN still builds.
# BtbN rebuilds its "latest" release every day, and for a few minutes it holds no files (2026-12-17: asked at 13:59:51
# UTC, its files back at 14:04:20). So an empty answer is waited out, up to ten minutes, never taken as "no ffmpeg".
FF_NAME=""
for FF_TRY in $(seq 1 10); do
  FF_NAMES="$(gh api repos/BtbN/FFmpeg-Builds/releases/latest --jq '.assets[].name' 2>/dev/null || true)"
  FF_NAME="$(echo "$FF_NAMES" | grep -E '^ffmpeg-n7\.1-latest-win64-lgpl-7\.1\.zip$' | head -1 || true)"
  [ -n "$FF_NAME" ] || FF_NAME="$(echo "$FF_NAMES" | grep -E '^ffmpeg-n[0-9.]+-latest-win64-lgpl-[0-9.]+\.zip$' | sort -V | tail -1 || true)"
  [ -n "$FF_NAME" ] && break
  [ "$FF_TRY" -lt 10 ] && { echo "    BtbN's latest release lists no Windows LGPL build (it is rebuilt daily): asking again in a minute"; sleep 60; }
done
FF_URL="https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/$FF_NAME"
if [ -n "$FF_NAME" ] && fetch "$FF_URL" "$WORK/ffmpeg.zip" && unpack "$WORK/ffmpeg.zip" "$WORK/ffmpeg"; then
  cp "$(find "$WORK/ffmpeg" -name ffmpeg.exe | head -1)" "$BIN/ffmpeg.exe"
  echo "    $(basename "$FF_URL") sha256 $(sha256sum "$BIN/ffmpeg.exe" | cut -c1-64)"
  # BtbN's LGPL builds are LGPL 3 (their LICENSE.txt), which builds on the GPL 3, so both texts travel: the GPL 3 as
  # FFmpeg's own source carries it (licences/windows/ffmpeg/).
  FF_LIC="$(find "$WORK/ffmpeg" -maxdepth 2 -name LICENSE.txt | head -1)"
  [ -n "$FF_LIC" ] || { echo "FATAL: the ffmpeg zip holds no LICENSE.txt, so ffmpeg can't ship with its licence"; exit 1; }
  FF_VER="$( ("$BIN/ffmpeg.exe" -hide_banner -version 2>/dev/null || true) | awk 'NR == 1 { print $3 }' | tr -d '\r')"
  staged "bin/ffmpeg.exe" "FFmpeg" "${FF_VER:-$FF_NAME}" "LGPL-3.0-or-later" \
    "$(win "$FF_LIC")|$(win "$LICENCES/windows/ffmpeg/COPYING.GPLv3")" \
    "https://github.com/FFmpeg/FFmpeg (version ${FF_VER:-unknown}), built by https://github.com/BtbN/FFmpeg-Builds ($FF_NAME)"
else
  # Never a flag: without ffmpeg Navidrome can't convert formats, and a flag never stopped a build (above).
  echo "FATAL: ffmpeg not staged: Navidrome can't convert formats in this build"; exit 1
fi

# ─── Discs (your call 4): staged when they come, never required ─────────────────────────────────────────────
echo "==> [rip] fpcalc, flac, cd-paranoia, cd-info…"
if fetch "https://github.com/acoustid/chromaprint/releases/download/v1.5.1/chromaprint-fpcalc-1.5.1-windows-x86_64.zip" "$WORK/fpcalc.zip" \
   && unpack "$WORK/fpcalc.zip" "$WORK/fpcalc"; then
  cp "$(find "$WORK/fpcalc" -name fpcalc.exe | head -1)" "$BIN/fpcalc.exe"
  # The zip holds only the program; Chromaprint's licence at v1.5.1 is carried (licences/windows/README.md).
  staged "bin/fpcalc.exe" "Chromaprint (fpcalc)" "1.5.1" "MIT AND LGPL-2.1-or-later" \
    "$(win "$LICENCES/windows/chromaprint/LICENSE.md")|$(win "$LICENCES/windows/chromaprint/COPYING.LGPLv2.1")" \
    "https://github.com/acoustid/chromaprint/releases/tag/v1.5.1"
else
  flag "fpcalc not staged"
fi
for tool in flac cd-paranoia cd-info; do
  src="$MINGW_BIN/$tool.exe"
  if [ -f "$src" ]; then
    cp "$src" "$BIN/"
    with_dlls "$src" "$BIN"
  else
    flag "$tool not staged: ripping off in this build"
  fi
done

# ─── The hub's settings ─────────────────────────────────────────────────────────────────────────────────────
echo "==> [hub] cassette.env…"
# %VAR% folders are resolved on the person's own computer at launch (lib.rs expand_windows_env_tokens). The hub's
# data goes in the local app data (never the roaming profile: a music library's database must not follow a
# roaming account around). The music folder matches the Mac's place, Music\Cassette.
cat > "$RES/cassette.env" <<'ENV'
# Generated by bundle-windows.sh. Local settings only: no password, no secret. Each install mints its own
# Navidrome admin in its data folder (sidecar admin_setup.go).
ND_MUSICFOLDER=%USERPROFILE%\Music\Cassette
ND_DATAFOLDER=%LOCALAPPDATA%\Cassette Player
# Navidrome listens on this computer only, on 4534; the hub answers the phones on the Wi-Fi at 4533, encrypted
# (sidecar lan-tls.go, BUG-870).
ND_PORT=4534
CASSETTE_LAN_PORT=4533
ND_DEFAULTTHEME=Cassette
ND_SCANNER_SCHEDULE=1h
ND_SESSIONTIMEOUT=24h
ND_LOGLEVEL=info
ND_AGENTS=
ND_ENABLEEXTERNALSERVICES=false
ND_ENABLEINSIGHTSCOLLECTOR=false
CASSETTE_API_BASE=https://www.cassette.digital
NAVIDROME_BASE_URL=http://127.0.0.1:4534
NAVIDROME_ADMIN_USER=cassette
SIDECAR_DATA_DIR=%LOCALAPPDATA%\Cassette Player
SIDECAR_MUSIC_DIR=%USERPROFILE%\Music\Cassette
SIDECAR_PORT=5173
ACOUSTID_API_KEY=
GNUDB_HOST=
GNUDB_CLIENT_NAME=
GNUDB_CONTACT_EMAIL=
ENV
mkdir -p "$RES/certs" && : > "$RES/certs/.keep"

# ─── The licences of what the app carries (BUG-1415) ────────────────────────────────────────────────────────
# Help > Open-Source Licenses opens <install folder>/Licenses (lib.rs). The same collect-notices.py as the Mac's,
# for Windows: Cassette and Navidrome with where their exact source is, Node from the very zip, every npm package,
# Go module and Rust crate as built for Windows, every face, and every program in the app with whose it is (the
# staged list above, and MSYS2's own records for MinGW's). It stops on anything it can't license, and the check
# after it holds the folder to every program and face in the app, before an installer can be made.
echo "==> [legal] Licenses folder: every program, module and face the app carries, with its licence…"
# The shell's crates for Windows, so the listing below reads them offline as the Mac's does.
cargo fetch --locked --target x86_64-pc-windows-msvc --manifest-path "$(win "$DESKTOP_DIR/src-tauri/Cargo.toml")" \
  || { echo "FATAL: couldn't fetch the shell's crates to list their licences"; exit 1; }
python "$(win "$DESKTOP_DIR/scripts/collect-notices.py")" --platform windows --out "$(win "$RES/Licenses")" \
  --package "$(win "$RES")" --staged "$(win "$STAGED")" --msys2-root "$(win "$MSYS2_ROOT")" \
  --navidrome "$(win "$ND_SRC")" --navidrome-url "$NAVIDROME_URL" \
  --node-archive "$(win "$WORK/$NODE_ZIP")" --node-version "$NODE_VERSION" \
  --server "$(win "$RES/server")" --sidecar "$(win "$NATIVE_DIR/sidecar")" \
  --npm-install "$(win "$SCREENS_ROOT/node_modules")" --npm-install "$(win "$WEB_DIR/node_modules")" \
  --cargo "$(win "$DESKTOP_DIR/src-tauri/Cargo.toml")" \
  --faces "$(win "$WEB_DIR/src/fonts")" --font-list "$(win "$WEB_DIR/assets/cover-fonts/fonts.json")" \
  --cassette-url "$CASSETTE_URL" --cassette-version "$APP_VERSION" --cassette-licence "$(win "$NATIVE_DIR/LICENSE")" \
  || { echo "FATAL: couldn't write the Licenses folder"; exit 1; }
python "$(win "$DESKTOP_DIR/scripts/check-licences.py")" "$(win "$RES")" \
  || { echo "FATAL: the Licenses folder leaves something in the app without its licence"; exit 1; }

# ─── Signing what the app carries ───────────────────────────────────────────────────────────────────────────
# Every program in resources-win. One its own publisher already signed (Node) keeps that signature; the rest (the
# Go builds, MinGW's DLLs, mpv, ffmpeg, the disc tools, any native module in the UI server) get ours. Tauri would
# sign the .exe and .dll ones itself, one call each, but not a native module (.node), which is a DLL that Windows
# checks all the same; signing them all here, many per call, covers both.
TAURI_ARGS=()
if [ -n "$SIGNING" ]; then
  echo "==> [sign] the programs inside the app…"
  TO_SIGN=()
  KEPT=0
  while IFS= read -r -d '' f; do
    w="$(cygpath -w "$f")"
    if signed "$w"; then KEPT=$((KEPT + 1)); else TO_SIGN+=("$w"); fi
  done < <(find "$RES" -type f \( -iname '*.exe' -o -iname '*.dll' -o -iname '*.node' \) -print0)
  echo "    ${#TO_SIGN[@]} to sign, $KEPT already signed by their own publisher"
  for ((i = 0; i < ${#TO_SIGN[@]}; i += 20)); do
    sign "${TO_SIGN[@]:i:20}" || { echo "FATAL: signing the app's programs failed"; exit 1; }
  done
  # Tauri signs the rest with the same command: the app itself, the installer's plug-ins, the uninstaller, and
  # the installer. Written by Node so the paths need no quoting by hand.
  SIGN_CONF="$WORK/tauri.sign.json"
  MSYS_NO_PATHCONV=1 SIGNTOOL_W="$(cygpath -w "$SIGNTOOL")" DLIB_W="$DLIB_W" META_W="$META_W" TS="$TIMESTAMP_URL" \
    OUT="$(cygpath -w "$SIGN_CONF")" node -e '
      const e = process.env;
      const args = ["sign", "/fd", "SHA256", "/tr", e.TS, "/td", "SHA256", "/d", "Cassette",
        "/dlib", e.DLIB_W, "/dmdf", e.META_W, "%1"];
      const conf = { bundle: { windows: { signCommand: { cmd: e.SIGNTOOL_W, args } } } };
      require("fs").writeFileSync(e.OUT, JSON.stringify(conf, null, 2));
    '
  # The forward-slash form: pnpm 9 hands script arguments to a shell inside double quotes.
  TAURI_ARGS=(--config "$(cygpath -m "$SIGN_CONF")")
fi

# ─── The shell and the installer ────────────────────────────────────────────────────────────────────────────
echo "==> [shell] Tauri build (NSIS installer; tauri.windows.conf.json merges in by itself)…"
pnpm -C "$DESKTOP_DIR" install --ignore-workspace --frozen-lockfile
pnpm -C "$DESKTOP_DIR" tauri build "${TAURI_ARGS[@]}"

SETUP="$(ls "$DESKTOP_DIR"/src-tauri/target/release/bundle/nsis/*-setup.exe | head -1)"
if [ -n "$SIGNING" ]; then
  signed "$(cygpath -w "$SETUP")" || { echo "FATAL: the installer came out unsigned"; exit 1; }
  echo "==> [sign] the installer is signed (the workflow checks every program inside it)"
fi
# The seal beside the installer: its server passed the check above, and where its screens came from. The
# uploader (publish-desktop-release.mts) refuses an installer without a seal naming it, or from a test export.
if [ -f "$EXPORT_DIR/bundle-check.mjs" ]; then
  node "$(win "$EXPORT_DIR/bundle-check.mjs")" --seal "$(win "$SETUP")" --from "$SCREENS_FROM"
fi

echo "==> Built:"
ls -la "$DESKTOP_DIR/src-tauri/target/release/bundle/nsis/"
if [ "${#FLAGS[@]}" -gt 0 ]; then
  echo "==== ${#FLAGS[@]} flag(s) ===="
  printf ' - %s\n' "${FLAGS[@]}"
fi
