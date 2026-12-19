#!/usr/bin/env bash
#
# Build the Cassette desktop app for Linux (x86_64 or ARM, whichever machine runs it): a .deb for Ubuntu and Debian,
# an .rpm for Fedora, and an AppImage from the same
# files for any other Linux. The Linux twin of bundle-windows.sh, run on Ubuntu 22.04 (.github/workflows/
# linux-desktop.yml): the oldest system it supports, because a build only runs on systems at least as new as the
# one it was made on.
#
# Built from source or fetched from its own publisher at a pinned version, never taken from the building
# computer: the UI server (Next.js standalone), the hub (Go), Navidrome from our fork (never the stock download,
# so no Last.fm or Deezer), and an official Node.
#
# What it doesn't carry, unlike the Mac and Windows apps: mpv, ffmpeg and the disc tools (cd-paranoia, cd-info,
# flac, fpcalc). On Linux they come from the system's own packages, which the .deb depends on, so they always
# match the system's libraries; a copy built on Ubuntu 22.04 would refuse to start on a newer Ubuntu whose
# libraries have moved on. The hub finds them on the PATH. The AppImage uses them when they are installed.
#
# What it never carries: a database address, an auth secret, a signing key. The UI is built in Next's
# compile-only mode, so no page is drawn from the database at build time (BUG-593); a stand-in token puts the
# build in token mode and never leaves this machine (checked below).
#
# Needs: Ubuntu 22.04 with Tauri's Linux packages (linux-desktop.yml installs them), pnpm, Node 22+, Go, Rust, gcc
# (Navidrome's database driver is C). NAVIDROME_REF is the fork commit to build (the release pins it).
#
# Usage:  NAVIDROME_REF=<sha> ./scripts/bundle-linux.sh
set -euo pipefail

: "${NAVIDROME_REF:?set NAVIDROME_REF to the fork commit to build}"
NAVIDROME_URL="https://github.com/cassettedigital/cassette-navidrome"
CASSETTE_URL="https://github.com/cassettedigital/cassette-computer"
CLOUD="https://www.cassette.digital"

DESKTOP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REPO_ROOT="$(cd "$DESKTOP_DIR/../../.." && pwd)"
NATIVE_DIR="$REPO_ROOT/apps/cassette-player"
EXPORT_DIR="$NATIVE_DIR/export"
DISTDIR=".next-desktop"
APP_VERSION="$(node -p 'require(process.argv[1]).version' "$DESKTOP_DIR/src-tauri/tauri.conf.json")"

# A dev build (docs/DESKTOP_DEV_CHANNEL.md) is never a release: its number has no public tag, and its seal must say
# it is a test build, so only the dev channel's publish (--dev) ever takes it.
case "$APP_VERSION" in
  *-dev.*)
    if [ "${CASSETTE_SCREENS_RELEASE:-}" = 1 ]; then
      echo "FATAL: $APP_VERSION is a dev build; run it with release off (the workflow's dev_version input)"
      exit 1
    fi ;;
esac
RES="$DESKTOP_DIR/src-tauri/resources-linux"
BIN="$RES/bin"
BUNDLE="$DESKTOP_DIR/src-tauri/target/release/bundle"
WORK="${RUNNER_TEMP:-$DESKTOP_DIR/.bundle-linux}/linux-build"

[ "$(uname -s)" = Linux ] || { echo "FATAL: build the Linux app on Linux"; exit 1; }
# Both are handed out (the founder, 2026-12-18, on Fedora Asahi on an M1 MacBook): x86_64 for Intel and AMD computers,
# ARM (aarch64) for ARM ones, such as an Apple silicon Mac running Asahi Linux, a Raspberry Pi or a Linux virtual
# machine on a Mac. Every program is linked at 64K pages, so the ARM build also loads on Asahi's 16K-page kernel.
case "$(uname -m)" in
  x86_64) GOARCH=amd64; NODE_ARCH=x64 ;;
  aarch64) GOARCH=arm64; NODE_ARCH=arm64 ;;
  *) echo "FATAL: no Linux build for $(uname -m)"; exit 1 ;;
