# Contributing to mktg

[STRATEGY.md](STRATEGY.md) says what this project is for and what it leaves out. Read it before you plan something bigger than a repair. For Blood workspace invariants and thread/error rules, also read [`blood/AGENTS.md`](blood/AGENTS.md).

## Setup

Prerequisites:
- **Blood `0.0.26`** (pinned in [`blood/workspace.blood`](blood/workspace.blood)), on `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`)
- **Clang 16+** (with `zlib`, `libcurl`, `sqlite3`, and `icu` system libraries; on Linux, [`scripts/install-linux.sh`](scripts/install-linux.sh) checks what is required)
- **Node.js `>= 20.9.0`** (for the repository hygiene scripts and standalone `tools/clis/` scripts)
- **Bun `>= 1.1.0`** (optional, for `scripts/check-brand-io.ts` and `scripts/verify-installs.ts`)

Fork the repo, clone it, and fetch the Blood workspace packages:

```bash
git clone https://github.com/<your-username>/marketing-cli.git
cd marketing-cli
export PATH="$HOME/.blood/bin:$PATH"
(cd blood && blood pkg fetch)
```

Verify everything works:

```bash
./blood/check.sh                 # blood check, ./blood/lint.sh, blood test, and builds blood/bin/{mktg,mktg-studio,studio}
./blood/bin/mktg --version       # The version in package.json
./blood/bin/mktg doctor --json   # Health report
```

`./blood/check.sh` must pass before you write any code. `doctor` may say that the plugin, the brand files, or an optional tool (`ffmpeg`, `whisper-cli`, `gh`, and others) is missing. That is fine: none of them is needed for development.

## Development

```bash
(cd blood && blood pkg fetch)            # Fetch pinned workspace packages on a fresh clone
(cd blood && blood check)                # Type, borrow, and effect check
(cd blood && ./lint.sh)                  # Blood lint rules (must produce zero output)
(cd blood && blood test)                 # Full Blood test suite
(cd blood && blood test core)            # One package, file, or test name
./blood/check.sh quick                   # Check, lint, and full tests in an isolated temp HOME (skips linking binaries)
./blood/check.sh                         # Full check + builds blood/bin/mktg, blood/bin/mktg-studio, and blood/bin/studio
```

> [!TIP]
> Always pass `--json` during CLI development. JSON output shows exactly what the CLI returns, with no formatting ambiguity and no hidden fields.

## Project layout

```text
blood/
  workspace.blood          Blood 0.0.26 workspace manifest
  check.sh                 Isolated-HOME check, lint, test, and build entrypoint
  lint.sh                  Blood source lint rules
  ground/                  OS, SQLite, HTTPS (libcurl), locks, time, regex, hashes, desktop, FFI
  core/                    Business rules, SQLite store, brand files, copy lint, outbox, accounts, yes-gate, SEO, AEO, film, page check
  mktg/                    CLI entrypoint, command handlers (`mktg schema --json` lists them), embedded packs (inside.pack, package.pack)
  server/                  Marketing Studio HTTP API, SSE events, background workers, sandboxed preview serving
  app/                     Native macOS (AppKit / Metal) and Linux headless / Rex pixel Studio window
rex/                       Portable Rex terminal integration (mktg.lua, mktg_radar.lua, mktg-radar-open, setup-rex.sh)
skills/                    43 SKILL.md folders following the drop-in contract (indexed by skills-manifest.json)
data/                      Host metadata (hosts.json) and the hashes of published skill files (published-files.json)
tools/clis/                12 zero-dependency standalone MIT Node CLIs (indexed by tools/clis/manifest.json)
scripts/                   CI hygiene guards (check-*.mjs, derive-counts.cjs, verify-bundle.mjs, check-brand-io.ts), install verifier, Linux bootstrap, Rex smoke & C tests
docs/                      Contracts, exit codes, packaging matrix, agent setup prompt, guides, screenshots
plugin.json                Root schema-less plugin manifest
gemini-extension.json      Gemini CLI extension manifest
.antigravity-plugin/       Antigravity host manifest
mcp_config.json, hooks.json  The two servers and the session start for Antigravity, which reads only these names
.claude-plugin/            Claude Code plugin and marketplace manifests
.codex-plugin/             Codex plugin manifest
.agents/                   Codex local marketplace manifest
.cursor-plugin/            Cursor plugin manifest
.omp-plugin/               Oh My Pi marketplace manifest
.opencode/                 OpenCode runtime plugin adapter
.pi/                       Pi runtime extension adapter
.kimi-plugin/              Kimi plugin manifest
.grok-plugin/              Grok plugin manifest, for the terminal. Grok Bot copies skills with `mktg update --host grok-bot`
.devin-plugin/             Devin plugin manifest
hooks/                     Host lifecycle hook definitions
```

