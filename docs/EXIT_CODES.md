# Exit Codes

All `mktg` CLI commands return structured exit codes. Errors are returned via `CommandResult`: commands never throw.

## Code Reference

| Code | Label | Constructor | When |
|------|-------|-------------|------|
| 0 | success | `ok(data)` | Command completed. Includes non-failing findings: `ship-check` verdict `pass` or `warn` (warnings are non-blocking), `mktg compete` (bare watch list), and any `--dry-run` plan |
| 1 | not found | `notFound(what, suggestions?, docs?)` / `permissionError(path, operation)` / `ioError(path, message)` | Skill, file, agent, or resource not found, permission denied, or file I/O error. Also emitted for `UNHANDLED_ERROR` when a handler throws |
| 2 | invalid args | `invalidArgs(message, suggestions?, docs?)` / `missingInput(example)` / `unsupportedFlag(flag, selected, supported)` | Bad arguments, missing required input, non-interactive mode without `--input`. Also `UNKNOWN_FLAG` (unrecognised `--flag`, with a `Did you mean` hint), `UNKNOWN_FIELD` (bad `--fields` path), `UNSUPPORTED_FLAG` (flag exists but the selected `--adapter` does not support it; suggestions list the supported adapters), a non-existent `--cwd`, `mktg publish --adapter <unknown>` or a repeated `--adapter` (`INVALID_ARGS`, suggestions list the valid adapters; refused before anything runs), and `SETTINGS_PARSE_ERROR` (`mktg setup` found an unparseable `.claude/settings.json`) |
| 3 | dependency missing | `missingDep(dep, suggestions?, docs?)` | Required CLI tool or runtime dependency not installed. Also `mktg release --confirm` when npm auth is missing (`NPM_AUTH_MISSING`) or when npm has `ignore-scripts=true` (`NPM_SCRIPTS_DISABLED`); nothing is changed in either case |
| 4 | execution failed | `skillFailed(skill, message, suggestions?, docs?)` | Skill execution error; `mktg cmo` `TIMEOUT` (subprocess exceeded `--timeout`); `mktg verify` `SUITE_FAILED`; `mktg ship-check` verdict `block` (full report returned as data: `verdict:"block"`, `blockers[]`, not an error envelope); `mktg release` when a stage fails after the release commit (full state returned as data: `ok:false`, `failed_stage`, `recovery[]`); `mktg publish` when any item failed, in a dry run or a confirmed run (full publish result returned as data: `failed>0`, `adapters[].results[].status:"failed"` with `detail`) |
| 5 | network error | `networkError(message, docs?)` | Network request failed |
| 6 | not implemented | `notImplemented(command)` | Command exists in schema but handler not yet built. Not for "this adapter does not support this flag": that is exit 2 `UNSUPPORTED_FLAG` |

## Findings vs failures

Some commands report a *finding* that an agent must act on, but which is not a process failure. These exit 0 and carry the signal in data:

| Command | Finding | Where to look |
|---|---|---|
| `mktg ship-check` | non-blocking warnings | `verdict:"warn"`, `warnings[]` (exit 0). `verdict:"block"` is exit 4 with `blockers[]` |
| `mktg publish` | none: a failed item is a failure | Exit 4 with the full result as data whenever `failed>0`. This holds for a dry run too: an item that cannot be planned (missing key, unconnected provider, provider error on a read) would fail the same way on `--confirm`. Items that succeeded in the same run are still reported (`published`, `drafts`, `queuedLocal`, `writtenFiles`) |
| `mktg compete` (bare) | tracked watch list | `urls[]`, `total`, `help[]` (offline; `mktg compete scan --json` performs the network scan) |

## Agent Usage

Agents can check exit codes programmatically:

```bash
mktg doctor --json
# Returns: { "ok": true, "exitCode": 0, ... } or { "ok": false, "exitCode": 3, ... }
```

All commands support `--json` for structured output. The `ok` and `exitCode` fields are always present in JSON responses, including the `UNHANDLED_ERROR` (exit 1) envelope emitted when a handler throws.

## Security Utilities

Related to error handling, `src/core/errors.ts` also exports:

- **`sandboxPath(root, untrusted)`**: Validates a path stays within the project root. Rejects absolute paths, `..` traversal, and symlinks at any existing path component.
- **`parseJsonInput(raw)`**: Parses JSON with a 64 KB UTF-8 size limit and prototype pollution detection (`__proto__`, `constructor`).
- **`rejectControlChars(input, fieldName?)`**: Rejects ASCII/Unicode control characters (allowing tabs and newlines for markdown).
- **`validateResourceId(id, resourceType?)`**: Restricts resource IDs to lowercase alphanumeric, hyphens, underscores, and dots (max 128 chars).
- **`detectDoubleEncoding(input)`**: Rejects double-encoded percent signs (`%25XX`) and single-layer percent-encoded path-critical bytes (`%2e`, `%2f`, `%5c`, `%00`, `%09`, `%0a`, `%0d`).
- **`validatePathInput(root, untrusted)`**: Runs `rejectControlChars`, `detectDoubleEncoding`, and `sandboxPath` in sequence.

## Source

Defined in `src/core/errors.ts` with types in `src/types.ts` (`ExitCode = 0 | 1 | 2 | 3 | 4 | 5 | 6`).