esac

# A missing optional part is a flag, not a failed build.
FLAGS=()
flag() { FLAGS+=("$1"); echo "FLAG: $1"; }
fetch() { curl -fsSL --retry 3 --max-time 600 -o "$2" "$1"; }

rm -rf "$RES" "$WORK" "$BUNDLE"   # the whole bundle folder: the AppImage is made from a staging copy that outlives a run
mkdir -p "$RES" "$BIN" "$WORK"

# ─── The player screens ─────────────────────────────────────────────────────────────────────────────────────
# The window's server is built from the public copy of the player screens, never from the website itself
# (board #1207; bundle-macos.sh says why). With CASSETTE_SCREENS_RELEASE=1 (the workflow's release runs) the
# public repo's tag v<version>, which must have been exported from this very commit; otherwise an export of this
# folder, for a test build that is never published (the packages' seals say which, and the uploader refuses a
# test build). In the public copy (no export/ folder) the copy is this folder itself.
if [ -f "$EXPORT_DIR/screens.mjs" ]; then
  SCREENS_ROOT="$WORK/screens"
  if [ "${CASSETTE_SCREENS_RELEASE:-}" = 1 ]; then
    node "$EXPORT_DIR/screens.mjs" --out "$SCREENS_ROOT" --release "$APP_VERSION" --commit "$(git -C "$REPO_ROOT" rev-parse HEAD)"
    SCREENS_FROM="public tag v$APP_VERSION"
  else
    node "$EXPORT_DIR/screens.mjs" --out "$SCREENS_ROOT"
    SCREENS_FROM="a test export of this folder, not for release"
  fi
  echo "==> [ui] the screens' packages (their own lockfile, flat) and the shared ones…"
  # Flat, as on Windows: the server tree is copied with its links followed, and pnpm's linked layout would copy
  # each package once for every package that uses it.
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
( cd "$WEB_DIR" && env -u DATABASE_URL -u DATABASE_URL_APP \
    DESKTOP_BUILD=1 NEXT_PUBLIC_SIDECAR_URL=/sidecar \
    CASSETTE_PLAYER_TOKEN="$STAND_IN" CASSETTE_CLOUD_BASE=http://127.0.0.1:9 \
    pnpm exec next build --experimental-build-mode=compile )
[ -f "$STANDALONE/apps/cassette/server.js" ] || { echo "FATAL: no standalone server.js"; exit 1; }

# Compile-only leaves the window's public settings blank: Next writes window.NEXT_PUBLIC_SIDECAR_URL in their
# place, for a later generate-env step to fill in. Skip that step and the window doesn't know it has a hub, so
# it acts like the website in a browser: play and Next never reach the hub, a second computer is never asked
# whether to bring its music, and the shelf is the cloud's (board card 325, BUG-1298). Fill them in, then hand
# the standalone server the new names of the files that changed. bundle-windows.sh and bundle-linux.sh carry
# this same step.
echo "==> [ui] fill in the window's settings (where its hub is)…"
( cd "$WEB_DIR" && env -u DATABASE_URL -u DATABASE_URL_APP \
    DESKTOP_BUILD=1 NEXT_PUBLIC_SIDECAR_URL=/sidecar \
    CASSETTE_PLAYER_TOKEN="$STAND_IN" CASSETTE_CLOUD_BASE=http://127.0.0.1:9 \
    pnpm exec next build --experimental-build-mode=generate-env )
SA_DIST="$STANDALONE/apps/cassette/$DISTDIR"
while IFS= read -r f; do
  if [ -f "$WEB_DIR/$DISTDIR/$f" ]; then cp "$WEB_DIR/$DISTDIR/$f" "$SA_DIST/$f"; fi
