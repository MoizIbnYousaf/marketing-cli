#!/bin/sh
# Run a Linux mktg binary inside the oldest systems that it is for, and a new one, and require `mktg --version`,
# the start of a set-up and an answer from Studio there.
# Usage: scripts/smoke-older-linux.sh path/to/mktg [image ...]
set -eu
BIN="${1:-}"
if [ -z "$BIN" ] || [ ! -x "$BIN" ]; then
    echo "usage: scripts/smoke-older-linux.sh path/to/mktg [image ...]" >&2
    exit 2
fi
shift
[ "$#" -gt 0 ] || set -- ubuntu:22.04 debian:12 debian:13
if ! command -v docker >/dev/null 2>&1; then
    echo "docker is required for the smoke test on older Linux systems" >&2
    exit 2
fi
docker_cmd() {
    if docker info >/dev/null 2>&1; then
        docker "$@"
    elif command -v sudo >/dev/null 2>&1 && sudo docker info >/dev/null 2>&1; then
        sudo docker "$@"
    else
        echo "docker is required for the smoke test on older Linux systems" >&2
        exit 2
    fi
}

BIN_DIR="$(CDPATH='' cd -- "$(dirname "$BIN")" && pwd)"
BIN_NAME="$(basename "$BIN")"

for image in "$@"; do
    docker_cmd run --rm --init -v "${BIN_DIR}:/opt/mktg:ro" -e "PROGRAM=${BIN_NAME}" "$image" sh -c '
        set -eu
        export DEBIAN_FRONTEND=noninteractive
        . /etc/os-release
        apt-get update -qq
        new=""
        if apt-cache show libglib2.0-0t64 >/dev/null 2>&1; then new=t64; fi
        apt-get install -y -qq --no-install-recommends \
            libpangoft2-1.0-0 libpango-1.0-0 "libglib2.0-0$new" libharfbuzz0b \
            libpixman-1-0 libfontconfig1 libfreetype6 "libpng16-16$new" libwebp7 \
            "libcurl4$new" libsqlite3-0 libbrotli1 libstdc++6 ca-certificates curl >/dev/null 2>&1
        # Every name that the program needs, and not only those of the first step.
        lost=$(ldd -r "/opt/mktg/$PROGRAM" 2>&1 | grep -E "not found|undefined symbol" || true)
        if [ -n "$lost" ]; then
            printf "%s %s lacks:\n%s\n" "$ID" "$VERSION_ID" "$lost" >&2
            exit 1
        fi
        mkdir -p /tmp/shop && cd /tmp/shop
        cp "/opt/mktg/$PROGRAM" /tmp/mktg
        said=$(/tmp/mktg --version)
        /tmp/mktg start "I sell coffee that I roast every Tuesday" --json >/tmp/start.json
        /tmp/mktg studio --no-open --json >/tmp/studio.json
        port=$(grep -o "localhost:[0-9]*" /tmp/studio.json | head -n 1)
        curl -fsS "http://$port/api/health" >/dev/null
        curl -fsS "http://$port/" | grep -qi "<html"
        /tmp/mktg studio --close >/dev/null
        echo "ok: $ID $VERSION_ID $(uname -m), $said"
    '
done
