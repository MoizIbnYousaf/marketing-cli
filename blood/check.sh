#!/bin/sh
# Everything that has to hold before a change is handed in: ./check.sh [quick]
# Check and test every package including the window. Without `quick` also build the binaries.
set -eu
cd "$(dirname "$0")"
command -v blood >/dev/null || { echo 'blood is not here. export PATH="$HOME/.blood/bin:$PATH"' >&2; exit 2; }

# Preserve cache & pinned toolchain dir before isolating HOME for tests.
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-$HOME/.cache}"
BLOOD_PIN=$(sed -n 's/^[[:space:]]*toolchain:[[:space:]]*"\([^"]*\)".*/\1/p' workspace.blood | head -n 1)
if [ -n "${BLOOD_PIN-}" ] && [ -x "$HOME/.blood/toolchains/v$BLOOD_PIN/blood" ]; then
    export PATH="$HOME/.blood/toolchains/v$BLOOD_PIN:$PATH"
fi
if ! blood pkg fetch --frozen >/dev/null 2>&1; then
    echo 'Fetching Blood packages ...' >&2
    blood pkg fetch || {
        echo 'blood pkg fetch failed. Check network access or run `cd blood && blood pkg fetch` manually.' >&2
        exit 2
    }
fi

# No test may see the home folder of the person. The compiler keeps its packages in the usual cache.
HOME=$(mktemp -d)
export HOME
trap '/bin/rm -rf "$HOME"' EXIT

OS=$(uname -s)
if [ "$OS" = Linux ]; then
    . ./linux-env.sh
    ./prepare-renderer.sh
    ./prepare-portable-libs.sh
fi
blood check
./lint.sh
blood test --timeout=120
[ "${1-}" = quick ] && exit
mkdir -p bin
# Rebuild pure-Blood wasm32 live bridge embedded into server before building binaries.
if ! command -v wasm-ld >/dev/null 2>&1; then
    for lld_dir in /opt/homebrew/opt/lld/bin /usr/local/opt/lld/bin; do
        if [ -x "$lld_dir/wasm-ld" ]; then
            export PATH="$lld_dir:$PATH"
            break
        fi
    done
fi
blood build web_bridge.root -o server/studio-bridge.wasm --emit cdylib --target wasm32-unknown-unknown --opt z
chmod 644 server/studio-bridge.wasm
# Stage in bin so a build cannot truncate an in-use binary or a sibling hard link.
stage=$(mktemp -d bin/.install.XXXXXX)
trap '/bin/rm -rf "$HOME" "$stage"' EXIT
if [ "${MKTG_NO_LTO-}" = 1 ]; then
    blood build studio.main -o "$stage/studio"
else
    blood build --lto thin studio.main -o "$stage/studio"
fi
if [ "$OS" = Linux ]; then
    linked=$(ldd "$stage/studio")
    if printf '%s\n' "$linked" | grep -Ei 'not found|lib(X11|Xext|xcb|Xrender|wayland|vulkan|wgpu|GLX|EGL|OpenGL|GLES|GL\.)|\.framework/'; then
        echo 'Studio on Linux must link without a desktop display or GPU.' >&2
        exit 1
    fi
    needed=$(readelf -d "$stage/studio" | awk '/NEEDED/ { print $NF }' | tr -d '[]')
    if printf '%s\n' "$needed" | grep -E 'libjpeg\.so|libicu'; then
        echo 'Linux release binaries must statically link libjpeg and ICU so one build runs on current Debian and Ubuntu.' >&2
        printf '%s\n' "$needed" >&2
        exit 1
    fi
    echo 'ok: headless Studio dependencies'
fi
# argv[0] selects the CLI, HTTP server or window in this one program on both macOS and Linux.
ln "$stage/studio" "$stage/mktg"
ln -s mktg "$stage/mktg-studio"
for program in studio mktg mktg-studio; do
    mv -f "$stage/$program" "bin/$program"
done