done < <(cd "$SA_DIST" && find . -type f)
if grep -rlq 'window\.NEXT_PUBLIC_' "$WEB_DIR/$DISTDIR/static" "$SA_DIST"; then
  echo "FATAL: the window's settings are still blank (window.NEXT_PUBLIC_ in the build)"; exit 1
fi
grep -rlq '"/sidecar"' "$WEB_DIR/$DISTDIR/static" || { echo "FATAL: the window doesn't know where its hub is"; exit 1; }

echo "==> [ui] copy the server tree (links followed, so the packages carry real files)…"
cp -RL "$STANDALONE" "$RES/server"
rm -rf "$RES/server/apps/cassette/$DISTDIR/static" "$RES/server/apps/cassette/public"
cp -R "$WEB_DIR/$DISTDIR/static" "$RES/server/apps/cassette/$DISTDIR/static"
cp -R "$WEB_DIR/public" "$RES/server/apps/cassette/public"
# No source maps in the app (BUG-1009): a browser source map carries the website's original code.
find "$RES/server/apps/cassette/$DISTDIR" -name '*.map' -delete
# The image library ships a copy for musl Linux (Alpine) beside the one for glibc (Ubuntu, Debian, Fedora); nothing
# here runs on musl, and the AppImage maker refuses a library whose C library it can't find.
find "$RES/server" -depth -type d -name '*linuxmusl*' -exec rm -rf {} +
# The shipped server's settings: the cloud's address and nothing else (the same rule as bundle-macos.sh).
printf 'CASSETTE_CLOUD_BASE=%s\n' "$CLOUD" > "$RES/server/.env"
if grep -rqF "$STAND_IN" "$RES/server"; then
  echo "FATAL: the build's stand-in token ended up in the server tree"; exit 1
fi
# The tripwire (board #1207): the server may carry the player screens and nothing else. Before the packages, so a
# server that fails never becomes one; the packages are sealed below once they exist.
if [ -f "$EXPORT_DIR/bundle-check.mjs" ]; then
  node "$EXPORT_DIR/bundle-check.mjs" --server "$RES/server"
fi

# ─── The hub ────────────────────────────────────────────────────────────────────────────────────────────────
echo "==> [hub] build the sidecar…"
SIDECAR_VERSION="$(git -C "$NATIVE_DIR/sidecar" rev-parse --short HEAD 2>/dev/null || echo nogit)-linux+$(date +%H%M%S)"
( cd "$NATIVE_DIR/sidecar" && GOOS=linux GOARCH=$GOARCH CGO_ENABLED=0 \
    go build -trimpath -ldflags "-X main.buildVersion=$SIDECAR_VERSION" -o "$RES/cassette-sidecar" . )
for marker in "/api/rip/reset" "/api/sync/pending" "lanTlsPin"; do
  grep -aqF "$marker" "$RES/cassette-sidecar" || { echo "FATAL: the sidecar is missing '$marker' (stale build)"; exit 1; }
done

echo "==> [hub] Navidrome from the fork at ${NAVIDROME_REF:0:12}…"
ND_SRC="$WORK/navidrome"
git init -q "$ND_SRC"
git -C "$ND_SRC" remote add origin "$NAVIDROME_URL"
git -C "$ND_SRC" fetch -q --depth 1 origin "$NAVIDROME_REF"
git -C "$ND_SRC" checkout -q FETCH_HEAD
ND_COMMIT="$(git -C "$ND_SRC" rev-parse HEAD)"
ND_TAG="$(git -C "$ND_SRC" describe --tags --abbrev=0 2>/dev/null || echo untagged)"
# Its own web pages are left out: nothing reaches them (the hub's gateway passes only /rest/ and /ping), and a
# stale build of them is the one place Last.fm or Deezer names could come back. The embed needs a file there.
[ -f "$ND_SRC/ui/build/.gitkeep" ] || touch "$ND_SRC/ui/build/.gitkeep"
( cd "$ND_SRC" && CGO_ENABLED=1 CC=gcc GOOS=linux GOARCH=$GOARCH \
    go build -trimpath -tags=netgo,sqlite_fts5 \
    -ldflags "-X github.com/navidrome/navidrome/consts.gitSha=${ND_COMMIT:0:8} -X github.com/navidrome/navidrome/consts.gitTag=${ND_TAG}-cassette" \
    -o "$RES/navidrome" . )
