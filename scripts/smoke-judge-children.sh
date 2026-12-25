#!/bin/sh
# A detached Studio, its short-lived opener and a separate sibling.
set -eu
base=$(cd "$(dirname "$0")" && pwd)
root=$(mktemp -d)
sleep 60 &
sibling=$!
cleanup() {
    kill "$sibling" 2>/dev/null || :
    wait "$sibling" 2>/dev/null || :
    rm -rf -- "$root"
}
trap cleanup EXIT
cd "$root"
clang -std=c17 -Wall -Wextra -Werror -O2 "$base/judge-children.c" -o reap
cat > fixture <<'EOF'
#!/bin/sh
set -eu
setsid sh -c 'echo "$$" > detached; exec sleep 60' &
sh -c 'sh -c "echo \$\$ > opener" &'
while [ ! -s detached ] || [ ! -s opener ]; do sleep 0.01; done
sleep 0.2
test ! -e "/proc/$(cat opener)"
exit 17
EOF
result=0
./reap sh fixture || result=$?
test "$result" = 17
test ! -e "/proc/$(cat detached)"
test ! -e "/proc/$(cat opener)"
kill -0 "$sibling"
./reap true
./reap sh -c 'echo $$ > alive; exec sleep 60' &
supervisor=$!
while [ ! -s alive ]; do sleep 0.01; done
kill -TERM "$supervisor"
wait "$supervisor" || result=$?
test "$result" = 143
test ! -e "/proc/$(cat alive)"
kill -0 "$sibling"
echo 'PASS judge exit code, detached children, opener, termination and sibling isolation'
