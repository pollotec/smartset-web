#!/bin/bash
# Make "Advantage2 Layout Editor.app": a small Mac app that opens the editor in
# its own maximized browser window. It opens the website, so it is always the
# latest version and Chrome can remember the keyboard drive; when the website
# can't be reached it opens the copy of the editor built into the app.
#
#   scripts/make-mac-app.sh                 # installs into /Applications
#   scripts/make-mac-app.sh ~/Desktop       # or anywhere else
#   ADV2_URL=https://you.github.io/smartset-web/ scripts/make-mac-app.sh
#                                           # open another copy of the website
#   ADV2_URL=local scripts/make-mac-app.sh  # always open the built-in copy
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

# --- Icon. A standard icon file with transparent corners works everywhere.
# With Xcode installed, also build a layered icon that macOS 26+ draws itself,
# switching automatically between light, dark and tinted.
node "$here/scripts/mac-icon.mjs" "$work"
iconutil -c icns "$work/AppIcon.iconset" -o "$work/AppIcon.icns"
asset_car=""
if xcrun --find actool >/dev/null 2>&1; then
  mkdir -p "$work/car"
  if xcrun actool "$work/AppIcon.icon" --compile "$work/car" --app-icon AppIcon --platform macosx \
       --minimum-deployment-target 11.0 --output-partial-info-plist "$work/icon.plist" >/dev/null 2>&1 \
     && [ -f "$work/car/Assets.car" ]; then
    asset_car="$work/car/Assets.car"
    cp "$work/car/AppIcon.icns" "$work/AppIcon.icns" # actool's version of the flat icon matches
  fi
fi

# --- Bundle
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$work/AppIcon.icns" "$app/Contents/Resources/AppIcon.icns"
[ -n "$asset_car" ] && cp "$asset_car" "$app/Contents/Resources/Assets.car"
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
  <key>CFBundleIconName</key><string>AppIcon</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.utilities</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHumanReadableCopyright</key><string>Unofficial; not made or supported by Kinesis. GPL-3.0.</string>
</dict>
</plist>
PLIST

cat > "$app/Contents/MacOS/launch" <<LAUNCH
#!/bin/bash
# Opens the Advantage2 Layout Editor in its own browser window: the website,
# or the copy built into this app when the website can't be reached.
url="${ADV2_URL:-https://pollotec.github.io/smartset-web/}"
if [ "\$url" = local ] || ! curl -fsI --max-time 4 "\$url" >/dev/null 2>&1; then
  page="\$(cd "\$(dirname "\$0")/../Resources" && pwd)/editor.html"
  url="file://\$(printf '%s' "\$page" | sed 's/%/%25/g; s/ /%20/g')"
fi
# Tells the page it is in the Mac app, so it fills the screen.
url="\$url?mac-app"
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