# No Last.fm and no Deezer, ever (CLAUDE.md; Patch 009, BUG-864).
# (grep finds nothing in a clean binary and says so with a failing status, hence the || true.)
BANNED="$( { LC_ALL=C grep -aoiE 'audioscrobbler|last[._-]?fm|deezer|dzcdn' "$RES/navidrome" || true; } | wc -l | tr -d ' ')"
[ "$BANNED" = "0" ] || { echo "FATAL: Navidrome mentions Last.fm or Deezer $BANNED times"; exit 1; }
# Built with cgo, so it needs the system's C library and nothing else (checked, so a new dependency can't slip in
# and stop it starting on someone's computer).
EXTRA_LIBS="$(ldd "$RES/navidrome" | awk '{ print $1 }' | grep -vE '^(linux-vdso\.so|/lib(64)?/ld-linux[-a-z0-9_]*\.so|libc\.so|libm\.so|libpthread\.so|libdl\.so|libresolv\.so|librt\.so)' || true)"
[ -z "$EXTRA_LIBS" ] || { echo "FATAL: Navidrome needs libraries a Linux computer may not have: $EXTRA_LIBS"; exit 1; }

# ─── Node for the UI server ─────────────────────────────────────────────────────────────────────────────────
NODE_VERSION="v24.22.2"
echo "==> [ui] Node $NODE_VERSION (official build, checked against Node's published checksum)…"
NODE_TAR="node-$NODE_VERSION-linux-$NODE_ARCH.tar.xz"
fetch "https://nodejs.org/dist/$NODE_VERSION/$NODE_TAR" "$WORK/$NODE_TAR"
fetch "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" "$WORK/SHASUMS256.txt"
WANT="$(awk -v f="$NODE_TAR" '$2 == f { print $1 }' "$WORK/SHASUMS256.txt")"
GOT="$(sha256sum "$WORK/$NODE_TAR" | awk '{ print $1 }')"
[ -n "$WANT" ] && [ "$WANT" = "$GOT" ] || { echo "FATAL: Node checksum mismatch"; exit 1; }
tar -xJf "$WORK/$NODE_TAR" -C "$WORK"
cp "$WORK/node-$NODE_VERSION-linux-$NODE_ARCH/bin/node" "$RES/node"
chmod 755 "$RES/node"
"$RES/node" --version

# ─── Playback, transcodes, discs: the system's own ──────────────────────────────────────────────────────────
# bin/ stays (the shell puts it first on the hub's PATH, and the packaging needs the folder), but empty: mpv,
# ffmpeg, flac, cd-paranoia, cd-info and fpcalc are the system's (the .deb's Depends, tauri.linux.conf.json).
: > "$BIN/.keep"

# ─── The hub's settings ─────────────────────────────────────────────────────────────────────────────────────
echo "==> [hub] cassette.env…"
# $HOME folders are resolved on the person's own computer at launch (lib.rs expand_posix_env_tokens): this
# builder's home is never theirs. The hub's data goes where Linux keeps an app's data (~/.local/share); the music
# folder matches the Mac's and Windows' place, Music/Cassette, with Music in the person's language ($XDG_MUSIC_DIR,
# which lib.rs reads from their user-dirs.dirs: ~/Musik on a German desktop; ~/Music where none is named, BUG-1270).
cat > "$RES/cassette.env" <<'ENV'
# Generated by bundle-linux.sh. Local settings only: no password, no secret. Each install mints its own
# Navidrome admin in its data folder (sidecar admin_setup.go).
ND_MUSICFOLDER=$XDG_MUSIC_DIR/Cassette
ND_DATAFOLDER=$HOME/.local/share/Cassette Player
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
SIDECAR_DATA_DIR=$HOME/.local/share/Cassette Player
SIDECAR_MUSIC_DIR=$XDG_MUSIC_DIR/Cassette
SIDECAR_PORT=5173
ACOUSTID_API_KEY=
GNUDB_HOST=
GNUDB_CLIENT_NAME=
GNUDB_CONTACT_EMAIL=
ENV
mkdir -p "$RES/certs" && : > "$RES/certs/.keep"

