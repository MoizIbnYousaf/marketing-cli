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
mkdir -p "$INSTALL_PARENT" "$BIN_DIR"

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
curl -fsSL --retry 3 "${BASE_URL}/SHA256SUMS.txt" -o "$SUMS_FILE" \
    || die "could not download ${BASE_URL}/SHA256SUMS.txt"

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
curl -fsSL --retry 3 "${BASE_URL}/${ARCHIVE}" -o "$ARCHIVE_FILE" \
    || die "could not download ${BASE_URL}/${ARCHIVE}"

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
    printf 'mktg: error: the installed binary failed to start.\n' >&2
    if [ -s "${TMP_DIR}/mktg-version.err" ]; then
        cat "${TMP_DIR}/mktg-version.err" >&2
    fi
    if command -v ldd >/dev/null 2>&1; then
        missing="$(ldd "${INSTALL_DIR}/bin/mktg" 2>/dev/null | awk '/not found/ { print $1 }' || true)"
        if [ -n "$missing" ]; then
            printf 'mktg: missing shared libraries:\n' >&2
            printf '%s\n' "$missing" | sed 's/^/  /' >&2
        fi
    fi
    printf 'mktg: Linux needs glibc and the runtime libraries listed in docs/PACKAGING.md.\n' >&2
    printf 'mktg: On Debian/Ubuntu: sudo apt-get install -y libpangoft2-1.0-0 libpango-1.0-0 libglib2.0-0t64 libharfbuzz0b libpixman-1-0 libfontconfig1 libfreetype6 libpng16-16t64 libwebp7 libcurl4t64 libsqlite3-0 libbrotli1 libstdc++6\n' >&2
    printf 'mktg: Then run: %s --version\n' "${BIN_DIR}/mktg" >&2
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

case ":${PATH}:" in
    *":${BIN_DIR}:"*)
        ACTIVE_MKTG="$(command -v mktg 2>/dev/null || true)"
        if [ -n "$ACTIVE_MKTG" ] && [ "$ACTIVE_MKTG" != "${BIN_DIR}/mktg" ]; then
            say "warning: ${ACTIVE_MKTG} comes before ${BIN_DIR}/mktg on PATH and will shadow this install."
            say "put ${BIN_DIR} earlier on PATH (or remove ${ACTIVE_MKTG}) so \`mktg\` uses this version."
        fi
        ;;
    *)
        say "warning: ${BIN_DIR} is not on your PATH."
        say "add this line to your shell profile (~/.zshrc or ~/.bashrc):"
        printf '  export PATH="%s:$PATH"\n' "$BIN_DIR"
        ;;
esac

if [ "$NO_PLUGINS" != "1" ]; then
    say "connecting marketing-cli plugins to detected agent apps..."
    if ! "${BIN_DIR}/mktg" update --plugins </dev/null; then
        say "plugin registration did not finish cleanly; run \`mktg update --plugins\` to inspect."
    fi
fi

if [ "$WITH_BROWSER" = "1" ]; then
    say "installing pinned blood-browser binary..."
    if ! "${BIN_DIR}/mktg" browser install </dev/null; then
        say "blood-browser install did not finish cleanly; run \`mktg browser doctor\` to inspect."
    fi
fi

say 'Next: restart your agent app and say: "Set up marketing for my-site.com"'
}

main "$@"
