#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="$ROOT_DIR/build"
DERIVED_DIR="$BUILD_DIR/DerivedData"
PAYLOAD_DIR="$BUILD_DIR/Payload"
VERSION="$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$ROOT_DIR/ISolutionGlass/Info.plist")"
IPA_PATH="$BUILD_DIR/ISolutionGlass-v${VERSION}.ipa"

export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
XCODEBUILD="/Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild"

mkdir -p /tmp/clang-module-cache

rm -rf "$PAYLOAD_DIR" "$BUILD_DIR"/ISolutionGlass*.ipa

"$XCODEBUILD" \
  -project "$ROOT_DIR/ISolutionGlass.xcodeproj" \
  -scheme ISolutionGlass \
  -sdk iphoneos \
  -configuration Release \
  -derivedDataPath "$DERIVED_DIR" \
  ARCHS=arm64 \
  ONLY_ACTIVE_ARCH=NO \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  CLANG_MODULE_CACHE_PATH=/tmp/clang-module-cache \
  OTHER_SWIFT_FLAGS="-Xfrontend -disable-sandbox" \
  clean build

APP_PATH="$DERIVED_DIR/Build/Products/Release-iphoneos/ISolutionGlass.app"
if [[ ! -d "$APP_PATH" ]]; then
  echo "Error: built app not found at $APP_PATH" >&2
  exit 1
fi

mkdir -p "$PAYLOAD_DIR"
cp -R "$APP_PATH" "$PAYLOAD_DIR/ISolutionGlass.app"

(cd "$BUILD_DIR" && /usr/bin/zip -qry "$IPA_PATH" Payload)
rm -rf "$PAYLOAD_DIR"

echo "Built unsigned IPA at: $IPA_PATH"
