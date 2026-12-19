#!/bin/bash
# Make "Advantage2 Layout Editor.app": a small Mac app that opens the editor in
# its own browser window. The editor (the single-file build) is inside the app,
# so it works offline.
#
#   scripts/make-mac-app.sh                 # installs into /Applications
#   scripts/make-mac-app.sh ~/Desktop       # or anywhere else
#   ADV2_URL=https://you.github.io/smartset-web/ scripts/make-mac-app.sh
#                                           # open the hosted version instead
#
# It opens in Chrome, Edge or Brave when one is installed (they can save
# straight to the keyboard), otherwise in the default browser.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
dest="${1:-/Applications}"
name="Advantage2 Layout Editor"
app="$dest/$name.app"
version="$(node -p "require('$here/package.json').version")"

node "$here/scripts/build.mjs" >/dev/null

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# --- Icon: the app icon on Apple's 1024 grid (824 artwork, transparent margin)
node --input-type=module -e "
import { readFileSync, writeFileSync } from 'node:fs';
const svg = readFileSync('$here/icons/icon.svg', 'utf8');
const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
writeFileSync('$work/mac-icon.svg', \`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1024 1024'>
<defs><filter id='s' x='-10%' y='-10%' width='120%' height='130%'><feDropShadow dx='0' dy='10' stdDeviation='12' flood-opacity='0.28'/></filter></defs>
<g transform='translate(100 92) scale(\${824 / 512})' filter='url(#s)'>\${inner}</g></svg>\`);
"
iconset="$work/AppIcon.iconset"
mkdir -p "$iconset"
qlmanage -t -s 1024 -o "$work" "$work/mac-icon.svg" >/dev/null 2>&1
src_png="$work/mac-icon.svg.png"
[ -f "$src_png" ] || { echo "Couldn't render the icon (qlmanage)."; exit 1; }
for s in 16 32 128 256 512; do
  sips -z $s $s "$src_png" --out "$iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$src_png" --out "$iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$iconset" -o "$work/AppIcon.icns"

# --- Bundle
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$work/AppIcon.icns" "$app/Contents/Resources/AppIcon.icns"
cp "$here/dist/advantage2-layout-editor.html" "$app/Contents/Resources/editor.html"

cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$name</string>
  <key>CFBundleDisplayName</key><string>$name</string>
  <key>CFBundleIdentifier</key><string>io.github.smartset-web.launcher</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.utilities</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHumanReadableCopyright</key><string>Unofficial; not made or supported by Kinesis. GPL-3.0.</string>
</dict>
</plist>
PLIST

cat > "$app/Contents/MacOS/launch" <<LAUNCH
#!/bin/bash
# Opens the Advantage2 Layout Editor in its own browser window.
url="${ADV2_URL:-}"
if [ -z "\$url" ]; then
  page="\$(cd "\$(dirname "\$0")/../Resources" && pwd)/editor.html"
  url="file://\$(printf '%s' "\$page" | sed 's/%/%25/g; s/ /%20/g')"
fi
for browser in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium"; do
  if [ -d "/Applications/\$browser.app" ] || [ -d "\$HOME/Applications/\$browser.app" ]; then
    exec open -na "\$browser" --args --app="\$url"
  fi
done
exec open "\$url"
LAUNCH
chmod +x "$app/Contents/MacOS/launch"

# Sign locally (ad hoc) so macOS treats the bundle as a whole, then tell Finder.
codesign --force --sign - "$app" >/dev/null 2>&1 || true
touch "$app"
echo "Made $app (v$version)"
