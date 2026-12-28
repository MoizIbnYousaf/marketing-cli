#!/bin/sh
# Sync and track the pinned upstream context-dot-dev/blood-browser release metadata and SHA-256 hashes.
#
# Usage:
#   sh scripts/sync-blood-browser.sh --check [--json]   Compare pinned version against upstream latest
#   sh scripts/sync-blood-browser.sh --latest           Sync pinned manifest to upstream latest release
#   sh scripts/sync-blood-browser.sh <tag>              Sync pinned manifest to an explicit tag (e.g. v0.1.11)
#
# Exit codes:
#   0   Up to date (--check) or sync completed successfully
#   10  Upstream update available (--check)
#   1   Network, API, checksum, or validation error
#   2   Invalid arguments or unsafe tag format
set -eu

REPO="context-dot-dev/blood-browser"
API_LATEST_URL="https://api.github.com/repos/$REPO/releases/latest"

usage() {
    cat >&2 <<'EOF'
usage:
  sh scripts/sync-blood-browser.sh --check [--json]
  sh scripts/sync-blood-browser.sh --latest
  sh scripts/sync-blood-browser.sh <tag>

examples:
  sh scripts/sync-blood-browser.sh --check
  sh scripts/sync-blood-browser.sh --check --json
  sh scripts/sync-blood-browser.sh --latest
  sh scripts/sync-blood-browser.sh v0.1.11

exit codes:
  0   up to date (--check) or sync completed
  10  upstream update available (--check)
  1   network, API, checksum, or validation error
  2   invalid arguments
EOF
}

MODE=""
JSON_OUTPUT=0
TAG=""

while [ $# -gt 0 ]; do
    case "$1" in
        -h|--help)
            usage
            exit 0
            ;;
        --check)
            if [ -n "$MODE" ] && [ "$MODE" != "check" ]; then
                echo "error: cannot combine --check with $MODE" >&2
                usage
                exit 2
            fi
            MODE="check"
            ;;
        --latest)
            if [ -n "$MODE" ] && [ "$MODE" != "latest" ]; then
                echo "error: cannot combine --latest with $MODE" >&2
                usage
                exit 2
            fi
            MODE="latest"
            ;;
        --json)
            JSON_OUTPUT=1
            ;;
        -*)
            echo "error: unknown option '$1'" >&2
            usage
            exit 2
            ;;
        *)
            if [ -n "$MODE" ] || [ -n "$TAG" ]; then
                echo "error: unexpected argument '$1'" >&2
                usage
                exit 2
            fi
            MODE="tag"
            TAG=$1
            ;;
    esac
    shift
done

if [ -z "$MODE" ]; then
    usage
    exit 2
fi

if [ "$JSON_OUTPUT" -eq 1 ] && [ "$MODE" != "check" ]; then
    echo "error: --json is only supported with --check" >&2
    usage
    exit 2
fi

