#!/usr/bin/env bash
#
# The first-build proof for Linux that can be had without a person (linux-desktop.yml runs it after the build):
# install the .deb the way Ubuntu does, start the app on a screen with a session bus and a keyring like a desktop
# gives it, and check every part answers; quit it with its own Quit key and check nothing is left running and
# every port is free; start it again and end it the hard way, as a crash would, and check the same; then the
# AppImage, run where it was downloaded, with no install. Pictures of the screen go into the proof folder.
#
# Signing in through a browser, a song through speakers, a disc and the phones need a real Linux computer.
#
# Needs: Ubuntu with sudo, Xvfb, dbus-x11, gnome-keyring, xdotool, ImageMagick (import), tesseract-ocr, curl.
# Usage:  smoke-linux.sh <Cassette_x.y.z_amd64.deb> <Cassette_x.y.z_amd64.AppImage> <proof folder>
set -uo pipefail

DEB="$(realpath "$1")"
APPIMAGE="$(realpath "$2")"
PROOF="$(mkdir -p "$3" && realpath "$3")"
BAD=()
bad() { BAD+=("$1"); echo "FAIL: $1"; }

PORTS=(41730 5173 4534 4533)
declare -A PART=([41730]="the window's server" [5173]="the hub" [4534]="Navidrome" [4533]="the phones' gateway")
open_port() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
# Anything of Cassette's still running: the shell, or a part it started (from the .deb's folder or the AppImage's).
leftovers() { ps -eo pid=,args= | grep -E '(/usr/lib/Cassette/|/tmp/\.mount_Casset|/tmp/appimage_extracted_|cassette-desktop|cassette-sidecar|/navidrome( |$))' | grep -v -E 'grep|smoke-linux' || true; }

# ─── A desktop session: a screen, a session bus, a keyring (what Ubuntu's own desktop gives every app) ──────
# A Steam Deck's screen, 1280 by 800: the smallest a tester has, so the window must open inside it.
SCREEN_W=1280; SCREEN_H=800
export DISPLAY=:99
Xvfb :99 -screen 0 "${SCREEN_W}x${SCREEN_H}x24" >/dev/null 2>&1 &
XVFB=$!
sleep 2
eval "$(dbus-launch --sh-syntax)"
eval "$(printf 'smoke' | gnome-keyring-daemon --unlock --components=secrets)" || true
# The accessibility bus a desktop session already runs. Without it every GTK window's first start in the session
# waits on it (about 20 seconds blank on a bare test screen), which no person's desktop does.
if [ -x /usr/libexec/at-spi-bus-launcher ]; then /usr/libexec/at-spi-bus-launcher --launch-immediately >/dev/null 2>&1 & fi
export GNOME_KEYRING_CONTROL SSH_AUTH_SOCK 2>/dev/null || true

# start_and_check <label> <command...>: start the app, wait for every part, check each answers, take a picture.
APP_PID=""
start_and_check() {
  local label="$1"; shift
  "$@" >"$PROOF/$label-stdout.log" 2>&1 &
  APP_PID=$!
  echo "started $label (pid $APP_PID): $*"
  local up=() deadline=$((SECONDS + 240))
  while [ $SECONDS -lt $deadline ] && [ ${#up[@]} -lt ${#PORTS[@]} ]; do
    for p in "${PORTS[@]}"; do
      [[ " ${up[*]} " == *" $p "* ]] && continue
      if open_port "$p"; then up+=("$p"); echo "  up: $p, ${PART[$p]}"; fi
    done
    sleep 2
  done
  for p in "${PORTS[@]}"; do [[ " ${up[*]} " == *" $p "* ]] || bad "$label: ${PART[$p]} never opened port $p"; done
  local url code
  for url in "http://127.0.0.1:41730/desktop/connect" "http://127.0.0.1:5173/status.json" "http://127.0.0.1:4534/ping" "https://127.0.0.1:4533/ping"; do
    code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 20 "$url")"
    echo "  $url -> $code"
    [ "$code" = 200 ] || bad "$label: $url answered $code"
  done
  hub_tools_run "$label"
  # The window: a picture of the screen every few seconds until it shows the sign-in screen (desktop/connect), which
  # it only does once the window's server is Cassette's own, for at most 45 seconds. The last picture is kept.
  local win
  win="$(xdotool search --name '^Cassette$' 2>/dev/null | head -1)"
  if [ -n "$win" ]; then
    echo "  the window is up"
    window_fits "$label" "$win"
  else
    bad "$label: no window named Cassette"
  fi
  local shown="" waited
  for waited in 5 10 15 20 25 30 35 40 45; do
    sleep 5
    import -window root "$PROOF/$label-screen.png" 2>/dev/null || continue
    # (the headline's condensed capitals read poorly; the line under it reads cleanly)
    if tesseract "$PROOF/$label-screen.png" - 2>/dev/null | tr '\n' ' ' | grep -qi 'opens signed in'; then shown=$waited; break; fi
  done
  if [ -n "$shown" ]; then
    echo "  the window shows the sign-in screen (within ${shown}s of every part answering)"
  else
    bad "$label: the window isn't on the sign-in screen after 45s ($label-screen.png)"
  fi
  # The top-bar icon: the .deb depends on its library, so it must come up there; an AppImage on a newer system may
  # not load it, and then runs without it (closing the window quits).
  if grep -q 'no icon in the top bar' "$HOME/.local/state/Cassette/Logs/cassette-shell.log" 2>/dev/null; then
    case "$label" in deb*) bad "$label: the top-bar icon didn't come up" ;; *) echo "  (no top-bar icon here: closing the window quits)" ;; esac
  else
    echo "  the top-bar icon came up"
  fi
  if grep -h 'is held by' "$HOME/.local/state/Cassette/Logs/cassette-shell.log" 2>/dev/null | grep -q .; then
    bad "$label: the shell says another program holds one of its ports:"
    grep -h 'is held by' "$HOME/.local/state/Cassette/Logs/cassette-shell.log" | tail -3
  fi
}

