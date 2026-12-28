#!/bin/sh
# Sync the pinned upstream context-dot-dev/blood-browser release metadata and SHA-256 hashes.
# Usage: sh scripts/sync-blood-browser.sh <tag>   (example: v0.1.1)
set -eu

REPO="context-dot-dev/blood-browser"

usage() {
    echo "usage: sh scripts/sync-blood-browser.sh <tag>" >&2
    echo "example: sh scripts/sync-blood-browser.sh v0.1.1" >&2
    exit 2
}

[ $# -eq 1 ] || usage
TAG=$1

case "$TAG" in
    v[0-9]*.[0-9]*.[0-9]*) ;;
    *)
        echo "error: tag must look like vX.Y.Z (got '$TAG')" >&2
        exit 2
        ;;
esac

case "$TAG" in
    *[!A-Za-z0-9._+-]*)
        echo "error: tag contains unsafe characters: '$TAG'" >&2
        exit 2
        ;;
esac

VERSION=${TAG#v}
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
PIN_FILE="$ROOT_DIR/blood/core/page/blood-browser.pin.json"
INSTALL_BLOOD="$ROOT_DIR/blood/core/page/blood_browser_install.blood"
BASE_URL="https://github.com/$REPO/releases/download/$TAG"

command -v curl >/dev/null 2>&1 || { echo "error: curl is required" >&2; exit 1; }

TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/sync-blood-browser.XXXXXX")
PIN_STAGE=""
BLOOD_STAGE=""
cleanup() {
    rm -rf "$TMP_DIR"
    [ -n "$PIN_STAGE" ] && rm -f "$PIN_STAGE" || true
    [ -n "$BLOOD_STAGE" ] && rm -f "$BLOOD_STAGE" || true
}
trap cleanup EXIT

SUMS_FILE="$TMP_DIR/SHA256SUMS"
echo "Fetching $BASE_URL/SHA256SUMS ..." >&2
curl -fsSL "$BASE_URL/SHA256SUMS" -o "$SUMS_FILE"

extract_sha() {
    asset=$1
    sha=$(awk -v target="$asset" '$2 == target { print $1; exit }' "$SUMS_FILE")
    case "$sha" in
        [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f])
            printf '%s\n' "$sha"
            ;;
        *)
            echo "error: missing or invalid 64-hex SHA-256 for $asset in SHA256SUMS" >&2
            exit 1
            ;;
    esac
}

SHA_MACOS_ARM64=$(extract_sha "blood-browser-macos-arm64.gz")
SHA_LINUX_X64=$(extract_sha "blood-browser-linux-x64.gz")
SHA_LINUX_ARM64=$(extract_sha "blood-browser-linux-arm64.gz")
SHA_NOTICES=$(extract_sha "NOTICES.txt")

# Resolve the exact commit SHA for the tag via git ls-remote (handles lightweight and annotated tags).
COMMIT=""
if command -v git >/dev/null 2>&1; then
    PEEL=$(git ls-remote "https://github.com/$REPO.git" "refs/tags/$TAG^{}" "refs/tags/$TAG" 2>/dev/null || true)
    COMMIT=$(printf '%s\n' "$PEEL" | awk '/\^\{\}$/ { print $1; found=1; exit } END { if (!found) exit 1 }' || true)
    if [ -z "$COMMIT" ]; then
        COMMIT=$(printf '%s\n' "$PEEL" | awk 'NR == 1 { print $1 }')
    fi
fi
if [ -z "$COMMIT" ]; then
    REF_JSON="$TMP_DIR/ref.json"
    if curl -fsSL "https://api.github.com/repos/$REPO/git/ref/tags/$TAG" -o "$REF_JSON" 2>/dev/null; then
        COMMIT=$(sed -n 's/.*"sha":[[:space:]]*"\([0-9a-f]\{40\}\)".*/\1/p' "$REF_JSON" | head -n 1)
    fi
fi
case "$COMMIT" in
    [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f])
        ;;
    *)
        echo "error: could not resolve 40-hex commit SHA for tag $TAG" >&2
        exit 1
        ;;
esac

PIN_DIR=$(dirname -- "$PIN_FILE")
mkdir -p "$PIN_DIR"
PIN_STAGE="$PIN_DIR/.blood-browser.pin.json.tmp.$$"

