---
name: mktg-command-change
description: Add or change a `mktg` CLI command, subcommand or flag in marketing-cli so it meets the project's agent contract (JSON output, schema, dry-run, confirm, field filtering, exit codes, Node compatibility) and its docs stay true. Use when asked to add a command, add a flag, change a command's output, or fix a command's exit code.
---

# Change a CLI command

`CLAUDE.md` ("CLI Command Standards", "Security Posture") and
`docs/EXIT_CODES.md` are the contract. This is how to meet it.

## Where things live

- `src/core/command-registry.ts`: the `COMMANDS` map, one entry per top-level
  command. The response schema comes from each command's `schema.output`.
- `src/commands/<name>.ts`: exports `handler` and `schema`.
- `src/cli.ts`: global flags, output and exits. Its help text lists commands by
  hand; keep it in step with the registry.
- `src/core/args.ts`: `flagValue` and `flagValues`. Do not write another flag loop.
- `src/core/errors.ts`: error constructors and input validators.

`src/cli.ts` removes the global flags (`--json`, `--pretty`, `--format`,
`--dry-run`, `--fields`, `--cwd`, `--input`) before calling the handler. Read
them from the second argument, such as `flags.dryRun`:
`args.includes("--dry-run")` is always false. Declare every other flag,
`--confirm` and `--ndjson` included, in that command's `schema.flags`, or it is
refused as `UNKNOWN_FLAG`.

## What the contract does not say

- **Schema output values** are the type, then an em dash (U+2014) with a space
  each side, then the description. `src/commands/schema.ts` splits on it.
- **Dry run** covers every write path in the handler, including one behind a
  secondary flag.
- **A missing `--confirm`** has three behaviours today: an argument error
  (`brand import`, `skill unregister`, `release`), a dry run (`publish`), and
  `needsConfirm: true` (`seo`). Match the family you are changing. For a new
  command, use the argument error.
- **A failure never exits 0.** To return the full report with a failure, build
  the object and cast it, as `src/commands/release.ts` does:
  `({ ok: true, data, exitCode: 4 } as unknown as CommandResult<T>)`.
- **Text for a Markdown table cell** needs more than `rejectControlChars`, which
  allows newlines: refuse `|` and line breaks.
- **A new `Bun.*` API** throws under Node until `src/core/runtime-compat.ts` has
  it. Add it there and to `tests/integration/node-runtime-compat.test.ts`.

## Tests

- Find the existing ones with
  `grep -rlE "commands/<name>|\"<name>\"" tests --include='*.ts'`.
- A new top-level command needs a `SMOKE_CASES` entry in
  `tests/integration/command-matrix.test.ts`, a row in the README Commands table
  and new command counts (`tests/doc-drift.test.ts`).
- The other contract suites cover a fixed list of commands, so a new command
  with no guards passes them. Write the negative tests yourself: the dry run
  that writes nothing, the missing `--confirm`, the refused path.

## Docs in the same change

`CONTEXT.md`, `skills/cmo/rules/cli-runtime-index.md` (how `/cmo` learns the
command), the README Commands table, `docs/EXIT_CODES.md` when exits change, and
`CHANGELOG.md` under `## Unreleased`.

Then run [mktg-checks](../mktg-checks/SKILL.md), and
[verify-mktg](../verify-mktg/SKILL.md) under both Bun and Node.

Removing a command is a breaking change and the maintainer's call, even when
nothing in the repository calls it.
