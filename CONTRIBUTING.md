# Contributing to mktg

[STRATEGY.md](STRATEGY.md) says what this project is for and what it leaves out. Read it before you plan something bigger than a repair.

## Setup

Fork the repo, clone it, and install dependencies:

```bash
git clone https://github.com/<your-username>/marketing-cli.git
cd marketing-cli
bun install
```

Verify everything works:

```bash
bun run build                 # Build dist/cli.js before tests (required by bundle-integrity tests)
bun test                      # Full suite, real file I/O, no mocks
bun x tsc --noEmit            # Zero type errors
bun run dev -- doctor --json  # Health report
```

The first three must pass before you write any code. `doctor` may say that the plugin, the brand files or an optional tool (ffmpeg, playwright-cli, gh and others) is missing. That is fine: none of them is needed for development.

## Development

```bash
bun run dev -- <command> [flags]    # Run from source
bun test                            # Full suite
bun x tsc --noEmit                  # Type check
bun run build                       # Build to dist/
```

> [!TIP]
> Always pass `--json` during development. JSON output shows exactly what the CLI returns, with no formatting ambiguity and no hidden fields.

## Project layout

```
src/cli.ts                 Entry point + command router
src/types.ts               All shared types (CommandResult, ExitCode, etc.)
src/commands/              One file per command
src/core/                  Shared infrastructure: output, errors, brand, skills, env-local
skills/                    SKILL.md files following the drop-in contract (indexed by skills-manifest.json)
tools/clis/                Zero-dependency standalone MIT Node CLIs (indexed by tools/clis/manifest.json)
studio/                    Marketing Studio: one Bun server with its screens and SQLite (workspace member)
scripts/                   Hygiene and release scripts (derive-counts.cjs, verify-bundle.mjs, check-*.mjs)
tests/                     Unit + integration + e2e (all real I/O in temp dirs)
plugin.json                Root schema-less plugin manifest
gemini-extension.json      Gemini CLI extension manifest
.antigravity-plugin/       Antigravity host manifest
.claude-plugin/            Claude Code plugin and marketplace manifests
.codex-plugin/             Codex plugin manifest
.agents/                   Codex local marketplace manifest
.cursor-plugin/            Cursor plugin manifest
.omp-plugin/               Oh My Pi marketplace manifest
.opencode/                 OpenCode runtime plugin adapter
.pi/                       Pi runtime extension adapter
.kimi-plugin/              Kimi plugin manifest
.grok-plugin/              Grok plugin manifest
.devin-plugin/             Devin plugin manifest
hooks/                     Host lifecycle hook definitions
```

Studio's screens are built with ui-sdk. After `bun install`, its guide for agents is `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md`.

## Adding a skill

Skills follow a drop-in contract. No CLI code changes needed.

1. Read [`docs/skill-contract.md`](docs/skill-contract.md) (the full spec)
2. Create `skills/<skill-name>/SKILL.md` with the required frontmatter (`name`, `description`)
3. Add the entry to `skills-manifest.json` with category, layer, and tier
4. Run `node scripts/derive-counts.cjs` to sync derived manifest/doc counts
5. Run `bun test` and `node scripts/check-versions.mjs`; manifest and convention tests will catch mismatches

> [!WARNING]
> Never hardcode skill counts in tests or documentation. Read from `skills-manifest.json`, run `node scripts/derive-counts.cjs`, or use `toBeGreaterThanOrEqual`. Hardcoded counts break every time someone adds a skill.

### Skill quality bar

- Under 500 lines (`validateSkill` warns above 500). Offload depth to `references/` subdirectories.
- Under 36 KB byte cap (Codex read-cap ratchet enforced by `tests/skill-conventions.test.ts`).
- Description budget: at most 500 characters per skill and 24,000 characters total across all skills (enforced by `scripts/check-versions.mjs` and `tests/skill-conventions.test.ts`).
- Cross-harness cleanliness: no `$ARGUMENTS` or `CLAUDE_SKILL_DIR` references, no link or path that leaves the skill's own folder, no names of retired skills (both enforced by `tests/skill-self-contained.test.ts`), and no hidden content flagged by `scripts/check-hidden-content.mjs`.
- "On Activation" section reads `brand/` files with explicit fallback behavior when files are missing or empty.
- "Anti-Patterns" section explains *why* each anti-pattern is wrong; "what to do instead" alone is incomplete.
- Progressive enhancement: the skill works at zero brand context (L0) and gets better with full brand memory (L4).
- Reference `brand/voice-profile.md`, never `voice.md` or `brand-voice.md`.
- Directory name matches the `name` field in frontmatter. Kebab-case, 1-3 words.

