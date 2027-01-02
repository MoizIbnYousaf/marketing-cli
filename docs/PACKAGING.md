# Multi-Architecture Native Binary Packaging

`marketing-cli` compiles to a native Blood binary (`mktg`, plus the Marketing Studio entrypoint `mktg-studio` / `studio`). Shipping a single host binary directly inside `package.json#bin` breaks users on other operating systems and CPU architectures.

This document defines the multi-architecture release matrix, archive layout, verification rules, and distribution channels.

## Target Matrix

| Target ID | OS / Arch | Runtime Requirements | Build Environment |
| --- | --- | --- | --- |
| `darwin-arm64` | macOS 15+ Apple Silicon | Native AppKit / Metal (desktop window, full-pixel `com.moiz.mktg.studio` Rex 1.1 block, `mktg studio --rex`, `/audio` companion; zero Node/Bun required) | macOS arm64 host + Blood 0.0.26 |
| `linux-x64` | Linux x86-64 (glibc 2.35+, built on Ubuntu 24.04) | Headless static-linked Cairo/Pango/litehtml plus static libjpeg-turbo and ICU. Runtime shared libraries: Pango, GLib, HarfBuzz, Pixman, Fontconfig, FreeType, libpng, libwebp, libcurl, SQLite, Brotli, OpenSSL, libstdc++. No distro `libjpeg.so.8` or ICU 74 requirement. Full-pixel Studio, zero X11/Wayland/GPU. | Linux x86_64 host + Blood 0.0.26 |
| `linux-arm64` | Linux aarch64 (glibc 2.35+, built on Ubuntu 24.04) | Same runtime as `linux-x64`, with `BLOOD_CPU=generic`. | Linux arm64 host + Blood 0.0.26 |

All targets include the high-speed video engine (runtime `dlopen(libav*)` for zero-link in-process decoding when system FFmpeg libraries are present, with `ffmpeg` subprocess fallback, plus direct `z=0` Rex video compositing) and the built-in `/audio` remote companion page.

## Release Archive Layout

Each GitHub Release publishes three tarballs (`marketing-cli-v<version>-<target>.tar.gz`) plus a single `SHA256SUMS.txt` manifest:

```text
marketing-cli-v<version>-<target>/
  bin/
    mktg                # native CLI entrypoint (hard link to studio on macOS and Linux)
    mktg-studio         # symlink -> mktg (argv[0] Studio dispatch)
    studio              # unified native Studio + CLI binary
  Resources/
    fonts/              # 10 bundled Studio TTF fonts (resolved by own_fonts() via ../Resources/fonts)
  data/
    hosts.json
  rex/
    mktg.lua            # registers com.moiz.mktg -> mktg rex-plugin (com.moiz.mktg.studio + door) and 1.0.1 fallback
    mktg_radar.lua      # Rex 1.0.1 / source-only fallback module
    mktg-radar
    mktg-radar-open
    package.json
  skills/               # all 43 canonical skills
  tools/clis/           # standalone zero-dependency CLIs
  skills-manifest.json
  catalogs-manifest.json
  plugin.json
  package.json
  LICENSE
  PRIVACY.md
  THIRD_PARTY_NOTICES.md
```

### Linux Linkage Gate

Every Linux archive build runs the headless link check from `blood/check.sh` before packaging:

```sh
ldd blood/bin/studio | grep -Ei 'not found|lib(X11|Xext|xcb|Xrender|wayland|vulkan|wgpu|GLX|EGL|OpenGL|GLES|GL\.)'
```

The command must produce zero matches so Linux servers without desktop libraries run full-pixel Studio inside Rex out of the box (including `com.moiz.mktg.studio` custom blocks and standalone `mktg studio --rex`). In-process video decoding loads `libav*` via `dlopen` at runtime rather than hard-linking it, keeping `ldd` clean even on minimal hosts.

The same build also fails if `readelf -d` still lists `libjpeg.so*` or `libicu*`. Those sonames are not portable: Ubuntu 24.04 ships `libjpeg.so.8` and ICU 74, while Debian 13 ships `libjpeg.so.62` and ICU 76. `blood/prepare-portable-libs.sh` builds pinned static archives so one Linux release runs on both.

### Linux runtime requirements

Prebuilt Linux binaries need:

- glibc 2.35 or newer (Ubuntu 22.04+, Debian 12+)
- Shared libraries: `libpangoft2-1.0.so.0`, `libpango-1.0.so.0`, `libglib-2.0.so.0`, `libgobject-2.0.so.0`, `libharfbuzz.so.0`, `libpixman-1.so.0`, `libfontconfig.so.1`, `libfreetype.so.6`, `libpng16.so.16`, `libwebp.so.7`, `libcurl.so.4`, `libsqlite3.so.0`, `libbrotlidec.so.1`, `libcrypto.so.3`, `libz.so.1`, `libstdc++.so.6`

On Debian/Ubuntu:

```sh
sudo apt-get install -y libpangoft2-1.0-0 libpango-1.0-0 libglib2.0-0 libharfbuzz0b libpixman-1-0 libfontconfig1 libfreetype6 libpng16-16 libwebp7 libcurl4 libssl3 libsqlite3-0 libbrotli1 libstdc++6 zlib1g
```

Ubuntu 24.04 and Debian 13 have new names for some of them, and take these too. On Fedora, run `mktg --version`: it prints the `dnf install` line with the libraries that are missing.

