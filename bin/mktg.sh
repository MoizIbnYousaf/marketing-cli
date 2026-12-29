#!/bin/sh
# Starts the native mktg of this computer, which npm installs as a package of its own beside this one.
# Node takes longer to start than mktg takes to answer, so it only runs when no program is found here:
# mktg.cjs looks further and says what to do.
here=$0
case $here in */*) ;; *) here=./$here ;; esac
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
# npm -g keeps it inside this package. A project, pnpm and bun keep it next to this package.
for near in "$root/node_modules" "${root%/*}"; do
  program=$near/@moizibnyousaf/marketing-cli-$target/bin/mktg
  if [ -f "$program" ] && [ -x "$program" ]; then
    if [ -z "${MKTG_CLI_ROOT:-}" ] && [ -f "$root/skills-manifest.json" ]; then
      MKTG_CLI_ROOT=$root
      export MKTG_CLI_ROOT
    fi
    exec "$program" "$@"
  fi
done
exec node "$root/bin/mktg.cjs" "$@"
