#!/bin/sh
# The tests of today's check of a page, with the one in Blood in its place:
#   E2E_CHROMIUM=<a browser> blood/try/page/judge.sh [file ...]
# Build it first, in blood/: blood build page.main -o bin/page
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../.." && pwd)
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
[ $# -gt 0 ] || set -- ./tests/page-check/look-at.test.ts ./tests/page-check/lavish.test.ts ./tests/page-check/says.test.ts
cd "$ROOT" && HOME="$W" MKTG_PAGE="$ROOT/blood/bin/page" MKTG_TEST_BROWSER="$E2E_CHROMIUM" bun test --preload "$HERE/bridge.ts" --timeout 90000 "$@"
