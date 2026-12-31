#!/bin/sh
# Build static PIC libjpeg-turbo and ICU for the Linux binary.
# Distro sonames differ (Ubuntu 24.04 ships libjpeg.so.8 and ICU 74; Debian 13
# ships libjpeg.so.62 and ICU 76). Linking these archives keeps one release
# runnable on both without those versioned shared libraries.
set -eu
cd "$(dirname "$0")"
cache=${XDG_CACHE_HOME:-$HOME/.cache}/marketing-cli/portable
target=$PWD/app/.renderer
mkdir -p "$cache" "$target" "$target/icu/include" "$target/jpeg/include"

jpeg=libjpeg-turbo-3.1.2
jpeg_sha=8f0012234b464ce50890c490f18194f913a7b1f4e6a03d6644179fa0f867d0cf
jpeg_url="https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.1.2/${jpeg}.tar.gz"
icu=icu4c-76_1
icu_sha=dfacb46bfe4747410472ce3e1144bf28a102feeaa4e3875bac9b4c6cf30f4f3e
icu_url="https://github.com/unicode-org/icu/releases/download/release-76-1/${icu}-src.tgz"

stamp="$jpeg $icu $(uname -m) $(sha256sum prepare-portable-libs.sh | cut -d' ' -f1)"
if [ -r "$target/portable-version" ] && [ "$(cat "$target/portable-version")" = "$stamp" ] &&
   [ -s "$target/libstudio_jpeg.a" ] && [ -s "$target/libstudio_icuuc.a" ] &&
   [ -s "$target/libstudio_icui18n.a" ] && [ -s "$target/libstudio_icudata.a" ] &&
   [ -r "$target/icu/include/unicode/uvernum.h" ] && [ -r "$target/jpeg/include/jpeglib.h" ] &&
   [ -s "$PWD/ground/.portable/libstudio_icuuc.a" ] &&
   [ -r "$PWD/ground/.portable/icu/include/unicode/uvernum.h" ]; then
    exit 0
fi

need() {
    command -v "$1" >/dev/null 2>&1 || {
        echo "Missing $1. See scripts/install-linux.sh" >&2
        exit 1
    }
}
need curl
need sha256sum
need cmake
need make
need tar

tmp=$(mktemp -d "${TMPDIR:-/tmp}/studio-portable.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT

fetch() {
    file="$cache/$1"
    if [ ! -f "$file" ]; then
        if [ "${STUDIO_OFFLINE:-0}" = 1 ]; then
            echo "Missing cached $file. Run ./blood/prepare-portable-libs.sh before going offline." >&2
            exit 1
        fi
        curl -fsSL --retry 3 "$2" -o "$tmp/$1.download"
        printf '%s  %s\n' "$3" "$tmp/$1.download" | sha256sum -c -
        mv "$tmp/$1.download" "$file"
    fi
    printf '%s  %s\n' "$3" "$file" | sha256sum -c -
}

fetch "${jpeg}.tar.gz" "$jpeg_url" "$jpeg_sha"
fetch "${icu}-src.tgz" "$icu_url" "$icu_sha"

mkdir -p "$tmp/jpeg-src" "$tmp/jpeg-build"
tar -xzf "$cache/${jpeg}.tar.gz" -C "$tmp/jpeg-src" --strip-components=1
cmake -S "$tmp/jpeg-src" -B "$tmp/jpeg-build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
    -DCMAKE_C_COMPILER="${CC:-clang}" \
    -DENABLE_SHARED=OFF -DENABLE_STATIC=ON \
    -DWITH_TURBOJPEG=OFF -DWITH_JAVA=OFF -DWITH_TOOLS=OFF -DWITH_TESTS=OFF
cmake --build "$tmp/jpeg-build" -j "${STUDIO_JOBS:-4}" --target jpeg-static
cp "$tmp/jpeg-build/libjpeg.a" "$target/libstudio_jpeg.a"
cp "$tmp/jpeg-src/src/jpeglib.h" "$tmp/jpeg-build/jconfig.h" "$tmp/jpeg-src/src/jmorecfg.h" "$target/jpeg/include/"

mkdir -p "$tmp/icu-src"
tar -xzf "$cache/${icu}-src.tgz" -C "$tmp/icu-src"
(
    cd "$tmp/icu-src/icu/source"
    export CC="${CC:-clang}" CXX="${CXX:-clang++}"
    export CFLAGS="-fPIC -O2${CFLAGS:+ $CFLAGS}"
    export CXXFLAGS="-fPIC -O2${CXXFLAGS:+ $CXXFLAGS}"
    ./configure --enable-static --disable-shared --disable-samples --disable-tests --disable-extras
    make -j "${STUDIO_JOBS:-4}"
)
cp "$tmp/icu-src/icu/source/lib/libicuuc.a" "$target/libstudio_icuuc.a"
cp "$tmp/icu-src/icu/source/lib/libicui18n.a" "$target/libstudio_icui18n.a"
cp "$tmp/icu-src/icu/source/lib/libicudata.a" "$target/libstudio_icudata.a"
rm -rf "$target/icu/include/unicode"
mkdir -p "$target/icu/include"
cp -R "$tmp/icu-src/icu/source/common/unicode" "$target/icu/include/unicode"
# i18n headers live beside the common ones in the installed layout.
cp -R "$tmp/icu-src/icu/source/i18n/unicode/." "$target/icu/include/unicode/"

# Blood include_dirs and lib_dirs must stay inside each package, so ground
# gets its own copy of the ICU headers and archives.
ground_target=$PWD/ground/.portable
mkdir -p "$ground_target/icu/include"
cp "$target/libstudio_icuuc.a" "$target/libstudio_icui18n.a" "$target/libstudio_icudata.a" "$ground_target/"
rm -rf "$ground_target/icu/include/unicode"
cp -R "$target/icu/include/unicode" "$ground_target/icu/include/unicode"

printf '%s\n' "$stamp" > "$target/portable-version"