# window_fits <label> <window>: the whole window is on the screen (a 1200x820 window on an 800-high screen isn't).
window_fits() {
  local label="$1" win="$2" X Y WIDTH HEIGHT SCREEN
  eval "$(xdotool getwindowgeometry --shell "$win" 2>/dev/null)"
  echo "  the window: ${WIDTH}x${HEIGHT} at ${X},${Y} on a ${SCREEN_W}x${SCREEN_H} screen"
  if [ "${X:-0}" -lt 0 ] || [ "${Y:-0}" -lt 0 ] || [ $(( ${X:-0} + ${WIDTH:-0} )) -gt "$SCREEN_W" ] || [ $(( ${Y:-0} + ${HEIGHT:-0} )) -gt "$SCREEN_H" ]; then
    bad "$label: the window doesn't fit on a ${SCREEN_W}x${SCREEN_H} screen (${WIDTH}x${HEIGHT} at ${X},${Y})"
  fi
}

# smallest_window <label>: shrunk to its minimum (900x600, the same as the Mac's), the sign-in screen still reads.
smallest_window() {
  local label="$1" win
  win="$(xdotool search --name '^Cassette$' 2>/dev/null | head -1)"
  [ -n "$win" ] || { bad "$label: no window to shrink"; return; }
  # The minimum exactly: on a desktop its window manager holds the window there; a bare test screen has none.
  xdotool windowsize "$win" 900 600 2>/dev/null
  sleep 4
  local X Y WIDTH HEIGHT SCREEN
  eval "$(xdotool getwindowgeometry --shell "$win" 2>/dev/null)"
  echo "  the smallest window: ${WIDTH}x${HEIGHT}"
  import -window root "$PROOF/$label-screen.png" 2>/dev/null
  if tesseract "$PROOF/$label-screen.png" - 2>/dev/null | tr '\n' ' ' | grep -qi 'opens signed in'; then
    echo "  the sign-in screen still reads at the smallest size"
  else
    bad "$label: the sign-in screen doesn't read at the smallest size ($label-screen.png)"
  fi
}

# hub_tools_run <label>: the programs the hub plays and converts with start from the hub's own environment (its PATH,
# and whatever the app's launcher set, which an AppImage's can leak into a system program): mpv plays a short tone
# to no speakers, ffmpeg converts it.
TONE="$PROOF/../tone.flac"
hub_tools_run() {
  local label="$1" pid tool
  pid="$(ps -eo pid=,comm= | awk '$2 ~ /^cassette-sideca/ { print $1; exit }')"
  [ -n "$pid" ] || { bad "$label: no hub process to read"; return; }
  local hubenv=()
  mapfile -d '' hubenv < "/proc/$pid/environ"
  [ -f "$TONE" ] || ffmpeg -hide_banner -loglevel error -f lavfi -i sine=frequency=440:duration=2 -y "$TONE"
  for tool in mpv ffmpeg flac cd-paranoia cd-info fpcalc; do
    echo "  the hub finds $tool at $(env -i "${hubenv[@]}" sh -c "command -v $tool" || echo NOTHING)"
  done
  env -i "${hubenv[@]}" mpv --no-config --ao=null --vo=null --really-quiet "$TONE" >"$PROOF/$label-mpv.log" 2>&1 \
    && echo "  mpv played the tone from the hub's environment" || bad "$label: mpv wouldn't play from the hub's environment ($label-mpv.log)"
  env -i "${hubenv[@]}" ffmpeg -hide_banner -loglevel error -i "$TONE" -f mp3 -y /dev/null >"$PROOF/$label-ffmpeg.log" 2>&1 \
    && echo "  ffmpeg converted it from the hub's environment" || bad "$label: ffmpeg failed from the hub's environment ($label-ffmpeg.log)"
}

