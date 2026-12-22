#!/usr/bin/env bash
# Installs a built NowStream.exe, uses it in its window and removes
# it again. It replaces a NowStream installed on this computer, so it is meant
# for the release workflow.
#
#   packaging/windows/try.sh NowStream-Windows-x64.exe <empty folder> [port]
set -euo pipefail

exe=$1
# With a space, as in the folder of a Windows user called John Smith.
home="$(cygpath -w "$2")\\now stream"
folder="$(cygpath -u "$home")"
port=${3:-1560}
base=http://127.0.0.1:$port
packaging=$(cd "$(dirname "$0")/.." && pwd)
key='HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\NowStream'
shortcut="$(cygpath -u "$APPDATA")/Microsoft/Windows/Start Menu/Programs/NowStream.lnk"

trap 'code=$?; test "$code" = 0 || cat "$folder/launcher.log" 2>/dev/null || true; exit "$code"' EXIT

"$exe" --quiet --home "$home" --port "$port"
test -f "$folder/NowStream.exe"
test -f "$shortcut"
MSYS_NO_PATHCONV=1 reg query "$key" /v UninstallString > /dev/null
echo 'Installed.'

"$folder/NowStream.exe" --home "$home" --port "$port" &
bash "$packaging/smoke-test.sh" "$base"

if MSYS_NO_PATHCONV=1 reg query 'HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' /v pv > /dev/null 2>&1; then
    for attempt in $(seq 1 30); do
        test -d "$folder/window/EBWebView" && break
        test "$attempt" -lt 30 || { echo 'The window did not open.' >&2; exit 1; }
        sleep 1
    done
    if grep -q 'Using the browser' "$folder/launcher.log" 2>/dev/null; then exit 1; fi
    echo 'The window opened.'
else
    echo 'No WebView2 here, so the window was not tried.'
fi

bash "$packaging/control-test.sh" "$base"
wait

"$folder/NowStream.exe" --uninstall --quiet --home "$home" --port "$port"
sleep 6
test ! -e "$folder/NowStream.exe"
test ! -e "$shortcut"
test -z "$(find "$folder" -maxdepth 1 -name 'app-*')"
test -s "$folder/data/nowstream.sqlite"
if MSYS_NO_PATHCONV=1 reg query "$key" > /dev/null 2>&1; then echo 'Still listed as installed.' >&2; exit 1; fi
echo 'Removed, with the channels kept.'