# ─── The licences of what the app carries ───────────────────────────────────────────────────────────────────
# Help > Open-Source Licenses opens this folder. Navidrome is GPL-3 and the app itself is GPL-3, so each says
# where its exact source is. The tools the system provides carry their own licences in /usr/share/doc.
echo "==> [legal] Licenses…"
LIC="$RES/Licenses"
mkdir -p "$LIC/navidrome" "$LIC/node" "$LIC/cassette"
cp "$ND_SRC/LICENSE" "$LIC/navidrome/LICENSE"
printf 'Navidrome, built from %s at commit %s (%s).\nSource: %s/tree/%s\n' \
  "$NAVIDROME_URL" "$ND_COMMIT" "$ND_TAG" "$NAVIDROME_URL" "$ND_COMMIT" > "$LIC/navidrome/SOURCE.txt"
cp "$WORK/node-$NODE_VERSION-linux-$NODE_ARCH/LICENSE" "$LIC/node/LICENSE"
cp "$NATIVE_DIR/LICENSE" "$LIC/cassette/LICENSE"
printf 'Cassette %s. Source: %s/tree/v%s\n' "$APP_VERSION" "$CASSETTE_URL" "$APP_VERSION" > "$LIC/cassette/SOURCE.txt"
cat > "$LIC/README.txt" <<README
Cassette for Linux includes open-source software.

  cassette/   Cassette's own licence (GPL-3.0) and where this release's source is
  navidrome/  Navidrome's licence (GPL-3.0) and the exact commit it was built from
  node/       Node.js's licence

mpv, FFmpeg, FLAC, Chromaprint (fpcalc) and libcdio (cd-paranoia, cd-info) are not part of this download:
they come from your system's own packages, and their licences are in /usr/share/doc.
README

# ─── The shell and the packages ─────────────────────────────────────────────────────────────────────────────
# tauri.linux.conf.json carries its own copy of the window (a list replaces the shared one when the configs merge),
# opened hidden so the shell can size it to the screen first (lib.rs fit_window_to_screen). It must stay the shared
# window in every other way.
node -e '
  const [a, b] = process.argv.slice(1).map((f) => require(f).app.windows[0]);
  for (const k of ["titleBarStyle", "hiddenTitle", "trafficLightPosition"]) delete a[k];
  delete b.visible;
  if (JSON.stringify(a, Object.keys(a).sort()) !== JSON.stringify(b, Object.keys(b).sort())) {
    console.error("FATAL: the window in tauri.linux.conf.json no longer matches tauri.conf.json\n" + JSON.stringify({ shared: a, linux: b }));
    process.exit(1);
  }
' "$DESKTOP_DIR/src-tauri/tauri.conf.json" "$DESKTOP_DIR/src-tauri/tauri.linux.conf.json"

echo "==> [shell] Tauri build (.deb, .rpm and AppImage; tauri.linux.conf.json merges in by itself)…"
pnpm -C "$DESKTOP_DIR" install --ignore-workspace --frozen-lockfile
# linuxdeploy (the AppImage maker) is an AppImage itself; extracting it needs no FUSE on the build machine.
# A dev build (x.y.z-dev.N, docs/DESKTOP_DEV_CHANNEL.md) makes no .rpm: Fedora's version field takes no dash.
BUNDLES=(); case "$APP_VERSION" in *-*) BUNDLES=(--bundles deb,appimage) ;; esac
APPIMAGE_EXTRACT_AND_RUN=1 NO_STRIP=true pnpm -C "$DESKTOP_DIR" tauri build "${BUNDLES[@]}"

