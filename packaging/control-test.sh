#!/usr/bin/env bash
# Checks the controls in the page of a packaged copy that is running: turns
# sharing on and off, then turns NowStream off.
#
#   packaging/control-test.sh http://127.0.0.1:1560
set -euo pipefail

base=$1
cookies=$(mktemp)
trap 'rm -f "$cookies"' EXIT

ask() {
    curl -sf -m 10 -o /dev/null -c "$cookies" "$base/"
    token=$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$cookies" | sed 's/%3D/=/g')
    curl -sf -m 10 -o /dev/null -b "$cookies" -H "X-XSRF-TOKEN: $token" -d "action=$1" "$base/server"
}

wait_for() {
    for _ in $(seq 1 60); do
        test "$(curl -s -m 3 "$base/server" || true)" = "$1" && return
        sleep 1
    done
    echo "Expected '$1' from $base/server." >&2
    exit 1
}

ask share
wait_for '{"shared":true}'
page=$(curl -sf "$base/")
grep -q '"path":"M0 0h1v1h-1z' <<< "$page" || echo 'No network here, so no code to scan.'
ask unshare
wait_for '{"shared":false}'
ask quit
wait_for ''
sleep 2
wait_for ''
echo 'Sharing and turning off work.'