cat > "$PIN_STAGE" <<EOF
{
  "repo": "$REPO",
  "version": "$VERSION",
  "tag": "$TAG",
  "commit": "$COMMIT",
  "release_base_url": "$BASE_URL",
  "targets": {
    "macos-arm64": {
      "asset": "blood-browser-macos-arm64.gz",
      "sha256": "$SHA_MACOS_ARM64"
    },
    "linux-x64": {
      "asset": "blood-browser-linux-x64.gz",
      "sha256": "$SHA_LINUX_X64"
    },
    "linux-arm64": {
      "asset": "blood-browser-linux-arm64.gz",
      "sha256": "$SHA_LINUX_ARM64"
    }
  },
  "notices_sha256": "$SHA_NOTICES"
}
EOF

# Verify JSON syntax before atomically swapping into place.
if command -v python3 >/dev/null 2>&1; then
    python3 -m json.tool "$PIN_STAGE" >/dev/null || { rm -f "$PIN_STAGE"; echo "error: invalid JSON generated" >&2; exit 1; }
elif command -v node >/dev/null 2>&1; then
    node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$PIN_STAGE" || { rm -f "$PIN_STAGE"; echo "error: invalid JSON generated" >&2; exit 1; }
elif command -v jq >/dev/null 2>&1; then
    jq empty "$PIN_STAGE" || { rm -f "$PIN_STAGE"; echo "error: invalid JSON generated" >&2; exit 1; }
else
    echo "error: need python3, node, or jq to validate JSON syntax" >&2
    rm -f "$PIN_STAGE"
    exit 1
fi

chmod 644 "$PIN_STAGE"
mv -f "$PIN_STAGE" "$PIN_FILE"

# Keep the compiled-in pin defaults in blood_browser_install.blood synchronized when present.
if [ -f "$INSTALL_BLOOD" ] && grep -q 'BEGIN BLOOD_BROWSER_PIN' "$INSTALL_BLOOD" && grep -q 'END BLOOD_BROWSER_PIN' "$INSTALL_BLOOD"; then
    BLOOD_STAGE="$PIN_DIR/.blood_browser_install.blood.tmp.$$"
    awk \
        -v repo="$REPO" \
        -v version="$VERSION" \
        -v tag="$TAG" \
        -v commit="$COMMIT" \
        -v base_url="$BASE_URL" \
        -v macos="$SHA_MACOS_ARM64" \
        -v lx64="$SHA_LINUX_X64" \
        -v larm64="$SHA_LINUX_ARM64" \
        -v notices="$SHA_NOTICES" '
        /BEGIN BLOOD_BROWSER_PIN/ {
            print
            print "pub const PIN_REPO: str = \"" repo "\""
            print "pub const PIN_VERSION: str = \"" version "\""
            print "pub const PIN_TAG: str = \"" tag "\""
            print "pub const PIN_COMMIT: str = \"" commit "\""
            print "pub const PIN_RELEASE_BASE_URL: str = \"" base_url "\""
            print "pub const PIN_SHA256_MACOS_ARM64: str = \"" macos "\""
            print "pub const PIN_SHA256_LINUX_X64: str = \"" lx64 "\""
            print "pub const PIN_SHA256_LINUX_ARM64: str = \"" larm64 "\""
            print "pub const PIN_NOTICES_SHA256: str = \"" notices "\""
            skip = 1
            next
        }
        /END BLOOD_BROWSER_PIN/ {
            skip = 0
            print
            next
        }
        !skip { print }
    ' "$INSTALL_BLOOD" > "$BLOOD_STAGE"
    chmod 644 "$BLOOD_STAGE"
    mv -f "$BLOOD_STAGE" "$INSTALL_BLOOD"
fi

echo "Updated $PIN_FILE to $REPO $TAG ($COMMIT)."
if command -v git >/dev/null 2>&1 && git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo ""
    git -C "$ROOT_DIR" diff -- blood/core/page/blood-browser.pin.json blood/core/page/blood_browser_install.blood || true
fi

cat <<EOF

Next steps before committing:
  1. Check upstream NOTICES.txt ($BASE_URL/NOTICES.txt) and update THIRD_PARTY_NOTICES.md if any notices changed.
  2. Run Blood verification and unit tests:
       cd blood && BLOOD_TOOLCHAIN=0.0.19 blood check && BLOOD_TOOLCHAIN=0.0.19 blood test core/page core/sources/blood_browser_tests.blood && ./lint.sh
  3. Run CDP and /v1/render smoke tests against the synced blood-browser $TAG binary.
EOF
