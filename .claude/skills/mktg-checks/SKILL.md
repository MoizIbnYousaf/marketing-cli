---
name: mktg-checks
description: Choose and run the right source checks for a marketing-cli change (type check, test suites, build, Studio checks, packaging) and report what was and was not proven. Use before calling any change to the mktg CLI, its skills, agents, manifests or Studio done.
---

# Source checks for a marketing-cli change

These are the repository's own checks. To prove behaviour by running the app as
a user does, use [verify-mktg](../verify-mktg/SKILL.md) as well.

Exercise the checkout with `bun run src/cli.ts <command>`. The `mktg` on PATH is
usually a published release and hides your change. The checkout is itself a live
mktg project, so run anything that could write through `control-mktg` from
verify-mktg, which uses a throwaway project and home.

## Pick checks from the diff

| Changed | Run | Proves |
| --- | --- | --- |
| `src/**` | `bun x tsc --noEmit`, `bun test tests`, `bun run build` | Types, behaviour, bundle |
| A command's flags or output | The above, `bun run src/cli.ts schema <command> --json`, and one `control-mktg cli -- <command> --dry-run --json --fields <field>` | The agent contract holds |
| Files, globs or subprocesses | The above, plus `bun test tests/integration/node-runtime-compat.test.ts` | A fixed set of commands runs under Node. Add yours there, or run it with `control-mktg node-cli` |
| `skills/**`, `skills-manifest.json` | `bun test tests`, `bun scripts/check-brand-io.ts`, `node scripts/check-versions.mjs`, `bun run src/cli.ts skill validate skills/<name> --json` | Manifest, brand reads and writes, frontmatter. `skill validate` can exit 0 on an invalid skill: read `valid` |
| `agents/**`, `agents-manifest.json` | `bun test tests` | Manifest and packaging |
| `studio/**` | `bun run --cwd studio test`, `bun run --cwd studio typecheck`, `bun run --cwd studio lint:em-dash` | Server, types, copy rules |
| Studio packages, its launcher, or what ships | `node scripts/check-installed-studio.mjs` (network, about a minute) | A real npm install can start Studio |
| `package.json`, `scripts/**`, anything that ships | `node scripts/verify-bundle.mjs`, `bun test tests/e2e/release/tarball.test.ts` | What the package contains |
| Versions or counts | `node scripts/derive-counts.cjs --check`, `bun test tests/skill-count-drift.test.ts tests/doc-drift.test.ts tests/integration/documentation-drift.test.ts` | Counts and versions agree. Without `--check` the script rewrites the generated files; edit `README.md` and `CLAUDE.md` totals by hand |
| Any text or JSON | `node scripts/check-em-dash.mjs`, `node scripts/check-json-duplicates.mjs`, `node scripts/check-hidden-content.mjs` | Copy and file hygiene |

## Traps

- **CI is the claim.** It runs on Linux and development is on macOS. Changes
  have passed here and failed there because Bun wrote its cache under a `HOME`
  that a test was asserting on. Read `gh pr checks` before calling a change done.
- **The full suite edits tracked files and puts them back**
  (`derive-counts.test.ts`, `drift-guard.test.ts`), and some tests run
  `npm pack --dry-run`, which rewrites `package.json` for a moment. Do not read,
  edit or pack the checkout meanwhile, do not interrupt the run, and check
  `git status --short` afterwards. To split the suite, keep the tests that touch
  `package.json` in one group.
- **A busy machine times tests out.** Rerun with `--timeout 120000`; a pass then
  means it was load.
- **Studio tests see your real `HOME`** unless they set their own. The CLI suite
  is isolated by `tests/preload.ts`. In code, use `userHome()` from
  `src/core/user-home.ts`, never `os.homedir()`.
- **Run a new test file alone too.** CI orders files differently.
- **Not everything under `studio/tests` runs.** `tests/e2e/` and the Playwright
  specs are in no script that CI calls.

## Report

What changed, each check with its real result, each check skipped and why, CI's
result, and what stays unverified: live providers, the published package, the
website, the dashboard in a browser.
