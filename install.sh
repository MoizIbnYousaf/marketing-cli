#!/bin/sh
# Source of truth for the marketing-cli installer. The copy served at
# https://www.marketing-cli.com/install.sh must match this file.
# Universal zero-Node installer for marketing-cli (macOS arm64, Linux x86_64, Linux arm64).
# Downloads a verified GitHub Release tarball + SHA256SUMS.txt, extracts atomically to
# ~/.local/share/marketing-cli, symlinks mktg / mktg-studio / studio into ~/.local/bin,
# checks PATH shadowing, and runs `mktg update --plugins` (unless --no-plugins is passed).
set -eu

REPO="MoizIbnYousaf/marketing-cli"
INSTALL_DIR="${MKTG_INSTALL_DIR:-$HOME/.local/share/marketing-cli}"
BIN_DIR="${MKTG_BIN_DIR:-$HOME/.local/bin}"
VERSION="${MKTG_VERSION:-}"
NO_PLUGINS="${MKTG_NO_PLUGINS:-0}"
WITH_BROWSER="${MKTG_WITH_BROWSER:-0}"
BASE_URL_OVERRIDE="${MKTG_RELEASE_BASE_URL:-}"

usage() {
    cat <<'EOF'
Usage: install.sh [options]

Install marketing-cli (native CLI + Marketing Studio) without Node.js.

Options:
  --version <ver>   Install a specific release version (e.g. 0.17.0 or v0.17.0)
  --dir <path>      Install directory (default: ~/.local/share/marketing-cli)
  --install-dir <path>  Same as --dir
  --bin-dir <path>  Symlink directory (default: ~/.local/bin)
  --no-plugins      Skip running `mktg update --plugins` after install
  --with-browser    Also install the pinned blood-browser binary (`mktg browser install`)
  -h, --help        Show this help message

Environment variables:
  MKTG_VERSION           Same as --version
  MKTG_INSTALL_DIR       Same as --dir
  MKTG_BIN_DIR           Same as --bin-dir
  MKTG_NO_PLUGINS=1      Same as --no-plugins
  MKTG_WITH_BROWSER=1    Same as --with-browser
EOF
}

say() {
    printf 'mktg: %s\n' "$1"
}

die() {
    printf 'mktg: error: %s\n' "$1" >&2
    exit 1
}

need_cmd() {
    command -v "$1" >/dev/null 2>&1 || die "required command not found: $1"
}

sha256_file() {
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum "$1" | awk '{ print $1 }'
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 "$1" | awk '{ print $1 }'
    else
        die "need sha256sum or shasum to verify the download"
    fi
}

# The curl of macOS ends with 0 after a page that is not there when it was told to try again, so the file counts too.
fetch() {
    if curl -fsSL --retry 3 "$1" -o "$2" && [ -s "$2" ]; then return 0; fi
    if [ -n "$VERSION" ]; then
        die "could not download $1. Check that you are online, and that there is a version ${VERSION#v}: https://github.com/${REPO}/releases"
    fi
    die "could not download $1. Check that you are online, then run this again."
}

# Looked at before anything is downloaded.
need_folder() {
    if mkdir -p "$1" 2>/dev/null && [ -w "$1" ]; then return 0; fi
    die "cannot write to $1, so nothing was installed. Give that folder to your user, or choose another one with $2 <folder>."
}

# --- The same as in bin/why.sh, for who installed with npm. scripts/verify-bundle.mjs compares them.

# Ends with 1 and says why when no mktg can run on this Linux. It was built to run on glibc 2.35.
is_new_enough() {
    has=$({ getconf GNU_LIBC_VERSION || ldd --version; } 2>/dev/null | sed -n '1s/.*[^0-9.]\([0-9][0-9]*\.[0-9][0-9]*\).*/\1/p')
    case $has in
        2.*) [ "${has#2.}" -lt 35 ] || return 0; has="has glibc $has" ;;
        *) set -- /lib/ld-musl-*; [ -e "$1" ] || return 0; has="has musl instead of glibc" ;;
    esac
    name=$(sed -n 's/^PRETTY_NAME="\{0,1\}\([^"]*\).*/\1/p' /etc/os-release 2>/dev/null)
    say "cannot run on ${name:-this system}. It needs glibc 2.35 or newer, and this system $has."
    say "It runs on Ubuntu 22.04, Debian 12, Fedora 39 and newer ones. In Docker, take node:22 or ubuntu:24.04."
    return 1
}

