#!/usr/bin/env bash
# Builds NowStream.apk with the tools in the Android SDK; one small Java file
# does not need Gradle.
#
#   packaging/android/build.sh <version> <output.apk>
#
# Signs with the key in ANDROID_KEYSTORE (password in ANDROID_KEYSTORE_PASSWORD).
# Without one it makes a throwaway key, and Android then asks people to
# uninstall the old version before they can install the next.
set -euo pipefail

version=$1
out=$(realpath -m "$2")
here=$(cd "$(dirname "$0")" && pwd)
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
platform=$(ls -d "$ANDROID_HOME"/platforms/android-[0-9]* | sort -V | tail -1)/android.jar
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

IFS=.- read -r major minor patch _ <<< "$version"
code=$((10#$major * 10000 + 10#$minor * 100 + 10#$patch))
test "$code" -gt 0 || code=1

cp -R "$here/res" "$work/res"
mkdir -p "$work/res/mipmap-xxxhdpi"
cp "$here/../../public/icons/icon-192.png" "$work/res/mipmap-xxxhdpi/icon.png"
cp "$here/../../public/icons/icon-maskable-512.png" "$work/res/mipmap-xxxhdpi/icon_foreground.png"

"$tools/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$here/AndroidManifest.xml" --java "$work/gen" \
    --min-sdk-version 24 --target-sdk-version 34 --version-code "$code" --version-name "$version" \
    -o "$work/app.apk" "$work/res.zip"
javac -Xlint:-options --release 11 -cp "$platform" -d "$work/classes" "$here"/src/app/nowstream/*.java
"$tools/d8" --release --min-api 24 --lib "$platform" --output "$work" $(find "$work/classes" -name '*.class')
(cd "$work" && zip -qj app.apk classes.dex)
"$tools/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"

if [ -n "${ANDROID_KEYSTORE:-}" ]; then
    keystore=$ANDROID_KEYSTORE
else
    keystore=$work/throwaway.jks
    ANDROID_KEYSTORE_PASSWORD=$(head -c 24 /dev/urandom | base64)
    export ANDROID_KEYSTORE_PASSWORD
    keytool -genkeypair -keystore "$keystore" -storepass:env ANDROID_KEYSTORE_PASSWORD -alias nowstream \
        -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=NowStream'
fi

"$tools/apksigner" sign --ks "$keystore" --ks-pass env:ANDROID_KEYSTORE_PASSWORD --out "$out" "$work/aligned.apk"
"$tools/apksigner" verify --print-certs "$out"
