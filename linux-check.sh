#!/usr/bin/env bash
# Smoke test of the AppImage, run in a fedora:latest container:
#   bash linux-check.sh <folder holding Citadelle-*.AppImage>
# Starts the app under X11, checks its windows, clicks through the overlay and opens it with its hotkey, then starts it
# again under Wayland alone. Only the X11 run decides the exit code.
set -uo pipefail

WAIT=30

# Id of the visible window with exactly this title.
window() {
  xwininfo -root -tree 2>/dev/null | grep -F "\"$1\":" | awk '{print $1}' | while read -r id; do
    if xwininfo -id "$id" 2>/dev/null | grep -q 'Map State: IsViewable'; then
      echo "$id"
      break
    fi
  done
}

geometry() {
  xwininfo -id "$1" 2>/dev/null | awk '/Absolute upper-left X/ {x=$NF} /Absolute upper-left Y/ {y=$NF} /Width:/ {w=$NF} /Height:/ {h=$NF} END {print x, y, w, h}'
}

# Switching the overlay between click-through and interactive has crashed the app before, hence the click and the hotkey.
windows() {
  local pid=$1 hub overlay
  if ! command -v xwininfo >/dev/null; then
    echo "::warning::xwininfo is missing: windows not checked"
    return 0
  fi
  echo "--- windows"
  xwininfo -root -tree 2>/dev/null | grep -i citadel
  # The title follows the language of the session.
  hub=$(window "Citadel MFD")
  [ -n "$hub" ] || hub=$(window "Citadelle MFD")
  overlay=$(window "Citadelle overlay")
  if [ -z "$hub" ]; then
    echo "::error::The main window is not shown"
    return 1
  fi
  echo "main window: $(geometry "$hub")"
  if [ -z "$overlay" ]; then
    echo "::error::The overlay is not shown"
    return 1
  fi
  read -r x y w h <<<"$(geometry "$overlay")"
  echo "overlay: $x $y $w $h"
  if command -v xdotool >/dev/null; then
    xdotool mousemove $((x + w / 2)) $((y + h / 2)) mousedown 1 sleep 0.2 mouseup 1
    sleep 3
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "::error::The app died on a click through the overlay"
      return 1
    fi
    xdotool keydown alt+shift+c sleep 0.3 keyup alt+shift+c
    sleep 5
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "::error::The app died when the overlay opened (Alt+Shift+C)"
      return 1
    fi
    echo "click and hotkey: still running"
  fi
  return 0
}

run() {
  local label=$1 app=$2 home
  home=$(mktemp -d)
  # The overlay is off on a fresh install.
  mkdir -p "$home/.config/com.citadelsc.compagnon"
  echo '{"screens":[{"id":"overlay","kind":"overlay","shown":true}]}' >"$home/.config/com.citadelsc.compagnon/settings.json"
  echo "::group::$label"
  HOME=$home APPIMAGE_EXTRACT_AND_RUN=1 NO_CLEANUP=1 "$app" >"/tmp/$label.out" 2>&1 &
  local pid=$! ok=1
  sleep "$WAIT"
  if kill -0 "$pid" 2>/dev/null; then
    echo "$label: still running after $WAIT s"
    ok=0
    if [ "$label" = x11 ]; then
      windows "$pid" || ok=1
    fi
    kill "$pid" 2>/dev/null
  else
    wait "$pid"
    echo "$label: STOPPED before $WAIT s (code $?)"
  fi
  echo "--- app output"
  cat "/tmp/$label.out"
  echo "--- citadelle.log"
  cat "$home/.local/share/citadelle.log" 2>/dev/null || echo "(no log)"
  echo "::endgroup::"
  return $ok
}

if [ "${1:-}" = "--run" ]; then
  run "$2" "$3"
  exit $?
fi

dir=${1:?"folder of the AppImage"}
app=$(ls "$dir"/Citadelle-*.AppImage | head -1)
chmod +x "$app"
app=$(realpath "$app")
echo "AppImage : $app"

# What a Fedora desktop already has, plus a virtual X11 display and Weston.
dnf -y -q install xorg-x11-server-Xvfb xorg-x11-xauth mesa-dri-drivers mesa-libEGL mesa-libGL libglvnd-egl \
  dejavu-sans-fonts dbus-daemon procps-ng weston which >/dev/null
# Optional: without them the windows are not checked.
dnf -y -q install xwininfo xdotool >/dev/null || echo "::warning::xwininfo or xdotool not found"
cat /etc/os-release | grep PRETTY_NAME

status=0
dbus-run-session -- xvfb-run -a -s "-screen 0 1920x1080x24" bash "$0" --run x11 "$app" || status=1

export XDG_RUNTIME_DIR=$(mktemp -d)
chmod 700 "$XDG_RUNTIME_DIR"
weston --backend=headless --socket=wayland-check >/tmp/weston.log 2>&1 &
sleep 3
env -u DISPLAY WAYLAND_DISPLAY=wayland-check dbus-run-session -- bash "$0" --run wayland "$app" \
  || echo "::warning::The app does not survive under Wayland alone (desktops with XWayland are fine)"

exit $status
