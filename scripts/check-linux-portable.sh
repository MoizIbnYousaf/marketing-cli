#!/bin/sh
# Fail if a Linux mktg binary depends on versioned libjpeg or ICU sonames, or on a glibc newer than 2.35.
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

# linux-older.c, clang-linux and ld-linux keep the program startable on glibc 2.35 (Ubuntu 22.04, Debian 12).
newer="$(readelf -V "$BIN" | grep -o 'Name: GLIBC_[A-Z0-9_.]*' | awk '{ print $2 }' | sort -u | while read -r name; do
    case "$name" in
        GLIBC_2.*) minor="${name#GLIBC_2.}"; [ "${minor%%.*}" -le 35 ] || echo "$name" ;;
        *) echo "$name" ;;
    esac
done)"
if [ -n "$newer" ]; then
    echo "Linux binary needs a glibc newer than 2.35:" >&2
    printf '%s\n' "$newer" >&2
    exit 1
fi
echo "ok: $BIN starts with glibc 2.35 or newer"
