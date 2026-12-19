#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

echo "1/4 Building single-file HTML..."
npm run build

echo "2/4 Copying single-file HTML into iOS bundle..."
mkdir -p ios/VM7VoiceMachine/web
cp dist/index.html ios/VM7VoiceMachine/web/index.html

echo "3/4 Compiling unsigned arm64 iOS app with Xcode..."
BUILD_DIR="$ROOT_DIR/ios/build/Release-iphoneos"
rm -rf "$BUILD_DIR" "$ROOT_DIR/ios/build/ipa-staging" "$ROOT_DIR/VM-7-VoiceMachine.ipa"

DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild \
  -project ios/VM7VoiceMachine.xcodeproj \
  -scheme VM7VoiceMachine \
  -configuration Release \
  -sdk iphoneos \
  -arch arm64 \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGN_IDENTITY="" \
  CONFIGURATION_BUILD_DIR="$BUILD_DIR" \
  build

echo "4/4 Packaging unsigned .ipa for self-signing..."
mkdir -p ios/build/ipa-staging/Payload
cp -R "$BUILD_DIR/VM7VoiceMachine.app" ios/build/ipa-staging/Payload/
(
  cd ios/build/ipa-staging
  zip -qry "$ROOT_DIR/VM-7-VoiceMachine.ipa" Payload
)

ls -lh "$ROOT_DIR/VM-7-VoiceMachine.ipa"
