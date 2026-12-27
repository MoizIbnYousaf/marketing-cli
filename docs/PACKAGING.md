# Multi-Architecture Native Binary Packaging

`marketing-cli` compiles to a native Blood binary (`mktg`, plus the Marketing Studio entrypoint `mktg-studio` / `studio`). Shipping a single host binary directly inside `package.json#bin` breaks users on other operating systems and CPU architectures.

This document defines the multi-architecture release matrix, archive layout, verification rules, and distribution channels.

## Target Matrix

| Target ID | OS / Arch | Runtime Requirements | Build Environment |
| --- | --- | --- | --- |
| `darwin-arm64` | macOS 15+ Apple Silicon | Native AppKit / Metal (zero Node/Bun required for CLI + Studio) | macOS arm64 host + Blood 0.0.19 |
| `linux-x64` | Linux x86-64-v3 (glibc 2.27+) | Headless static-linked Cairo/Pango/litehtml (zero X11/Wayland/GPU) | Linux x86_64 host + Blood 0.0.19 |
| `linux-arm64` | Linux aarch64 (glibc 2.27+) | Headless static-linked Cairo/Pango/litehtml (zero X11/Wayland/GPU, `BLOOD_CPU=generic`) | Linux arm64 host + Blood 0.0.19 |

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
    mktg.lua
    mktg_radar.lua
    mktg-radar
    mktg-radar-open
    package.json
  skills/               # all 53 canonical skills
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

The command must produce zero matches so Linux servers without desktop libraries run full-pixel Studio inside Rex out of the box.

## Distribution Channels

### 1. Direct Installer (`install.sh`) and Homebrew (Primary, Zero Node/Bun)

```sh
curl -fsSL https://www.marketing-cli.com/install.sh | sh
```

- Root [`install.sh`](../install.sh) (also served at `https://www.marketing-cli.com/install.sh`) detects `uname -sm` (`Darwin arm64`, `Linux x86_64`, `Linux aarch64`), fetches `SHA256SUMS.txt` and `marketing-cli-v<version>-<target>.tar.gz` from GitHub Releases (latest by default, or pinned via `MKTG_VERSION` / `--version`), verifies the SHA-256 digest before extracting, installs atomically into `~/.local/share/marketing-cli`, symlinks `mktg`, `mktg-studio`, and `studio` into `~/.local/bin`, warns on `PATH` shadowing, and runs `mktg update --plugins` (pass `--no-plugins` to skip).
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
- The top-level `marketing-cli` package keeps all cross-platform skills, manifests, host plugin files, runtime `rex/` files, and `tools/clis/`, declares the three platform packages under `optionalDependencies`, and exposes a thin Node shim (`bin/mktg.cjs`) that resolves the matching platform binary via `require.resolve("@moizibnyousaf/marketing-cli-<target>/bin/mktg")` and runs it via `spawnSync` with inherited stdio and exit code (falling back to a local `blood/bin/mktg` checkout build when present).
- If no matching platform package was installed (for example `--no-optional` or an unsupported architecture), the shim prints an actionable fix pointing to `install.sh`, GitHub Releases, or building from source with `./blood/check.sh`.

## Release Verification Checklist

Before cutting a public tag:

1. Run the clean allowlist export and zero-leak audit against a staging directory.
2. Run all 6 repository CI guards (`check-versions`, `check-em-dash`, `check-json-duplicates`, `check-hidden-content`, `derive-counts --check`, `verify-bundle`).
3. Verify `blood check`, `./blood/lint.sh`, and `./blood/check.sh` on macOS arm64 and Linux (x86_64 and arm64).
4. Verify `mktg --version --json`, `mktg setup-rex --dry-run --json`, and `mktg studio --rex --dry-run --json` from each extracted archive in a fresh disposable `HOME`.
5. Publish release tarballs and `SHA256SUMS.txt` first; stage npm packages only after fresh-host install tests pass on both macOS and Linux.
