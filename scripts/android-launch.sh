#!/usr/bin/env bash
# Exercise the actual signed preview on a clean Android virtual device.
set -euo pipefail
apk=$1
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
image='system-images;android-35;default;x86_64'
export ANDROID_USER_HOME="$HOME/.android"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
sudo chown "$(id -u)" /dev/kvm
"$tools/sdkmanager" emulator platform-tools "$image"
echo no | "$tools/avdmanager" create avd --force -n ludex -k "$image" -d pixel_6
# Some SDK tools follow XDG paths even when the emulator uses ~/.android.
if [[ ! -f "$ANDROID_AVD_HOME/ludex.ini" ]]; then
  ini=$(find "$HOME" -name ludex.ini -print -quit)
  test -n "$ini"
  export ANDROID_AVD_HOME="${ini%/*}"
fi
emulator -list-avds | grep -Fx ludex
emulator -avd ludex -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader > "$RUNNER_TEMP/emulator.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for _ in {1..120}; do
  if ! kill -0 "$pid"; then tail -60 "$RUNNER_TEMP/emulator.log"; exit 1; fi
  if adb shell getprop sys.boot_completed 2>/dev/null | grep -q 1; then break; fi
  sleep 2
done
adb shell getprop sys.boot_completed | grep -q 1
adb shell wm dismiss-keyguard
adb shell input keyevent 82
adb install -t "$apk"
adb shell am start -W -n com.ludex.app/.MainActivity
for _ in {1..15}; do
  sleep 2
  if adb shell uiautomator dump /sdcard/window.xml >/dev/null &&
    adb exec-out cat /sdcard/window.xml > "$RUNNER_TEMP/window.xml" &&
    grep -Eq 'Search your journal|Search previews|Show covers' "$RUNNER_TEMP/window.xml" &&
    grep -q 'Luna' "$RUNNER_TEMP/window.xml"; then
    sleep 3
    adb shell pidof com.ludex.app
    adb exec-out screencap -p > library.png
    echo "Library and Luna controls are accessible."
    exit 0
  fi
done
adb exec-out screencap -p > library.png || true
adb logcat -b crash -d | tail -60
echo "::error::The APK did not reach the Library screen."
exit 1