# ended_cleanly <label> <seconds>: within that time, every port is free and nothing of Cassette's is running.
ended_cleanly() {
  local label="$1" wait="$2" p left
  local deadline=$((SECONDS + wait))
  while [ $SECONDS -lt $deadline ]; do
    left="$(leftovers)"
    local held=0
    for p in "${PORTS[@]}"; do open_port "$p" && held=1; done
    [ -z "$left" ] && [ $held = 0 ] && { echo "  $label: everything ended, every port free"; return; }
    sleep 1
  done
  for p in "${PORTS[@]}"; do open_port "$p" && bad "$label: port $p (${PART[$p]}) still held"; done
  left="$(leftovers)"
  [ -z "$left" ] || { bad "$label: still running after the app ended"; echo "$left"; }
  # leave nothing behind for the next check
  pkill -KILL -f '/usr/lib/Cassette/' 2>/dev/null; pkill -KILL -f '/tmp/\.mount_Casset' 2>/dev/null; sleep 2
}

# quit_with_its_key <label>: Ctrl+Q, the menu's own Quit (lib.rs menu_bar), which ends in RunEvent::Exit.
quit_with_its_key() {
  local label="$1" win
  win="$(xdotool search --name '^Cassette$' 2>/dev/null | head -1)"
  if [ -n "$win" ]; then
    xdotool windowfocus --sync "$win" 2>/dev/null || true
    xdotool key --clearmodifiers ctrl+q
  else
    bad "$label: no window to quit"
  fi
  for _ in $(seq 1 30); do kill -0 "$APP_PID" 2>/dev/null || break; sleep 1; done
  if kill -0 "$APP_PID" 2>/dev/null; then
    bad "$label: Ctrl+Q didn't quit the app"
    kill -TERM "$APP_PID" 2>/dev/null
  fi
  ended_cleanly "$label" 20
}

# Ubuntu's desktop makes ~/Music at first login, and the hub only makes its own folder inside one that exists
# (a guard for a drive that isn't plugged in).
mkdir -p "$HOME/Music"
# A fresh shell log per check, so one run's complaint isn't read as the next one's.
rm -f "$HOME/.local/state/Cassette/Logs/cassette-shell.log"

# ─── The .deb ───────────────────────────────────────────────────────────────────────────────────────────────
echo "==> Install the .deb (its packages come from Ubuntu)"
sudo apt-get install -y --reinstall "$DEB" >"$PROOF/deb-install.log" 2>&1 || bad "the .deb didn't install (deb-install.log)"
grep -E '^(Setting up|Unpacking) ' "$PROOF/deb-install.log" | sed 's/^/  /' | head -40
command -v cassette-desktop >/dev/null || bad "the .deb put no cassette-desktop on the PATH"
[ -f /usr/share/applications/Cassette.desktop ] && echo "  menu entry: /usr/share/applications/Cassette.desktop" || bad "the .deb has no menu entry"
for tool in mpv ffmpeg flac cd-paranoia cd-info fpcalc; do command -v "$tool" >/dev/null || bad "$tool isn't installed with the .deb"; done

start_and_check deb cassette-desktop
smallest_window deb-smallest
quit_with_its_key deb-quit
rm -f "$HOME/.local/state/Cassette/Logs/cassette-shell.log"
start_and_check deb-again cassette-desktop
echo "==> End it the hard way, as a crash would"
kill -KILL "$APP_PID"
ended_cleanly deb-crash 15

# ─── The AppImage: no install, run where it was downloaded ──────────────────────────────────────────────────
echo "==> The AppImage"
APPRUN="$PROOF/../Cassette.AppImage"
cp "$APPIMAGE" "$APPRUN" && chmod +x "$APPRUN"
# An AppImage mounts itself with FUSE, which every desktop Linux has; a build machine may not.
if [ ! -e /dev/fuse ]; then echo "  (no FUSE on this machine: the AppImage unpacks itself instead)"; export APPIMAGE_EXTRACT_AND_RUN=1; fi
rm -f "$HOME/.local/state/Cassette/Logs/cassette-shell.log"
start_and_check appimage "$APPRUN"
quit_with_its_key appimage-quit

# ─── What the app wrote, and where ──────────────────────────────────────────────────────────────────────────
echo "==> Where it keeps things"
for d in "$HOME/.local/state/Cassette/Logs" "$HOME/.local/share/Cassette Player" "$HOME/Music/Cassette"; do
  [ -d "$d" ] && echo "  $d" || bad "no $d"
done
cp -R "$HOME/.local/state/Cassette/Logs" "$PROOF/logs" 2>/dev/null || true
cp -R "$HOME/.local/share/Cassette Player/"*.log "$PROOF/logs/" 2>/dev/null || true

kill "$XVFB" 2>/dev/null
if [ ${#BAD[@]} -gt 0 ]; then
  echo "==== ${#BAD[@]} failure(s) ===="
  printf ' - %s\n' "${BAD[@]}"
  exit 1
fi
echo "every part answered, Quit and a crash both ended everything, and the AppImage ran without an install"
