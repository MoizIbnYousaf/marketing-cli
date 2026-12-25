#!/bin/sh
# One-command Linux bootstrap for marketing-cli (Ubuntu/Debian/Fedora, x86_64 or arm64).
# Installs verified Blood 0.0.19 and builds the native CLI and pixel Studio.
set -eu

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLOOD_VER="0.0.19"
INSTALL_DIR="${MKTG_INSTALL_DIR:-$HOME/.local/bin}"

if [ "$(uname -s)" != "Linux" ]; then
    echo "scripts/install-linux.sh is for Linux hosts. On macOS, run ./blood/check.sh instead." >&2
    exit 1
fi

ARCH="$(uname -m)"
case "$ARCH" in
    x86_64)  BLOOD_HOST="linux-x86_64" ;;
    aarch64) BLOOD_HOST="linux-arm64" ;;
    *) echo "Unsupported Linux architecture: $ARCH (expected x86_64 or aarch64)" >&2; exit 1 ;;
esac

check_deps() {
    missing=""
    for tool in clang clang++ ar ld.lld curl pkg-config meson ninja xz sha256sum; do
        command -v "$tool" >/dev/null 2>&1 || missing="$missing $tool"
    done
    [ -f /usr/include/litehtml/litehtml.h ] || missing="$missing liblitehtml-dev"
    [ -f /usr/include/gumbo.h ] || missing="$missing libgumbo-dev"
    [ -f /usr/include/nanosvg/nanosvgrast.h ] || missing="$missing libnanosvg-dev"
    for pc in libcrypto sqlite3 libcurl icu-uc icu-i18n libbrotlidec cairo pangocairo pangoft2 pixman-1 freetype2 fontconfig harfbuzz libpng libwebp libjpeg json-c zlib; do
        pkg-config --exists "$pc" 2>/dev/null || missing="$missing $pc"
    done
    if [ -n "$missing" ]; then
        echo "Missing Linux build dependencies:$missing" >&2
        echo "On Ubuntu/Debian run:" >&2
        echo "  sudo apt-get update && sudo apt-get install -y clang lld pkg-config curl meson ninja-build xz-utils g++ liblitehtml-dev libgumbo-dev libjson-c-dev libpixman-1-dev libnanosvg-dev libssl-dev libsqlite3-dev libcurl4-openssl-dev libicu-dev libbrotli-dev zlib1g-dev libcairo2-dev libpango1.0-dev libfreetype6-dev libfontconfig1-dev libharfbuzz-dev libpng-dev libwebp-dev libjpeg-dev fonts-dejavu-core ffmpeg" >&2
        exit 1
    fi
}

ensure_blood() {
    if command -v blood >/dev/null 2>&1 && blood --version 2>/dev/null | grep -q "blood $BLOOD_VER"; then
        return 0
    fi
    if [ -x "$HOME/.local/blood/blood" ] && "$HOME/.local/blood/blood" --version 2>/dev/null | grep -q "blood $BLOOD_VER"; then
        export PATH="$HOME/.local/blood:$PATH"
        return 0
    fi
    if [ -x "$HOME/.blood/bin/blood" ] && "$HOME/.blood/bin/blood" --version 2>/dev/null | grep -q "blood $BLOOD_VER"; then
        export PATH="$HOME/.blood/bin:$PATH"
        return 0
    fi

    echo "Installing Blood $BLOOD_VER ($BLOOD_HOST) into $HOME/.local/blood ..."
    tmp="$(mktemp -d "${TMPDIR:-/tmp}/blood-install.XXXXXX")"
    trap 'rm -rf "$tmp"' EXIT
    archive="blood-${BLOOD_VER}-${BLOOD_HOST}.tar.gz"
    base="https://github.com/anomalyco/blood/releases/download/v${BLOOD_VER}"
    curl -fsSL "$base/$archive" -o "$tmp/$archive"
    curl -fsSL "$base/SHA256SUMS.txt" -o "$tmp/SHA256SUMS.txt"
    (
        cd "$tmp"
        grep "  ${archive}\$" SHA256SUMS.txt > archive.sha256
        sha256sum -c archive.sha256
    )
    mkdir -p "$HOME/.local" "$tmp/extract"
    tar -xzf "$tmp/$archive" -C "$tmp/extract"
    chmod +x "$tmp/extract/blood"
    rm -rf "$HOME/.local/blood"
    mv "$tmp/extract" "$HOME/.local/blood"
    export PATH="$HOME/.local/blood:$PATH"
}

