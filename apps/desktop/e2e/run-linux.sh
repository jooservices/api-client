#!/bin/sh
# Runs a command under a virtual display with an unlocked keyring, so that the OS keychain (Electron safeStorage)
# works on a Linux machine without a desktop session. Without gnome-keyring the command still runs, but the tests
# of "Stay signed in" are skipped (or fail when E2E_REQUIRE_KEYCHAIN=1).
if command -v gnome-keyring-daemon >/dev/null 2>&1; then
  echo '' | gnome-keyring-daemon --unlock --components=secrets >/dev/null 2>&1
  export XDG_CURRENT_DESKTOP=GNOME
fi
exec xvfb-run -a "$@"