# Names the libraries that the program does not find, and the command that gets them. Ends with 1 when it finds all.
name_missing() {
    missing=$(ldd "$1" 2>/dev/null | sed -n 's/^[[:space:]]*\([^ ]*\) => not found.*/\1/p' | sort -u)
    [ -n "$missing" ] || return 1
    say "cannot start yet. This system lacks: $(echo $missing)"
    sudo="sudo "
    [ "$(id -u)" != 0 ] || sudo=""
    if command -v apt-get >/dev/null 2>&1; then
        say "Get them with: ${sudo}apt-get update && ${sudo}apt-get install -y libpangoft2-1.0-0 libpango-1.0-0 libglib2.0-0 libharfbuzz0b libpixman-1-0 libfontconfig1 libfreetype6 libpng16-16 libwebp7 libcurl4 libssl3 libsqlite3-0 libbrotli1 libstdc++6 zlib1g"
    elif command -v dnf >/dev/null 2>&1; then
        wanted=
        for lib in $missing; do wanted="$wanted '$lib()(64bit)'"; done
        say "Get them with: ${sudo}dnf install -y$wanted"
    else
        say "Get them with the package manager of this system."
    fi
}

# --- Up to here

# Everything runs from main, called on the last line, so a download that stops halfway runs nothing.
main() {
while [ "$#" -gt 0 ]; do
    case "$1" in
        --no-plugins)
            NO_PLUGINS=1
            shift
            ;;
        --with-browser)
            WITH_BROWSER=1
            shift
            ;;
        --version)
            [ "$#" -ge 2 ] || die "--version requires a value"
            VERSION="$2"
            shift 2
            ;;
        --version=*)
            VERSION="${1#--version=}"
            shift
            ;;
        --dir|--install-dir)
            [ "$#" -ge 2 ] || die "$1 requires a value"
            INSTALL_DIR="$2"
            shift 2
            ;;
        --dir=*|--install-dir=*)
            INSTALL_DIR="${1#*=}"
            shift
            ;;
        --bin-dir)
            [ "$#" -ge 2 ] || die "--bin-dir requires a value"
            BIN_DIR="$2"
            shift 2
            ;;
        --bin-dir=*)
            BIN_DIR="${1#--bin-dir=}"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            die "unknown option: $1 (try --help)"
            ;;
    esac
done

need_cmd uname
need_cmd curl
need_cmd tar
need_cmd awk
need_cmd mktemp

OS="$(uname -s)"
ARCH="$(uname -m)"
case "${OS}:${ARCH}" in
    Darwin:arm64)
        TARGET="darwin-arm64"
        ;;
    Linux:x86_64|Linux:amd64)
        TARGET="linux-x64"
        ;;
    Linux:aarch64|Linux:arm64)
        TARGET="linux-arm64"
        ;;
    *)
        die "unsupported platform ${OS} ${ARCH}. Prebuilt binaries support macOS arm64, Linux x86_64, and Linux arm64. See https://github.com/${REPO}/releases"
        ;;
esac
[ "$OS" != Linux ] || is_new_enough >&2 || exit 1

if [ -n "$BASE_URL_OVERRIDE" ]; then
    BASE_URL="${BASE_URL_OVERRIDE%/}"