`libjpeg` and ICU are linked into the binary. `blood/linux-older.c`, `blood/clang-linux` and `blood/ld-linux` keep the program from needing what only newer versions of glibc and GLib have, and `scripts/check-linux-portable.sh` refuses a build that needs more than glibc 2.35. `install.sh` stops before the download when glibc is too old or the system has musl, and after it when a library is missing. `bin/why.sh` says the same for who installed with npm. Both have the same text, and `scripts/verify-bundle.mjs` compares them.

## Distribution Channels

### 1. Direct Installer (`install.sh`) and Homebrew (Primary, Zero Node/Bun)

```sh
curl -fsSL https://www.marketing-cli.com/install.sh | sh
```

- Root [`install.sh`](../install.sh) is the source of truth. The copy served at `https://www.marketing-cli.com/install.sh` must match it (`scripts/check-install-sh-hosted.sh`). Until the website copy is updated, install from the repository file: `curl -fsSL https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/install.sh | sh`. The installer detects `uname -sm` (`Darwin arm64`, `Linux x86_64`, `Linux aarch64`), fetches `SHA256SUMS.txt` and `marketing-cli-v<version>-<target>.tar.gz` from GitHub Releases (latest by default, or pinned via `MKTG_VERSION` / `--version`), verifies the SHA-256 digest before extracting, installs atomically into `~/.local/share/marketing-cli`, symlinks `mktg`, `mktg-studio`, and `studio` into `~/.local/bin`, warns on `PATH` shadowing, runs `mktg --version` to confirm the binary starts, and runs `mktg update --plugins` (pass `--no-plugins` to skip).
- Homebrew formula (`MoizIbnYousaf/tap/mktg`) references the same verified release archives and SHA-256 digests per platform bottle.

### 2. Multi-Arch npm Package (Thin Launcher + Platform `optionalDependencies`)

```sh
npm i -g marketing-cli && mktg update --plugins
```

To keep `npm i -g marketing-cli` working seamlessly across macOS and Linux without shipping wrong-architecture binaries:

- Publish three per-target platform packages containing the verified binaries (`bin/{mktg,mktg-studio,studio}`), bundled Studio fonts (`Resources/fonts/*.ttf`, matched directly by `own_fonts()` via `../Resources/fonts`), `LICENSE`, and `THIRD_PARTY_NOTICES.md`:
  - `@moizibnyousaf/marketing-cli-darwin-arm64` (`os: ["darwin"]`, `cpu: ["arm64"]`)
  - `@moizibnyousaf/marketing-cli-linux-x64` (`os: ["linux"]`, `cpu: ["x64"]`)
  - `@moizibnyousaf/marketing-cli-linux-arm64` (`os: ["linux"]`, `cpu: ["arm64"]`)
- The top-level `marketing-cli` package keeps all cross-platform skills, manifests, host plugin files, runtime `rex/` files, and `tools/clis/`, declares the three platform packages under `optionalDependencies`, and exposes a small shell launcher (`bin/mktg.sh`) that finds the platform binary inside or beside the package and replaces itself with it, so a call pays for no second program and signals reach `mktg` directly. When the binary is not there, it hands over to the Node shim (`bin/mktg.cjs`), which also searches with `require.resolve("@moizibnyousaf/marketing-cli-<target>/bin/mktg")` and falls back to a local `blood/bin/mktg` checkout build. `scripts/verify-bundle.mjs` runs the launcher in each layout. Yarn 2 and newer start every command with Node, so `bin/mktg.sh` is also valid JavaScript that loads `bin/mktg.cjs`, and `bin/package.json` makes Node read it as CommonJS.
- If no matching platform package was installed (for example with `--omit=optional`), the shim names the missing package, the npm command with `--include=optional` and the installer. In a checkout it also names `./blood/check.sh`. On an unsupported architecture it points to GitHub Releases.

## Release Verification Checklist

Before cutting a public tag:

1. Run the clean allowlist export and zero-leak audit against a staging directory.
2. Run the repository CI guards (`check-versions`, `check-em-dash`, `check-json-duplicates`, `check-hidden-content`, `derive-counts --check`, `check-package-pack`, `verify-bundle`).
3. Verify `blood check`, `./blood/lint.sh`, and `./blood/check.sh` on macOS arm64 and Linux (x86_64 and arm64).
4. Verify `mktg --version --json`, `mktg setup-rex --dry-run --json`, `mktg studio --rex --dry-run --json`, `scripts/smoke-setup-rex.py`, and `scripts/smoke-rex-block.py` (scratch Rex 1.1 E2E for `com.moiz.mktg.studio`) from each extracted archive in a fresh disposable `HOME`.
5. On Linux, run `scripts/check-linux-portable.sh` and `scripts/smoke-older-linux.sh` against the extracted `mktg` binary.
6. Run `node scripts/check-sign-in-pages.mjs`. It reads the two pages on marketing-cli.com that the one-press sign-in to Bluesky needs. The release workflow runs it too, and stops when one is missing or says something else than the program.
7. Confirm `scripts/check-install-sh-hosted.sh` succeeds, or publish the repository `install.sh` to marketing-cli.com.
8. Publish release tarballs and `SHA256SUMS.txt` first; stage npm packages only after fresh-host install tests pass on both macOS and Linux.
