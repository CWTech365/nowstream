#!/usr/bin/env bash
# Checks that a packaged copy starts, imports a playlist over https, and serves
# the guide.
#
#   packaging/smoke-test.sh http://127.0.0.1:1560
set -euo pipefail

base=$1
cookies=$(mktemp)
trap 'rm -f "$cookies"' EXIT

for attempt in $(seq 1 180); do
    curl -sf -m 3 -o /dev/null "$base/up" && break
    test "$attempt" -lt 180 || { echo 'NowStream did not start.' >&2; exit 1; }
    sleep 1
done

page=$(curl -sf -c "$cookies" "$base/")
grep -q '"component":"player"' <<< "$page"
script=$(grep -o '/build/assets/app-[^"]*\.js' <<< "$page" | head -1)
curl -sf -o /dev/null "$base$script"

token=$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$cookies" | sed 's/%3D/=/g')
curl -sf -o /dev/null -b "$cookies" -c "$cookies" -H "X-XSRF-TOKEN: $token" \
    --data-urlencode 'url=https://iptv-org.github.io/iptv/index.m3u' "$base/playlists"

total=$(curl -sf "$base/guide" | sed 's/{"total":\([0-9]*\).*/\1/')
echo "$total channels"

if [ "$total" -lt 1000 ]; then
    curl -s -b "$cookies" "$base/" | grep -o '"errors":{[^}]*}' >&2 || true
    exit 1
fi