elif [ -n "$VERSION" ]; then
    CLEAN_VERSION="${VERSION#v}"
    case "$CLEAN_VERSION" in
        ""|*/*|*..*)
            die "invalid version: ${VERSION}"
            ;;
    esac
    BASE_URL="https://github.com/${REPO}/releases/download/v${CLEAN_VERSION}"
else
    BASE_URL="https://github.com/${REPO}/releases/latest/download"
fi

INSTALL_DIR="${INSTALL_DIR%/}"
BIN_DIR="${BIN_DIR%/}"
INSTALL_PARENT="$(dirname "$INSTALL_DIR")"
need_folder "$INSTALL_PARENT" --dir
need_folder "$BIN_DIR" --bin-dir

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/mktg-install.XXXXXX")"
STAGE_DIR=""
cleanup() {
    rm -rf "$TMP_DIR"
    if [ -n "$STAGE_DIR" ] && [ -d "$STAGE_DIR" ]; then
        rm -rf "$STAGE_DIR"
    fi
}
trap cleanup EXIT INT TERM

SUMS_FILE="${TMP_DIR}/SHA256SUMS.txt"
say "fetching release manifest for ${TARGET}..."
fetch "${BASE_URL}/SHA256SUMS.txt" "$SUMS_FILE"

if [ -n "$VERSION" ]; then
    CLEAN_VERSION="${VERSION#v}"
    WANT_ARCHIVE="marketing-cli-v${CLEAN_VERSION}-${TARGET}.tar.gz"
    MATCH_LINE="$(tr -d '\r' < "$SUMS_FILE" | awk -v f="$WANT_ARCHIVE" '$2 == f { print $1 " " $2; exit }')"
else
    MATCH_LINE="$(tr -d '\r' < "$SUMS_FILE" | awk -v t="$TARGET" '$2 ~ ("^marketing-cli-v[0-9A-Za-z._+-]+-" t "\\.tar\\.gz$") { print $1 " " $2; exit }')"
fi

[ -n "$MATCH_LINE" ] || die "no ${TARGET} archive found in SHA256SUMS.txt"

EXPECTED_SHA="${MATCH_LINE%% *}"
ARCHIVE="${MATCH_LINE#* }"

case "$EXPECTED_SHA" in
    *[!0-9a-fA-F]*|"")
        die "invalid SHA-256 digest in SHA256SUMS.txt"
        ;;
esac
[ "${#EXPECTED_SHA}" -eq 64 ] || die "unexpected SHA-256 length in SHA256SUMS.txt"

case "$ARCHIVE" in
    ""|*/*|*..*|*\\*)
        die "unsafe archive name in SHA256SUMS.txt: ${ARCHIVE}"
        ;;
esac

ARCHIVE_FILE="${TMP_DIR}/${ARCHIVE}"
say "downloading ${ARCHIVE}..."
fetch "${BASE_URL}/${ARCHIVE}" "$ARCHIVE_FILE"

ACTUAL_SHA="$(sha256_file "$ARCHIVE_FILE" | tr 'A-F' 'a-f')"
EXPECTED_SHA_LOWER="$(printf '%s' "$EXPECTED_SHA" | tr 'A-F' 'a-f')"
if [ "$ACTUAL_SHA" != "$EXPECTED_SHA_LOWER" ]; then
    die "SHA-256 mismatch for ${ARCHIVE} (expected ${EXPECTED_SHA_LOWER}, got ${ACTUAL_SHA})"
fi
say "verified SHA-256 checksum."

STAGE_DIR="$(mktemp -d "${INSTALL_PARENT}/.marketing-cli-stage.XXXXXX")"
tar -xzf "$ARCHIVE_FILE" -C "$STAGE_DIR"

TOP_DIR="${ARCHIVE%.tar.gz}"
EXTRACTED="${STAGE_DIR}/${TOP_DIR}"
[ -d "$EXTRACTED" ] || die "unexpected archive layout (missing ${TOP_DIR}/)"
[ -x "${EXTRACTED}/bin/mktg" ] || die "archive is missing executable bin/mktg"

BACKUP_DIR=""
if [ -e "$INSTALL_DIR" ] || [ -L "$INSTALL_DIR" ]; then
    BACKUP_DIR="${INSTALL_PARENT}/.marketing-cli-old.$$"
    rm -rf "$BACKUP_DIR"
    mv "$INSTALL_DIR" "$BACKUP_DIR"
fi

if mv "$EXTRACTED" "$INSTALL_DIR"; then
    if [ -n "$BACKUP_DIR" ]; then
        rm -rf "$BACKUP_DIR"
    fi
else
    if [ -n "$BACKUP_DIR" ] && [ -e "$BACKUP_DIR" ]; then
        mv "$BACKUP_DIR" "$INSTALL_DIR" || true
    fi
    die "failed to move installed files into ${INSTALL_DIR}"
fi

rm -rf "$STAGE_DIR"
STAGE_DIR=""

link_bin() {
    name="$1"
    src="${INSTALL_DIR}/bin/${name}"
    dst="${BIN_DIR}/${name}"
    if [ -e "$src" ] || [ -L "$src" ]; then
        tmp_link="${BIN_DIR}/.${name}.tmp.$$"
        rm -f "$tmp_link"
        ln -s "$src" "$tmp_link"
        mv -f "$tmp_link" "$dst"
    fi
}

