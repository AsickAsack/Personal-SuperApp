#!/bin/sh
# 사용: ANDROID_HOME=<SDK 폴더> e2e/fake-card/build.sh <나올 apk>
set -e
here=$(cd "$(dirname "$0")" && pwd)
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
platform=$(ls -d "$ANDROID_HOME"/platforms/android-[0-9]* | sort -V | tail -1)/android.jar
tmp=$(mktemp -d)
"$tools/aapt2" link -o "$tmp/app.apk" --manifest "$here/AndroidManifest.xml" -I "$platform"
javac -encoding UTF-8 -nowarn -source 8 -target 8 -cp "$platform" -d "$tmp" "$here/Main.java"
"$tools/d8" --min-api 26 --lib "$platform" --output "$tmp" "$tmp/dovle/fakecard/Main.class"
(cd "$tmp" && zip -q app.apk classes.dex)
"$tools/zipalign" -f 4 "$tmp/app.apk" "$tmp/aligned.apk"
keytool -genkeypair -keystore "$tmp/key.jks" -storepass testtest -alias test -keyalg RSA -validity 30 -dname CN=test
"$tools/apksigner" sign --ks "$tmp/key.jks" --ks-pass pass:testtest --out "$1" "$tmp/aligned.apk"
rm -rf "$tmp"
