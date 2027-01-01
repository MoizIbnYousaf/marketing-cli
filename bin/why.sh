#!/bin/sh
# Why the native mktg does not start on this Linux, in plain words: sh why.sh <program>
# Says nothing and ends with 0 when it does start. mktg.sh and mktg.cjs ask it, and only when a start failed or may fail.
program=$1
said=$("$program" --version 2>&1 </dev/null) && exit 0
say() { printf 'mktg: %s\n' "$1" >&2; }

# --- The same as in install.sh, which has to work alone. scripts/verify-bundle.mjs compares them.

# Ends with 1 and says why when no mktg can run on this Linux. It was built to run on glibc 2.35.
is_new_enough() {
    has=$({ getconf GNU_LIBC_VERSION || ldd --version; } 2>/dev/null | sed -n '1s/.*[^0-9.]\([0-9][0-9]*\.[0-9][0-9]*\).*/\1/p')
    case $has in
        2.*) [ "${has#2.}" -lt 35 ] || return 0; has="has glibc $has" ;;
        *) set -- /lib/ld-musl-*; [ -e "$1" ] || return 0; has="has musl instead of glibc" ;;
    esac
    name=$(sed -n 's/^PRETTY_NAME="\{0,1\}\([^"]*\).*/\1/p' /etc/os-release 2>/dev/null)
    say "cannot run on ${name:-this system}. It needs glibc 2.35 or newer, and this system $has."
    say "It runs on Ubuntu 22.04, Debian 12, Fedora 39 and newer ones. In Docker, take node:22 or ubuntu:24.04."
    return 1
}

# Names the libraries that the program does not find, and the command that gets them. Ends with 1 when it finds all.
name_missing() {
    missing=$(ldd "$1" 2>/dev/null | sed -n 's/^[[:space:]]*\([^ ]*\) => not found.*/\1/p' | sort -u)
    [ -n "$missing" ] || return 1
    say "cannot start yet. This system lacks: $(echo $missing)"
    sudo="sudo "
    [ "$(id -u)" != 0 ] || sudo=""
    if command -v apt-get >/dev/null 2>&1; then
        say "Get them with: ${sudo}apt-get update && ${sudo}apt-get install -y libpangoft2-1.0-0 libpango-1.0-0 libglib2.0-0 libharfbuzz0b libpixman-1-0 libfontconfig1 libfreetype6 libpng16-16 libwebp7 libcurl4 libssl3 libsqlite3-0 libbrotli1 libstdc++6 zlib1g"
    elif command -v dnf >/dev/null 2>&1; then
        wanted=
        for lib in $missing; do wanted="$wanted '$lib()(64bit)'"; done
        say "Get them with: ${sudo}dnf install -y$wanted"
    else
        say "Get them with the package manager of this system."
    fi
}

# --- Up to here

is_new_enough || exit 1
name_missing "$program" && { say "Then run mktg again."; exit 1; }
printf '%s\n' "$said" >&2
say "cannot start on this system. Please send the lines above to https://github.com/MoizIbnYousaf/marketing-cli/issues"
exit 1
