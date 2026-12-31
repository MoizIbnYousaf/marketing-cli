#!/bin/sh
# Fail if a Linux mktg binary still depends on versioned libjpeg or ICU sonames.
# Usage: scripts/check-linux-portable.sh path/to/mktg
set -eu
BIN="${1:-}"
if [ -z "$BIN" ] || [ ! -f "$BIN" ]; then
    echo "usage: scripts/check-linux-portable.sh path/to/mktg" >&2
    exit 2
fi
needed="$(readelf -d "$BIN" | awk '/NEEDED/ { print $NF }' | tr -d '[]')"
if printf '%s\n' "$needed" | grep -E 'libjpeg\.so|libicu'; then
    echo "Linux binary still needs distro libjpeg or ICU sonames:" >&2
    printf '%s\n' "$needed" >&2
    exit 1
fi
echo "ok: $BIN does not need libjpeg.so* or libicu*"