validate_tag() {
    candidate=$1
    case "$candidate" in
        v[0-9]*.[0-9]*.[0-9]*) ;;
        *)
            echo "error: tag must look like vX.Y.Z (got '$candidate')" >&2
            exit 2
            ;;
    esac
    case "$candidate" in
        *[!A-Za-z0-9._+-]*|*..*|*/*)
            echo "error: tag contains unsafe characters: '$candidate'" >&2
            exit 2
            ;;
    esac
}

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
PIN_FILE="$ROOT_DIR/blood/core/page/blood-browser.pin.json"
INSTALL_BLOOD="$ROOT_DIR/blood/core/page/blood_browser_install.blood"

command -v curl >/dev/null 2>&1 || { echo "error: curl is required" >&2; exit 1; }

if command -v python3 >/dev/null 2>&1; then
    JSON_TOOL="python3"
elif command -v node >/dev/null 2>&1; then
    JSON_TOOL="node"
elif command -v jq >/dev/null 2>&1; then
    JSON_TOOL="jq"
else
    echo "error: python3, node, or jq is required" >&2
    exit 1
fi

TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/sync-blood-browser.XXXXXX")
PIN_STAGE=""
BLOOD_STAGE=""
cleanup() {
    rm -rf "$TMP_DIR"
    [ -n "$PIN_STAGE" ] && rm -f "$PIN_STAGE" || true
    [ -n "$BLOOD_STAGE" ] && rm -f "$BLOOD_STAGE" || true
}
trap cleanup EXIT

CURL_AUTH_CFG=""
AUTH_TOKEN="${GITHUB_TOKEN:-${GH_TOKEN:-}}"
if [ -n "$AUTH_TOKEN" ]; then
    CURL_AUTH_CFG="$TMP_DIR/curl-auth.cfg"
    (
        umask 077
        printf 'header = "Authorization: Bearer %s"\n' "$AUTH_TOKEN" > "$CURL_AUTH_CFG"
    )
fi

github_api_get() {
    url=$1
    out=$2
    if [ -n "$CURL_AUTH_CFG" ]; then
        curl -fsSL \
            --retry 3 --retry-delay 2 \
            --connect-timeout 15 --max-time 30 \
            -H "Accept: application/vnd.github+json" \
            -H "X-GitHub-Api-Version: 2022-11-28" \
            -H "User-Agent: marketing-cli-blood-browser-sync" \
            -K "$CURL_AUTH_CFG" \
            "$url" -o "$out"
    else
        curl -fsSL \
            --retry 3 --retry-delay 2 \
            --connect-timeout 15 --max-time 30 \
            -H "Accept: application/vnd.github+json" \
            -H "X-GitHub-Api-Version: 2022-11-28" \
            -H "User-Agent: marketing-cli-blood-browser-sync" \
            "$url" -o "$out"
    fi
}

json_get() {
    file=$1
    key=$2
    case "$JSON_TOOL" in
        python3)
            python3 - "$file" "$key" <<'PY'
import json, sys
with open(sys.argv[1], "r", encoding="utf-8") as fh:
    data = json.load(fh)
cur = data
for part in sys.argv[2].split("."):
    if isinstance(cur, dict) and part in cur:
        cur = cur[part]
    else:
        cur = ""
        break
print("" if cur is None else str(cur))
PY
            ;;
        node)
            node -e '
const fs = require("node:fs");
const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
let cur = data;
for (const part of process.argv[2].split(".")) {
  if (cur && typeof cur === "object" && Object.prototype.hasOwnProperty.call(cur, part)) {
    cur = cur[part];
  } else {
    cur = "";
    break;
  }
}
console.log(cur == null ? "" : String(cur));
' "$file" "$key"
            ;;
        jq)
            jq -r ".$key // empty" "$file"
            ;;
    esac
}

json_validate() {
    file=$1
    case "$JSON_TOOL" in
        python3) python3 -m json.tool "$file" >/dev/null ;;
        node) node -e 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))' "$file" ;;
        jq) jq empty "$file" ;;
    esac
}

emit_check_json() {
    cur_ver=$1
    cur_tag=$2
    lat_ver=$3
    lat_tag=$4
    status=$5
    upd=$6
    rel_url=$7
    pub_at=$8
    case "$JSON_TOOL" in
        python3)
            python3 - "$REPO" "$cur_ver" "$cur_tag" "$lat_ver" "$lat_tag" "$status" "$upd" "$rel_url" "$pub_at" <<'PY'
import json, sys
print(json.dumps({
    "repo": sys.argv[1],
    "current_version": sys.argv[2],
    "current_tag": sys.argv[3],
    "latest_version": sys.argv[4],
    "latest_tag": sys.argv[5],
    "status": sys.argv[6],
    "update_available": sys.argv[7] == "true",
    "release_url": sys.argv[8],
    "published_at": sys.argv[9],
}, indent=2))
PY
            ;;
        node)
            node -e '
console.log(JSON.stringify({
  repo: process.argv[1],
  current_version: process.argv[2],
  current_tag: process.argv[3],
  latest_version: process.argv[4],
  latest_tag: process.argv[5],
  status: process.argv[6],
  update_available: process.argv[7] === "true",
  release_url: process.argv[8],
  published_at: process.argv[9],
}, null, 2));
' "$REPO" "$cur_ver" "$cur_tag" "$lat_ver" "$lat_tag" "$status" "$upd" "$rel_url" "$pub_at"
            ;;
        jq)
            jq -n \
                --arg repo "$REPO" \
                --arg cur_ver "$cur_ver" \
                --arg cur_tag "$cur_tag" \
                --arg lat_ver "$lat_ver" \
                --arg lat_tag "$lat_tag" \
                --arg status "$status" \
                --argjson upd "$upd" \
                --arg rel_url "$rel_url" \
                --arg pub_at "$pub_at" \
                '{
                    repo: $repo,
                    current_version: $cur_ver,
                    current_tag: $cur_tag,
                    latest_version: $lat_ver,
                    latest_tag: $lat_tag,
                    status: $status,
                    update_available: $upd,
                    release_url: $rel_url,
                    published_at: $pub_at
                }'
            ;;
    esac
}

LATEST_JSON="$TMP_DIR/latest.json"
LATEST_TAG=""
LATEST_VERSION=""
LATEST_URL=""
LATEST_PUBLISHED_AT=""

fetch_latest_release() {
    github_api_get "$API_LATEST_URL" "$LATEST_JSON" || {
        echo "error: failed to fetch latest release from $API_LATEST_URL" >&2
        exit 1
    }
    LATEST_TAG=$(json_get "$LATEST_JSON" "tag_name")
    LATEST_URL=$(json_get "$LATEST_JSON" "html_url")
    LATEST_PUBLISHED_AT=$(json_get "$LATEST_JSON" "published_at")
    if [ -z "$LATEST_TAG" ]; then
        echo "error: upstream release response missing tag_name" >&2
        exit 1
    fi
    validate_tag "$LATEST_TAG"
    LATEST_VERSION=${LATEST_TAG#v}
    if [ -z "$LATEST_URL" ]; then
        LATEST_URL="https://github.com/$REPO/releases/tag/$LATEST_TAG"
    fi
}

if [ "$MODE" = "check" ]; then
    if [ ! -f "$PIN_FILE" ]; then
        echo "error: pin file not found at $PIN_FILE" >&2
        exit 1
    fi
    CURRENT_VERSION=$(json_get "$PIN_FILE" "version")
    CURRENT_TAG=$(json_get "$PIN_FILE" "tag")
    if [ -z "$CURRENT_VERSION" ]; then
        echo "error: pin file $PIN_FILE missing version field" >&2
        exit 1
    fi
    if [ -z "$CURRENT_TAG" ]; then
        CURRENT_TAG="v$CURRENT_VERSION"
    fi

    fetch_latest_release

    if [ "$CURRENT_VERSION" = "$LATEST_VERSION" ] && [ "$CURRENT_TAG" = "$LATEST_TAG" ]; then
        STATUS="up-to-date"
        UPDATE_AVAILABLE="false"
        EXIT_CODE=0
    else
        STATUS="update-available"
        UPDATE_AVAILABLE="true"
        EXIT_CODE=10
    fi

    if [ "$JSON_OUTPUT" -eq 1 ]; then
        emit_check_json \
            "$CURRENT_VERSION" \
            "$CURRENT_TAG" \
            "$LATEST_VERSION" \
            "$LATEST_TAG" \
            "$STATUS" \
            "$UPDATE_AVAILABLE" \
            "$LATEST_URL" \
            "$LATEST_PUBLISHED_AT"
    else
        echo "repo:    $REPO"
        echo "current: $CURRENT_TAG ($CURRENT_VERSION)"
        echo "latest:  $LATEST_TAG ($LATEST_VERSION)"
        echo "status:  $STATUS"
        echo "release: $LATEST_URL"
        if [ "$EXIT_CODE" -eq 10 ]; then
            echo "next:    sh scripts/sync-blood-browser.sh --latest"
        fi
    fi
    exit "$EXIT_CODE"
fi

if [ "$MODE" = "latest" ]; then
    fetch_latest_release
    TAG="$LATEST_TAG"
    echo "Resolved latest upstream release: $TAG ($LATEST_URL)" >&2
else
    validate_tag "$TAG"
fi

VERSION=${TAG#v}
BASE_URL="https://github.com/$REPO/releases/download/$TAG"

SUMS_FILE="$TMP_DIR/SHA256SUMS"
echo "Fetching $BASE_URL/SHA256SUMS ..." >&2
curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 --max-time 60 "$BASE_URL/SHA256SUMS" -o "$SUMS_FILE"

extract_sha() {
    asset=$1
    sha=$(tr -d '\r' < "$SUMS_FILE" | awk -v target="$asset" '{
        name = $2
        sub(/^\*/, "", name)
        if (name == target) {
            print tolower($1)
            exit
        }
    }')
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
    if github_api_get "https://api.github.com/repos/$REPO/git/ref/tags/$TAG" "$REF_JSON" 2>/dev/null; then
        OBJ_TYPE=$(json_get "$REF_JSON" "object.type")
        OBJ_SHA=$(json_get "$REF_JSON" "object.sha")
        if [ "$OBJ_TYPE" = "tag" ] && [ -n "$OBJ_SHA" ]; then
            TAG_JSON="$TMP_DIR/tag.json"
            if github_api_get "https://api.github.com/repos/$REPO/git/tags/$OBJ_SHA" "$TAG_JSON" 2>/dev/null; then
                COMMIT=$(json_get "$TAG_JSON" "object.sha")
            fi
        else
            COMMIT="$OBJ_SHA"
        fi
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
if ! json_validate "$PIN_STAGE"; then
    rm -f "$PIN_STAGE"
    echo "error: invalid JSON generated" >&2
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
       cd blood && BLOOD_TOOLCHAIN=0.0.25 blood check && BLOOD_TOOLCHAIN=0.0.25 blood test core/page core/sources/blood_browser_tests.blood && ./lint.sh
  3. Run CDP and /v1/render smoke tests against the synced blood-browser $TAG binary.
EOF
