#!/bin/sh
# Compare the installer served at marketing-cli.com with the repo copy.
# The repository install.sh is the source of truth. Exit 1 when they differ.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
HOSTED_URL="${MKTG_HOSTED_INSTALL_URL:-https://www.marketing-cli.com/install.sh}"
REPO_FILE="${ROOT}/install.sh"
TMP="$(mktemp "${TMPDIR:-/tmp}/mktg-install-hosted.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

if [ ! -f "$REPO_FILE" ]; then
    echo "missing $REPO_FILE" >&2
    exit 1
fi

curl -fsSL --retry 3 "$HOSTED_URL" -o "$TMP" || {
    echo "could not download $HOSTED_URL" >&2
    exit 1
}

if cmp -s "$REPO_FILE" "$TMP"; then
    echo "hosted install.sh matches the repository copy"
    exit 0
fi

echo "hosted install.sh differs from the repository copy" >&2
echo "repo:   $REPO_FILE" >&2
echo "hosted: $HOSTED_URL" >&2
echo "The website copy is published outside this repository. Update marketing-cli.com so it serves install.sh from this repo." >&2
if command -v diff >/dev/null 2>&1; then
    diff -u "$REPO_FILE" "$TMP" | head -n 80 >&2 || true
fi
exit 1
