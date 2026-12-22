#!/usr/bin/env bash
# Assembles the part of a release that is the same on every system: the Laravel
# app with production dependencies. Run `npm run build:client` first.
#
#   packaging/build-app.sh <version> <empty output directory>
set -euo pipefail

version=$1
out=$2
root=$(cd "$(dirname "$0")/.." && pwd)

test -f "$root/public/build/manifest.json" || { echo 'Run "npm run build:client" first.' >&2; exit 1; }
mkdir -p "$out"
test -z "$(ls -A "$out")" || { echo "$out is not empty." >&2; exit 1; }

cd "$root"
cp -R app config patches public routes artisan composer.json composer.lock patches.lock.json ontology.yaml Caddyfile LICENSE "$out/"
mkdir -p "$out/bootstrap/cache" "$out/database" "$out/resources" "$out/storage"
cp bootstrap/*.php "$out/bootstrap/"
cp -R database/migrations database/factories database/seeders "$out/database/"
cp -R resources/views "$out/resources/"
rm -f "$out/public/hot"
cp packaging/app.env "$out/.env"
echo "NOWSTREAM_VERSION=$version" >> "$out/.env"

cd "$out"
# Scripts are skipped because they prepare a development checkout. Extensions
# are not checked because the app runs on the PHP bundled with FrankenPHP, not on
# the one building it.
composer install --no-dev --no-scripts --no-interaction --no-progress --prefer-dist --classmap-authoritative \
    --ignore-platform-req='ext-*'
# Never used by NowStream, and thousands of small files make the first start slow:
# Amazon S3 storage and the translations of dates into other languages.
find vendor/aws/aws-sdk-php/src -mindepth 1 ! -name functions.php -delete
find vendor/nesbot/carbon/src/Carbon/Lang -name '*.php' ! -name 'en*.php' -delete
curl -fsSL https://curl.se/ca/cacert.pem -o cacert.pem
curl -fsSL https://curl.se/ca/cacert.pem.sha256 | sha256sum -c -
