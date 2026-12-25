#!/bin/sh
# Makes the app of the Mac: app.sh <folder> [port]
# Signed for this computer only. A port opens the Studio that runs there, without one the usual.
set -eu
cd "$(dirname "$0")"
app="$1/Marketing Studio.app"
work=$(mktemp -d)
trap '/bin/rm -rf "$work"' EXIT

mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/fonts" "$work/icon.iconset"
"${BLOOD:-blood}" build studio.main -o "$app/Contents/MacOS/studio"
/bin/cp -f fonts/*.ttf "$app/Contents/Resources/fonts/"

# The Mac wants its icons with room around them: 824 of 1024 points.
sips -z 824 824 icon.png --out "$work/small.png" >/dev/null
sips -p 1024 1024 "$work/small.png" --out "$work/full.png" >/dev/null
for size in 16 32 128 256 512; do
  sips -z $size $size "$work/full.png" --out "$work/icon.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z $((size * 2)) $((size * 2)) "$work/full.png" --out "$work/icon.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$work/icon.iconset" -o "$app/Contents/Resources/icon.icns"

plist="$app/Contents/Info.plist"
/bin/rm -f "$plist"
put() { /usr/libexec/PlistBuddy -c "Add :$1 $2 $3" "$plist" >/dev/null; }
put CFBundleName string "Marketing Studio"
put CFBundleIdentifier string cli.marketing.studio.prototype
put CFBundleExecutable string studio
put CFBundleIconFile string icon
put CFBundlePackageType string APPL
put CFBundleShortVersionString string 0.1.0
put CFBundleVersion string 1
put LSMinimumSystemVersion string 15.0
put NSHighResolutionCapable bool true
if [ $# -gt 1 ]; then put LSEnvironment dict ""; put LSEnvironment:STUDIO_PORT string "$2"; fi

codesign --force --sign - "$app"
du -sh "$app"
