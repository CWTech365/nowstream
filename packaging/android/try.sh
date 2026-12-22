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

# A web view may only describe its contents after something has asked for them, so
# the first answers can be empty.
for attempt in $(seq 1 10); do
    adb shell uiautomator dump /sdcard/screen.xml || true
    adb exec-out cat /sdcard/screen.xml > screen.xml || true
    grep -q 'All channels' screen.xml && break

    if [ "$attempt" -eq 10 ]; then
        echo 'The guide did not appear. The screen holds:' >&2
        grep -oE '(class|text|content-desc)="[^"]+"' screen.xml | sort | uniq -c >&2 || true
        adb logcat -d | grep -iE 'nowstream|chromium|AndroidRuntime' | tail -40 >&2 || true
        exit 1
    fi

    sleep 3
done

# Open the first channel. Whether it is on air is not up to us, so this is only
# a picture to look at.
adb shell input tap 540 1210
sleep 20
adb exec-out screencap -p > android-3-channel.png
adb shell pidof app.nowstream > /dev/null || { echo 'The app stopped.' >&2; exit 1; }