## Adding a brand file

A new file in `brand/` is read by the CLI, Studio and the skills. Add it to `BrandFile` and `BRAND_FILES` in `src/types.ts`; the compiler then asks for its review days and its template. These places it does not check:

- `src/core/brand.ts`: `CONTEXT_MATRIX`
- `src/core/brand-templates.ts`: the tables in `SCHEMA_MD_CONTENT`
- `src/core/context-compiler.ts`: `FILE_PRIORITY`
- `src/core/project-assess.ts`: which skill fills the file, and whether it is part of the foundation
- `studio/lib/watcher.ts` and `studio/lib/brand-files.ts`
- `skills-manifest.json`: which skills read and write it
- `brand/SCHEMA.md` and `skills/cmo/rules/brand-memory.md`

## Adding a persona

1. Write the brief in the owning skill: `skills/<skill>/references/personas/<persona>.md`
2. Link it from that skill, and say what it may write
3. Run `bun test tests/personas.test.ts tests/skill-self-contained.test.ts`

## Testing

Tests use `bun:test`. Real file I/O in isolated temp dirs. No mocks. No fake data. No fake API calls.

```typescript
import { describe, test, expect } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "mktg-test-"));
// All reads and writes go here. Never touch the repo directory.
```

Every assertion checks real output from a real operation. If a test needs a brand file, create one in the temp dir. If a test needs a skill, point it at the real `skills/` directory.

## Code standards

| Standard | Rule |
|----------|------|
| Patterns | Functional. No classes. |
| Exports | Named only. No default exports. |
| File size | Under 300 lines. Split before it gets there. |
| Error handling | Return `CommandResult` with typed exit codes. Never throw. |
| Output | Every command supports `--json`. Auto-JSON when piped (non-TTY). |
| Mutating ops | Must support `--dry-run`. |
| Destructive ops | Must require `--confirm`. |
| Leaves the computer or costs money | Must go through `withYes` in `src/core/yes/gate.ts`. |

## What CI checks

The [PR checks workflow](.github/workflows/pr-checks.yml) runs on every push to `main` and every pull request:

1. `bun install`: install workspace dependencies
2. `bun run build`: build `dist/cli.js` before tests so bundle-integrity tests can verify it (CI also shims `mktg` on `PATH` for Studio server tests)
3. `bun test` and `node --test tests/assets/creative-review-images.test.node.cjs`: full CLI test suite + template image-sanitization security test
4. `bun x tsc --noEmit`: CLI type check
5. Skill & manifest hygiene checks:
   - `node scripts/check-versions.mjs`
   - `node scripts/check-em-dash.mjs`
   - `node scripts/check-json-duplicates.mjs`
   - `node scripts/check-hidden-content.mjs`
   - `node scripts/derive-counts.cjs --check`
   - `node scripts/verify-bundle.mjs`
6. `bun run --cwd studio test`: Studio test suite
7. `bun run --cwd studio typecheck`: Studio type check
8. `bun run --cwd studio lint`: Studio lint
9. `node scripts/check-installed-studio.mjs`, in a second job: the packed package, installed like a user does, opens every page of its Studio in an empty folder

All must pass. There is no way to skip them.

## PR checklist

Before opening a pull request, verify:

- [ ] `bun run build` succeeds
- [ ] `bun test` and `node --test tests/assets/creative-review-images.test.node.cjs` pass locally
- [ ] `bun x tsc --noEmit` reports zero errors
- [ ] Hygiene checks pass (`check-versions.mjs`, `check-em-dash.mjs`, `check-json-duplicates.mjs`, `check-hidden-content.mjs`, `derive-counts.cjs --check`, `verify-bundle.mjs`)
- [ ] `bun run --cwd studio test`, `bun run --cwd studio typecheck`, and `bun run --cwd studio lint` pass if Studio files changed
- [ ] `bun run dev -- doctor --json` shows no regressions
- [ ] No hardcoded skill or agent counts anywhere
- [ ] New commands have integration tests in `tests/integration/`
- [ ] Mutating commands support `--dry-run`

## Reporting issues

Use the [issue templates](https://github.com/MoizIbnYousaf/marketing-cli/issues/new/choose). Include `mktg doctor --json` output for bug reports; it captures versions, installed skills, and missing dependencies in one shot.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
