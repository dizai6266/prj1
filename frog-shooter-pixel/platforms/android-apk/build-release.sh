#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/Users/dizai/Library/Android/sdk}"

ROOT="/Users/dizai/Documents/prj1/frog-shooter-pixel"
cd "$ROOT"

npm run build:web

ANDROID_PUBLIC="$ROOT/platforms/android-apk/android/app/src/main/assets/public"
rm -rf "$ANDROID_PUBLIC"/*
cp -R "$ROOT/dist/web/"* "$ANDROID_PUBLIC"/

cd "$ROOT/platforms/android-apk/android"
./gradlew clean assembleRelease --quiet

APK_REL="app/build/outputs/apk/release/app-release.apk"
"$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --verbose "$APK_REL" | head -n 6

PKG_VER="$(node -p "require('$ROOT/package.json').version")"
OUT_NAME="${1:-鼠鼠开炮-v${PKG_VER}.apk}"
cp "$APK_REL" "/Users/dizai/Documents/prj1/$OUT_NAME"
cp "$APK_REL" "$ROOT/releases/$OUT_NAME"
ls -lh "/Users/dizai/Documents/prj1/$OUT_NAME"
