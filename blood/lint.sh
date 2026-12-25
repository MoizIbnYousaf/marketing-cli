#!/bin/sh
# `blood lint` also reads Blood's own packages. This shows what it says about ours, and fails when it says something.
cd "$(dirname "$0")" || exit 2
sh ./pack-stamps.sh || exit 1
said=$(blood lint 2>&1)
code=$?
# 1 is a finding, and the packages always have one. Anything else, and any refusal, means that it did not read all of ours.
if [ $code -gt 1 ] || printf '%s\n' "$said" | grep -E '^error|rejected|unsupported construct'; then
  printf '%s\n' "$said" | tail -5 >&2
  exit 2
fi
printf '%s\n' "$said" | grep -E '^(ground|core|mktg|server|try|app|studio)[./]'
[ $? -eq 1 ]
