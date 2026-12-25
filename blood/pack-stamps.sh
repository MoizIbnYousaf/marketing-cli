#!/bin/sh
# Blood 0.0.19 caches a C object by its source. Files pulled into that
# object by #embed or .incbin must change the source key as well.
set -eu
cd "$(dirname "$0")"
case "$*" in
    ""|--write) ;;
    *) echo "usage: sh blood/pack-stamps.sh [--write]" >&2; exit 2 ;;
esac
write=$*
changed=0
stamp() {
    src=$1
    shift
    line="// Embedded inputs"
    for asset in "$@"; do
        sum=$(cksum < "$asset" | awk '{ print $1 "-" $2 }')
        line="$line $asset $sum"
    done
    if grep -Fqx "$line" "$src"; then return; fi
    if [ "$write" = "--write" ]; then
        tmp=$(mktemp "$src.XXXXXX")
        trap 'rm "$tmp"' EXIT
        { printf '%s\n' "$line"; sed '/^\/\/ Embedded inputs /d' "$src"; } > "$tmp"
        chmod 644 "$tmp"
        mv "$tmp" "$src"
        trap - EXIT
    else
        echo "Stale embedded inputs in $src. Run sh blood/pack-stamps.sh --write." >&2
        changed=1
    fi
}
stamp mktg/inside.c mktg/inside.pack
stamp mktg/package.c mktg/package.pack
stamp server/api.c server/api.pack server/in-page.js
exit "$changed"