DEB="$(ls "$BUNDLE"/deb/*.deb | head -1)"
RPM="$(ls "$BUNDLE"/rpm/*.rpm 2>/dev/null | head -1 || true)"
APPIMAGE="$(ls "$BUNDLE"/appimage/*.AppImage | head -1)"
[ -f "$DEB" ] || { echo "FATAL: no .deb"; exit 1; }
[ -f "$RPM" ] || [ "${#BUNDLES[@]}" -gt 0 ] || { echo "FATAL: no .rpm"; exit 1; }
[ -f "$APPIMAGE" ] || { echo "FATAL: no AppImage"; exit 1; }

# What the .deb asks the system for, and what it carries (for the record).
echo "==> The .deb:"
dpkg-deb --field "$DEB" Package Version Architecture Depends Recommends
dpkg-deb --contents "$DEB" | awk '{ print $6 }' | grep -E '^\./usr/(bin|share/applications)/|/(node|navidrome|cassette-sidecar|cassette\.env)$' || true

# What the .rpm asks Fedora for: the tools by path, so Fedora's own ffmpeg-free and RPM Fusion's ffmpeg both answer.
echo "==> The .rpm:"
if [ ! -f "$RPM" ]; then echo "(none: a dev build)"; elif command -v rpm >/dev/null; then rpm -qpR "$RPM" | grep -v '^rpmlib('; else echo "(rpm isn't installed here to read it)"; fi

# On ARM, every program the app runs must be laid out for pages of at least 16K, so it loads on a kernel with bigger
# pages than 4K (Asahi Linux on an Apple silicon Mac runs 16K; ARM's linkers lay out for 64K). A program aligned at 4K
# would refuse to start there. An x86_64 computer's pages are always 4K and its programs are laid out at 4K (0.5.62-
# dev.3's four were, read 2026-12-18), so there the alignment is only written down. The smallest LOAD alignment is the
# one that counts: sorted by value, not as text.
echo "==> Page alignment of the programs:"
for f in "$DESKTOP_DIR/src-tauri/target/release/cassette-desktop" "$RES/node" "$RES/navidrome" "$RES/cassette-sidecar"; do
  [ -f "$f" ] && file "$f" | grep -q ELF || continue
  align="$(readelf -lW "$f" | awk '/LOAD/ { print $NF }' | while read -r a; do echo $((a)); done | sort -n | head -1)"
  echo "  $(basename "$f"): $align"
  if [ "$(uname -m)" = aarch64 ] && [ "$align" -lt 16384 ]; then
    echo "FATAL: $(basename "$f") is aligned at $align bytes, under Asahi's 16K pages"; exit 1
  fi
done

# The seals beside the packages: their server passed the check above, and where its screens came from. The
# uploader (publish-linux-download.mts) refuses a package without a seal naming it, or from a test export.
if [ -f "$EXPORT_DIR/bundle-check.mjs" ]; then
  node "$EXPORT_DIR/bundle-check.mjs" --seal "$DEB" --from "$SCREENS_FROM"
  [ -f "$RPM" ] && node "$EXPORT_DIR/bundle-check.mjs" --seal "$RPM" --from "$SCREENS_FROM"
  node "$EXPORT_DIR/bundle-check.mjs" --seal "$APPIMAGE" --from "$SCREENS_FROM"
fi

echo "==> Built:"
ls -la "$BUNDLE/deb/" "$BUNDLE/appimage/"; [ -d "$BUNDLE/rpm" ] && ls -la "$BUNDLE/rpm/"
if [ "${#FLAGS[@]}" -gt 0 ]; then
  echo "==== ${#FLAGS[@]} flag(s) ===="
  printf ' - %s\n' "${FLAGS[@]}"
fi
