#!/usr/bin/env bash
# Installs the app in a running emulator and connects it to a server on the host,
# which an emulator reaches at 10.0.2.2. Leaves screenshots behind.
set -euo pipefail

adb install "$1"
adb shell am start -W -n app.nowstream/.MainActivity
sleep 5
adb exec-out screencap -p > android-1-setup.png

# From "Find my computer", down to the address box.
adb shell input keyevent KEYCODE_DPAD_DOWN
adb shell input text 10.0.2.2
adb shell input keyevent KEYCODE_ENTER
sleep 20
adb exec-out screencap -p > android-2-guide.png

adb shell uiautomator dump /sdcard/screen.xml > /dev/null
adb shell cat /sdcard/screen.xml > screen.xml
grep -q 'All channels' screen.xml || { echo 'The guide did not appear.' >&2; adb logcat -d | tail -100 >&2; exit 1; }