link_bin mktg
link_bin mktg-studio
link_bin studio

if ! RAW_VER="$("${BIN_DIR}/mktg" --version 2>"${TMP_DIR}/mktg-version.err")"; then
    if [ "$OS" = Linux ] && name_missing "${INSTALL_DIR}/bin/mktg" >&2; then
        say "Then run this installer again." >&2
        exit 1
    fi
    printf 'mktg: error: the installed binary failed to start.\n' >&2
    cat "${TMP_DIR}/mktg-version.err" >&2
    say "Please send the lines above to https://github.com/${REPO}/issues" >&2
    exit 1
fi
PARSED_VER="$(printf '%s' "$RAW_VER" | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
if [ -z "$PARSED_VER" ]; then
    PARSED_VER="$(printf '%s' "$RAW_VER" | sed -n 's/.*\([0-9][0-9]*\.[0-9][0-9]*\.[0-9A-Za-z._+-]*\).*/\1/p')"
fi
if [ -n "$PARSED_VER" ]; then
    say "installed marketing-cli v${PARSED_VER} to ${INSTALL_DIR} (linked in ${BIN_DIR})."
else
    say "installed marketing-cli to ${INSTALL_DIR} (linked in ${BIN_DIR})."
fi

# What the person types for it.
MKTG="${BIN_DIR}/mktg"
case ":${PATH}:" in
    *":${BIN_DIR}:"*)
        ACTIVE_MKTG="$(command -v mktg 2>/dev/null || true)"
        if [ -n "$ACTIVE_MKTG" ] && [ "$ACTIVE_MKTG" != "${BIN_DIR}/mktg" ]; then
            say "warning: ${ACTIVE_MKTG} comes before ${BIN_DIR}/mktg on PATH and will shadow this install."
            say "put ${BIN_DIR} earlier on PATH (or remove ${ACTIVE_MKTG}) so \`mktg\` uses this version."
        else
            MKTG=mktg
        fi
        ;;
    *)
        say "warning: ${BIN_DIR} is not on your PATH."
        say "add this line to your shell profile (~/.zshrc or ~/.bashrc):"
        printf '  export PATH="%s:$PATH"\n' "$BIN_DIR"
        ;;
esac

CONNECTED=0
if [ "$NO_PLUGINS" != "1" ]; then
    say "connecting marketing-cli plugins to detected agent apps. This can take a minute..."
    # It ends with 0 also when no app got the plugin, so its answer is read: one app on each line, with its state and a sentence.
    "${BIN_DIR}/mktg" update --plugins --json </dev/null >"${TMP_DIR}/plugins.json" 2>"${TMP_DIR}/plugins.err" || cat "${TMP_DIR}/plugins.err" >&2
    sed -e "s/\\\\\"/'/g" -e 's/{"host":"/\
&/g' "${TMP_DIR}/plugins.json" >"${TMP_DIR}/apps"
    sed -n -e 's/.*"route":"copy".*"detail":"\([^"]*\)","commands":\["\([^"]*\)".*/  \1: \2/p' -e t \
        -e 's/.*"detail":"\([^"]*\)".*/  \1./p' \
        -e 's/.*"name":"\([^"]*\)","added":false,"problem":"\([^"]*\)".*/  \1: \2/p' "${TMP_DIR}/apps"
    if grep -Eq '"state":"(ready|behind|cli-behind)"' "${TMP_DIR}/apps"; then CONNECTED=1; fi
fi

if [ "$WITH_BROWSER" = "1" ]; then
    say "installing pinned blood-browser binary..."
    if ! "${BIN_DIR}/mktg" browser install </dev/null; then
        say "blood-browser install did not finish cleanly; run \`mktg browser doctor\` to inspect."
    fi
fi

if [ "$CONNECTED" = "1" ]; then
    say 'Next: restart your agent app and say: "Set up marketing for my-site.com"'
else
    WHEN=""
    if [ "$NO_PLUGINS" != "1" ]; then
        say "no agent app has the skills yet. The lines above say why."
        WHEN="when that is done, "
    fi
    say "Next: ${WHEN}run \`${MKTG} update --plugins\`, restart your agent app and say: \"Set up marketing for my-site.com\""
fi
}

main "$@"
