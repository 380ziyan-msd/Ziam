#!/bin/bash
# Builds Ziam.app (Apple Silicon + Intel) and dist/Ziam-mac.zip
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
VERSION="$(grep -o "VERSION = '[0-9.]*'" js/app.js | grep -o "[0-9.]*[0-9]")"
OUT="$ROOT/dist"; APP="$OUT/Ziam.app"; TMP="$OUT/tmp"
rm -rf "$APP" "$TMP" "$OUT/Ziam-mac.zip"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web" "$TMP"

echo "• compiling (arm64 + x86_64)"
for arch in arm64 x86_64; do
  swiftc -Ounchecked -target "$arch-apple-macos14.0" -framework AppKit -framework WebKit -framework CoreAudio -framework AudioToolbox mac/main.swift mac/fx.swift mac/fxdsp.swift -o "$TMP/Ziam-$arch"
done
lipo -create "$TMP/Ziam-arm64" "$TMP/Ziam-x86_64" -output "$APP/Contents/MacOS/Ziam"

echo "• icon"
ICONSET="$TMP/Ziam.iconset"; mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s icons/icon-1024.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) icons/icon-1024.png --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/Ziam.icns"

echo "• offline copy of the app"
cp -R index.html manifest.webmanifest css js icons "$APP/Contents/Resources/web/"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Ziam</string>
  <key>CFBundleDisplayName</key><string>Ziam</string>
  <key>CFBundleIdentifier</key><string>io.github.ziam-player</string>
  <key>CFBundleExecutable</key><string>Ziam</string>
  <key>CFBundleIconFile</key><string>Ziam</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.music</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAudioCaptureUsageDescription</key><string>Ziam reshapes the sound of its own songs (bass, equalizer, boost, effects). It never records other apps or your microphone.</string>
  <key>NSHumanReadableCopyright</key><string>Ziam Player — Your music. Your sound. Your way.</string>
</dict></plist>
PLIST

echo "• signing (ad-hoc)"
codesign --force --deep --sign - "$APP"
rm -rf "$TMP"

echo "• zip"
ditto -c -k --keepParent "$APP" "$OUT/Ziam-mac.zip"
echo "✓ $OUT/Ziam-mac.zip ($(du -h "$OUT/Ziam-mac.zip" | cut -f1)) — version $VERSION"
