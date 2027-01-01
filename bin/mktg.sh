#!/bin/sh
":" /* A shell runs what follows. Yarn 2 and newer start every command with Node, which skips to the last lines.
# Starts the native mktg of this computer, which npm installs as a package of its own beside this one.
# Node takes longer to start than mktg takes to answer, so it only runs when no program is found here:
# mktg.cjs looks further and says what to do.
here=$0
case $here in *"/"*) ;; *) here=./$here ;; esac
# The command is a link to this file, and a link may lead to another one.
while [ -L "$here" ]; do
  to=$(readlink "$here") || break
  case $to in
    /*) here=$to ;;
    *) here=${here%/*}/$to ;;
  esac
done
root=$(CDPATH='' cd -P -- "${here%/*}/.." && pwd -P)
case $(uname -sm) in
  "Darwin arm64") target=darwin-arm64 ;;
  "Linux x86_64") target=linux-x64 ;;
  "Linux aarch64" | "Linux arm64") target=linux-arm64 ;;
  *) target=none ;;
esac
# Linux has to bring a new glibc and some libraries. Only names are looked at here, which costs nothing. Where one is not in
# its usual place, why.sh tries a start and says what is missing.
is_ready() {
  case $target in
    linux-x64) loader=/lib64/ld-linux-x86-64.so.2 libs=/usr/lib/x86_64-linux-gnu cpu=amd64 ;;
    linux-arm64) loader=/lib/ld-linux-aarch64.so.1 libs=/usr/lib/aarch64-linux-gnu cpu=arm64 ;;
    *) return 0 ;;
  esac
  [ -e "$loader" ] || return 1
  [ -d "$libs" ] || libs=/usr/lib64
  for name in stdc++.so.6 pangoft2-1.0.so.0 pango-1.0.so.0 gobject-2.0.so.0 glib-2.0.so.0 harfbuzz.so.0 pixman-1.so.0 z.so.1 \
    fontconfig.so.1 freetype.so.6 png16.so.16 webp.so.7 curl.so.4 sqlite3.so.0 crypto.so.3 brotlidec.so.1; do
    [ -e "$libs/lib$name" ] || return 1
  done
  # Debian and Ubuntu gave this package its new name after glibc 2.38. Any other system is asked.
  [ -e "/var/lib/dpkg/info/libglib2.0-0t64:$cpu.list" ] && return 0
  version=$(getconf GNU_LIBC_VERSION 2>/dev/null)
  [ "${version#glibc 2.}" -ge 35 ] 2>/dev/null
}
# npm -g keeps it inside this package. A project, pnpm and bun keep it next to this package.
for near in "$root/node_modules" "${root%/*}"; do
  program=$near/@moizibnyousaf/marketing-cli-$target/bin/mktg
  if [ -f "$program" ] && [ -x "$program" ]; then
    is_ready || sh "$root/bin/why.sh" "$program" || exit 1
    if [ -z "${MKTG_CLI_ROOT:-}" ] && [ -f "$root/skills-manifest.json" ]; then
      MKTG_CLI_ROOT=$root
      export MKTG_CLI_ROOT
    fi
    exec "$program" "$@"
  fi
done
exec node "$root/bin/mktg.cjs" "$@"
: <<'//'
*/
require("./mktg.cjs");
//
