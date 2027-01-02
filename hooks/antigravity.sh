#!/bin/sh
# Antigravity runs this when a session starts, from ../hooks.json. It starts a hook in the plugin's own folder, names the
# project in JSON on stdin, and wants JSON back: https://antigravity.google/docs/hooks/
# What is said is the same as in Claude Code. It never fails a session: every path exits 0 with an answer.

project=$(tr -d '\r\n' | sed -nE 's/.*"cwd"[[:space:]]*:[[:space:]]*"(([^"\\]|\\.)*)".*/\1/p' | sed -E 's/\\(.)/\1/g')
said=
if [ -n "$project" ] && [ -d "$project" ]; then
  here=$(cd "$(dirname "$0")" && pwd)
  said=$(cd "$project" && sh "$here/session-start.sh" antigravity)
fi
if [ -z "$said" ]; then
  echo '{}'
  exit 0
fi
# As one JSON text: no signs that a terminal acts on, and every backslash, quote and new line written out.
text=$(printf '%s\n' "$said" | tr '\t' ' ' | tr -d '\000-\011\013-\037' | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | awk 'NR > 1 { printf "\\n" } { printf "%s", $0 }')
printf '{"injectSteps":[{"systemMessage":{"systemMessage":"%s"}}]}\n' "$text"
exit 0