## Adding a skill

Skills follow a drop-in contract. No Blood CLI code changes are needed.

1. Read [`docs/skill-contract.md`](docs/skill-contract.md) (the full spec).
2. Create `skills/<skill-name>/SKILL.md` with the required frontmatter (`name`, `description`).
3. Add the entry to `skills-manifest.json` with category, layer, and tier.
4. Run `node scripts/derive-counts.cjs` to sync derived manifest counts and descriptions.
5. Copy each file you added or changed into its part of `blood/mktg/package.pack`. The program carries the skills in it, and no script writes it. `node scripts/check-package-pack.mjs` names every part that differs.
6. Run `node scripts/build-grok-bot-template.mjs` when you changed a skill that the Grok Bot template packs.
7. Validate with `./blood/bin/mktg skill validate skills/<skill-name> --json`, `bun scripts/check-brand-io.ts`, and the [hygiene guards](#what-ci-checks).

> [!WARNING]
> Never hardcode skill counts in tests or documentation. Read from `skills-manifest.json` or sync with `node scripts/derive-counts.cjs`.

### Skill quality bar

- Under 500 lines (`core.skill_file.validate` warns above 500). Target `<= 8,000` bytes; offload depth to `references/` subdirectories.
- Under 36 KB byte cap (Codex read-cap ratchet).
- Description budget: at most 500 characters per skill and 24,000 characters total across all skills (enforced by `scripts/check-versions.mjs`).
- Cross-harness cleanliness: no `$ARGUMENTS` or `CLAUDE_SKILL_DIR` references, no relative links leaving the skill's own folder, no em dashes (U+2014, enforced by `scripts/check-em-dash.mjs`), and no hidden content flagged by `scripts/check-hidden-content.mjs`.
- Brand I/O parity: `reads` / `writes` in frontmatter match `skills-manifest.json` (enforced by `bun scripts/check-brand-io.ts`).
- "Start" / activation steps read `brand/` files with explicit fallback behavior when files are missing or empty (progressive enhancement L0 to L4).
- "Anti-Patterns" section explains *why* each anti-pattern is wrong; "what to do instead" alone is incomplete.
- Reference `brand/voice-profile.md`, never `voice.md` or `brand-voice.md`, and `brand/creative-kit.md`, never `visual-style.md`.
- Directory name matches the `name` field in frontmatter. Kebab-case, 1-3 words.

## Adding a brand file

A file in `brand/` is shared across the CLI, Studio, and skills. Register it in:

- `blood/core/files/brand.blood`: `FILES` table (name, review days, blank hashes)
- `blood/core/files/context.blood`: `of_layer` layer mapping
- `blood/core/files/assess.blood`: `FOUNDATION` / `THEN` lists and owning skill mapping
- `blood/server/brand_files.blood`: `ABOUT` metadata served by Studio's `/api/brand/files`
- `skills-manifest.json`: which skills read and write it
- `skills/cmo/rules/brand-memory.md` and brand template assets

## Adding a persona

1. Write the brief in the owning skill: `skills/<skill>/references/personas/<persona>.md`.
2. Link it from that skill, state what it may write, and add it to the Personas table in [`AGENTS.md`](AGENTS.md).
3. Run `node scripts/check-versions.mjs`, `node scripts/check-em-dash.mjs`, and `node scripts/verify-bundle.mjs --source-only`.

## Testing

Blood tests live beside the modules they test (`*_tests.blood`). They run against real files in isolated temporary directories (`std.r#test.TempDir`) and use Blood effect layers (`provide { ... }`) for external HTTP/tools instead of touching the live network or the user's real `HOME`.

`./blood/check.sh` creates a fresh temporary `HOME` before running `blood test`, so tests never touch `~/.mktg` or your agent app configs.

When editing C helpers under `blood/app/`, also compile and run the sanitizer suite:

```bash
clang -Iblood/app -Wall -Wextra -Werror -fsanitize=address,undefined scripts/test-rex-shm.c -lz -o /tmp/test-rex-shm && /tmp/test-rex-shm
```

## Code standards

| Standard | Rule |
|----------|------|
| Workspace rules | Follow [`blood/AGENTS.md`](blood/AGENTS.md) for layers, locks, thread lanes, JSON, and error handling. |
| Errors | `core` functions fail with `core.Refusal` (`blood/core/refusal.blood`) and typed exit codes (0 to 6). |
| Store mutations | Every SQLite write runs inside `core.change`. |
| Output | Commands return `mktg.output.Done` (`blood/mktg/output.blood`), never print directly, and support `--json` (auto when piped) and `--fields`. |
| Mutating ops | Support `--dry-run`. |
| Destructive ops | Require `--confirm`. |
| Leaves the computer or costs money | Must go through `blood/core/send/gate.blood` and `blood/core/send/yes.blood`. |

## What CI checks

The [PR checks workflow](.github/workflows/pr-checks.yml) runs on every push to `main` and every pull request:

1. **Skill, manifest, and bundle hygiene guards:**
   - `node scripts/check-versions.mjs`
   - `node scripts/check-em-dash.mjs`
   - `node scripts/check-json-duplicates.mjs`
   - `node scripts/check-hidden-content.mjs`
   - `node scripts/derive-counts.cjs --check`
   - `node scripts/check-package-pack.mjs`
   - `node scripts/verify-bundle.mjs --source-only`
   - `bun scripts/check-brand-io.ts`
   - `node scripts/build-grok-bot-template.mjs --check`
   - `node scripts/validate-grok-bot-template.mjs`
   - `node --test scripts/grok-bot-template.test.mjs`
   - `node scripts/check-privacy.mjs` and `node --test scripts/check-privacy.test.mjs`
   - `node --test scripts/check-sign-in-pages.test.mjs`
   - `node --test scripts/session-start.test.mjs`
2. **Script syntax:**
   - `sh -n install.sh`
   - `sh -n scripts/install-linux.sh`
   - `sh -n scripts/check-install-sh-hosted.sh`
   - `sh -n scripts/check-linux-portable.sh`
   - `sh -n scripts/smoke-older-linux.sh`
   - `sh -n blood/prepare-portable-libs.sh`
   - `node --check rex/mktg-radar-open`
3. **Linux release portability:**
   - `sh scripts/check-linux-portable.sh blood/bin/mktg`
   - `sh scripts/smoke-older-linux.sh blood/bin/mktg` (needs Docker and a built Linux binary)
   - `sh scripts/check-install-sh-hosted.sh` reports whether marketing-cli.com still serves this repo's `install.sh`
4. **Rex SHM C tests (ASan/UBSan):**
   - `clang -Iblood/app -Wall -Wextra -Werror -fsanitize=address,undefined scripts/test-rex-shm.c -lz -o /tmp/test-rex-shm && /tmp/test-rex-shm`
5. **Blood typecheck and lint** (when `blood` is provisioned on `PATH`):
   - `(cd blood && blood check && ./lint.sh)`
6. **Plugin installation verification** (separate CI job):
   - `claude plugin validate . --strict --profile directory`
   - `bun scripts/verify-installs.ts --host claude --plugin-only`
   - `bun scripts/verify-installs.ts --host codex --plugin-only`

All required checks must pass before merging.

## PR checklist

Before opening a pull request, verify:

- [ ] `(cd blood && blood pkg fetch)` (on fresh clone) and `./blood/check.sh` pass (`blood check`, `./blood/lint.sh`, `blood test`, and binary builds)
- [ ] The Node hygiene guards pass (`check-versions.mjs`, `check-em-dash.mjs`, `check-json-duplicates.mjs`, `check-hidden-content.mjs`, `derive-counts.cjs --check`, `check-package-pack.mjs`, `verify-bundle.mjs --source-only`)
- [ ] `bun scripts/check-brand-io.ts` passes
- [ ] `sh -n scripts/install-linux.sh`, `node --check rex/mktg-radar-open`, and the Rex SHM C sanitizer test pass
- [ ] `./blood/bin/mktg doctor --json` shows no regressions
- [ ] No hardcoded skill counts anywhere
- [ ] New commands or rules have Blood `*_tests.blood` coverage
- [ ] Mutating commands support `--dry-run`

## Reporting issues

Use the [issue templates](https://github.com/MoizIbnYousaf/marketing-cli/issues/new/choose). Include `mktg doctor --json` output for bug reports; it captures versions, installed skills, and missing dependencies in one shot.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