HAS_STUDIO_WEB=0
if [ -x "$REPO_ROOT/scripts/studio-web.sh" ]; then HAS_STUDIO_WEB=1; fi
case "${MKTG_STUDIO_WEB:-$HAS_STUDIO_WEB}" in
    1)
        if [ "$HAS_STUDIO_WEB" = 0 ]; then
            echo "MKTG_STUDIO_WEB=1 requires scripts/studio-web.sh, which is absent from this source tree." >&2
            exit 1
        fi
        if ! command -v bun >/dev/null || ! command -v git >/dev/null; then
            echo "Studio web needs Bun and Git. To install just the native tools set MKTG_STUDIO_WEB=0." >&2
            exit 1
        fi
        ;;
    0) ;;
    *) echo "MKTG_STUDIO_WEB must be 1 or 0." >&2; exit 2 ;;
esac
check_deps
ensure_blood

echo "Fetching Blood packages and building marketing-cli on Linux ($ARCH) ..."
cd "$REPO_ROOT/blood"
export BLOOD_CC="${BLOOD_CC:-$(command -v clang)}"
blood pkg fetch
./check.sh

if [ "${MKTG_STUDIO_WEB:-$HAS_STUDIO_WEB}" = 1 ]; then
    "$REPO_ROOT/scripts/studio-web.sh"
    test -s "$REPO_ROOT/studio/dist/ui/index.html"
fi

mkdir -p "$INSTALL_DIR"
ln -sf "$REPO_ROOT/blood/bin/mktg" "$INSTALL_DIR/mktg"
ln -sf "$REPO_ROOT/blood/bin/mktg" "$INSTALL_DIR/mktg-studio"

echo "Installed:"
echo "  $INSTALL_DIR/mktg -> $REPO_ROOT/blood/bin/mktg"
echo "  $INSTALL_DIR/mktg-studio -> $REPO_ROOT/blood/bin/mktg"
"$INSTALL_DIR/mktg" --version

extract_version() {
    "$1" --version 2>/dev/null | head -n 1 | sed -n -E \
        -e 's/.*"version"[[:space:]]*:[[:space:]]*"v?([^"]+)".*/\1/p' \
        -e 's/^mktg[[:space:]]+v?([0-9][^[:space:]]*).*/\1/p' \
        -e 's/^v?([0-9][^[:space:]]*).*/\1/p' | head -n 1
}

warn_path_shadowing() {
    installed_real="$(readlink -f "$INSTALL_DIR/mktg" 2>/dev/null || printf '%s' "$INSTALL_DIR/mktg")"
    installed_ver="$(extract_version "$INSTALL_DIR/mktg" || true)"
    [ -n "$installed_ver" ] || return 0
    saw_installed=0
    nl='
'
    seen_real="$nl"
    old_ifs=$IFS
    IFS=:
    for dir in ${PATH:-}; do
        [ -n "$dir" ] || continue
        cand="$dir/mktg"
        [ -f "$cand" ] && [ -x "$cand" ] || continue
        other_real="$(readlink -f "$cand" 2>/dev/null || printf '%s' "$cand")"
        if [ "$other_real" = "$installed_real" ]; then
            saw_installed=1
            continue
        fi
        case "$seen_real" in
            *"$nl$other_real$nl"*) continue ;;
        esac
        seen_real="${seen_real}${other_real}${nl}"
        other_ver="$(extract_version "$cand" || true)"
        if [ -n "$other_ver" ] && [ "$other_ver" != "$installed_ver" ]; then
            if [ "$saw_installed" -eq 0 ]; then
                echo "WARNING: $cand ($other_ver) appears before $INSTALL_DIR/mktg ($installed_ver) on PATH and will shadow it." >&2
            else
                echo "WARNING: Another mktg binary $cand ($other_ver) is still on PATH alongside $INSTALL_DIR/mktg ($installed_ver)." >&2
            fi
            echo "  Remove the stale binary (or uninstall the old global package) and keep $INSTALL_DIR first on PATH." >&2
        fi
    done
    IFS=$old_ifs
}

warn_path_shadowing
