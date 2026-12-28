# Source from blood/ before invoking the pinned compiler directly on Linux.
if [ "${BLOOD_CC:-}" != "$PWD/clang-linux" ]; then
    export STUDIO_CLANG="${BLOOD_CC:-$(command -v clang)}"
    export BLOOD_CC="$PWD/clang-linux"
fi
