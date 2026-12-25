# Source from blood/ before invoking the pinned compiler directly on Linux.
if [ "${BLOOD_CC:-}" != "$PWD/linux-cc" ]; then
    export STUDIO_CLANG="${BLOOD_CC:-$(command -v clang)}"
    export BLOOD_CC="$PWD/linux-cc"
fi
