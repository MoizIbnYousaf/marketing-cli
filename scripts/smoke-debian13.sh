#!/bin/sh
# Run a Linux mktg binary inside debian:13 and require `mktg --version` to succeed.
# Usage: scripts/smoke-debian13.sh path/to/mktg
set -eu
BIN="${1:-}"
if [ -z "$BIN" ] || [ ! -x "$BIN" ]; then
    echo "usage: scripts/smoke-debian13.sh path/to/mktg" >&2
    exit 2
fi
docker_cmd() {
    if docker info >/dev/null 2>&1; then
        docker "$@"
    elif command -v sudo >/dev/null 2>&1 && sudo docker info >/dev/null 2>&1; then
        sudo docker "$@"
    else
        echo "docker is required for the Debian 13 smoke test" >&2
        exit 2
    fi
}
if ! command -v docker >/dev/null 2>&1; then
    echo "docker is required for the Debian 13 smoke test" >&2
    exit 2
fi

BIN_DIR="$(CDPATH= cd -- "$(dirname "$BIN")" && pwd)"
BIN_NAME="$(basename "$BIN")"

docker_cmd run --rm --init \
    -v "${BIN_DIR}:/opt/mktg:ro" \
    debian:13 \
    bash -lc "
        set -eu
        export DEBIAN_FRONTEND=noninteractive
        apt-get update -qq
        apt-get install -y -qq --no-install-recommends \
            libpangoft2-1.0-0 libpango-1.0-0 libglib2.0-0t64 libharfbuzz0b \
            libpixman-1-0 libfontconfig1 libfreetype6 libpng16-16t64 libwebp7 \
            libcurl4t64 libsqlite3-0 libbrotli1 libstdc++6 ca-certificates \
            >/dev/null
        echo \"Debian \$(. /etc/os-release; echo \$VERSION_ID) \$(uname -m)\"
        if command -v ldd >/dev/null 2>&1; then
            missing=\$(ldd /opt/mktg/${BIN_NAME} | awk '/not found/ { print }' || true)
            if [ -n \"\$missing\" ]; then
                echo \"missing shared libraries:\" >&2
                printf '%s\n' \"\$missing\" >&2
                exit 1
            fi
        fi
        /opt/mktg/${BIN_NAME} --version
    "
