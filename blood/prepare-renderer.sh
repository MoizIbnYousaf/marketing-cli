#!/bin/sh
# Build only Cairo's image backend and Pango's Cairo connector. The distro
# versions often depend on X11 even when nobody opens a window.
set -eu
cd "$(dirname "$0")"
cache=${XDG_CACHE_HOME:-$HOME/.cache}/marketing-cli/renderer
target=$PWD/app/.renderer
mkdir -p "$cache" "$target"
# This small container gives litehtml a Cairo canvas. The packaged static
# archives keep previewing a page independent of a browser or display server.
cxx=${CXX:-clang++}
for lib in litehtml gumbo json-c; do
    archive=$("$cxx" -print-file-name="lib$lib.a")
    if [ ! -s "$archive" ]; then echo "Missing lib$lib.a. See scripts/install-linux.sh" >&2; exit 1; fi
    ln -sf "$archive" "$target/libstudio_$lib.a"
done
page_stamp="$(uname -m) $(sha256sum app/page_linux.cpp app/page_linux.h)"
if [ ! -s "$target/libstudio_page.a" ] || [ ! -r "$target/page-version" ] || [ "$(cat "$target/page-version")" != "$page_stamp" ]; then
    "$cxx" -std=c++17 -O2 -fPIC $(pkg-config --cflags pangocairo) -c app/page_linux.cpp -o "$target/page.o"
    ar rcs "$target/libstudio_page.a" "$target/page.o"
    printf '%s\n' "$page_stamp" > "$target/page-version"
fi
cairo=cairo-1.18.4
pango=pango-1.52.2
stamp="$cairo $pango $(uname -m) $(sha256sum prepare-renderer.sh | cut -d' ' -f1)"
if [ -r "$target/version" ] && [ "$(cat "$target/version")" = "$stamp" ] &&
   [ -s "$target/libstudio_cairo.a" ] && [ -s "$target/libstudio_pangocairo.a" ]; then
    exit 0
fi
tmp=$(mktemp -d "${TMPDIR:-/tmp}/studio-renderer.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
source_tar() {
    file="$cache/$1.tar.xz"
    if [ ! -f "$file" ]; then
        if [ "${STUDIO_OFFLINE:-0}" = 1 ]; then
            echo "Missing cached $file. Run ./blood/prepare-renderer.sh before going offline." >&2
            exit 1
        fi
        curl -fsSL --retry 3 "$2/$1.tar.xz" -o "$tmp/$1.download"
        printf '%s  %s\n' "$3" "$tmp/$1.download" | sha256sum -c -
        mv "$tmp/$1.download" "$file"
    fi
    printf '%s  %s\n' "$3" "$file" | sha256sum -c -
    tar -xJf "$file" -C "$tmp"
}
source_tar "$cairo" https://cairographics.org/releases 445ed8208a6e4823de1226a74ca319d3600e83f6369f99b14265006599c32ccb
source_tar "$pango" https://download.gnome.org/sources/pango/1.52 d0076afe01082814b853deec99f9349ece5f2ce83908b8e58ff736b41f78a96b
cd "$tmp"
export CC=${STUDIO_CLANG:-clang}
meson setup graphics "$cairo" --buildtype=release --default-library=static --wrap-mode=nodownload \
    -Dauto_features=disabled -Dfontconfig=enabled -Dfreetype=enabled -Dpng=enabled \
    -Dxlib=disabled -Dxcb=disabled -Dtests=disabled
ninja -C graphics -j "${STUDIO_JOBS:-4}" src/libcairo.a
PKG_CONFIG_PATH="$PWD/graphics/meson-uninstalled${PKG_CONFIG_PATH:+:$PKG_CONFIG_PATH}" \
    meson setup text "$pango" --buildtype=release --default-library=static --wrap-mode=nodownload \
    -Dxft=disabled -Dintrospection=disabled -Dsysprof=disabled -Dfontconfig=enabled -Dfreetype=enabled
ninja -C text -j "${STUDIO_JOBS:-4}" pango/libpangocairo-1.0.a
cp graphics/src/libcairo.a "$target/libstudio_cairo.a"
cp text/pango/libpangocairo-1.0.a "$target/libstudio_pangocairo.a"
printf '%s\n' "$stamp" > "$target/version"
