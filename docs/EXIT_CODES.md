# Exit Codes

All `mktg` CLI commands return structured exit codes. Errors are returned via `core.Refusal` (`blood/core/refusal.blood`) and formatted by `blood/mktg/output.blood`: commands never throw.

## Code Reference

| Code | Label | Constructor | When |
|------|-------|-------------|------|
| 0 | success | `mktg.output.Done { exit: 0, .. }` | Command completed. Includes non-failing findings: `ship-check` verdict `pass` or `warn` (warnings are non-blocking), `mktg compete` (bare watch list), and any `--dry-run` plan |
| 1 | not found | `core.not_found(what, fixes)` / `core.io(path, why)` | Skill, file, agent, or resource not found, permission denied, or file I/O error. Also what Studio refuses in `mktg cmo take`, `listen`, `leave`, `mktg show` and `mktg studio do`, such as `REPLACED` (another agent is the CMO now), `NO_CMO` (nobody is), `UNAUTHORIZED` (only the person may do it) and `CONFLICT`. `NOT_FOUND` when `mktg accounts wait` or `answer` names a sign-in that is over. `NO_BRAND_VOICE` when `mktg voice say` runs before the person chose a voice, `BRAND_VOICE_UNREADABLE` when that file is damaged. Also emitted for `UNHANDLED_ERROR` on unexpected failures. `NOT_UPGRADED`, `UPGRADE_HELD_BACK`, `UPGRADE_FAILED` and `NPM_UPGRADE_FAILED` when `mktg update --upgrade` did not end with the latest version |
| 2 | invalid args | `core.invalid(message, fixes)` / `core.conflict(message, fix)` / `core.only_the_person(what, fix)` | Bad arguments, missing required input, non-interactive mode without `--input`. Also `UNKNOWN_FLAG` (unrecognised `--flag`, with a `Did you mean` hint), `UNKNOWN_FIELD` (bad `--fields` path), `UNSUPPORTED_FLAG` (flag exists but the selected `--adapter` does not support it; suggestions list the supported adapters), a non-existent `--cwd`, `mktg publish --adapter <unknown>` or a repeated `--adapter` (`INVALID_ARGS`, suggestions list the valid adapters; refused before anything runs), `NEEDS_PERSON` (`mktg accounts add` without a terminal or the values in the environment: the person has to run it), `WRONG_ADDRESS` (what was passed to `mktg accounts answer` is not from the page that is open) and `NOTHING_ASKED` (nothing waits for an answer), `OTHER_PROJECT` (the open Studio belongs to another folder), a file for `mktg show` that lies outside the project or is no page, picture or video, and `SETTINGS_PARSE_ERROR` (`mktg setup` found an unparseable `.claude/settings.json`). `NEEDS_YES`: it would go public, reach people, change an account or cost money, and there is no yes from the person that covers it. Nothing was done. See [A yes from the person](#a-yes-from-the-person). `UPGRADE_BY_HAND` when mktg cannot upgrade this copy itself; the suggestions have the command |
| 3 | dependency missing | `core.missing(what, fixes)` | Required CLI tool or runtime dependency not installed. `NOT_CONNECTED` when ElevenLabs has no key or refuses it (bare `mktg voice` reports this as data and exits 0). `STUDIO_NOT_OPEN` when `mktg cmo take`, `listen`, `who`, `leave`, `mktg show` or `mktg studio do` finds no Studio or only one of somebody else, or Studio closes while `listen` waits, and when `mktg studio` could not open it, for example because the port is taken. `OLDER_STUDIO` when the open one is from an earlier version: close it with `mktg studio --close`. `STUDIO_NOT_FOUND` when Studio is not installed beside mktg. Also `mktg release --confirm` when npm auth is missing (`NPM_AUTH_MISSING`) or when npm has `ignore-scripts=true` (`NPM_SCRIPTS_DISABLED`); nothing is changed in either case. Also `mktg tool <name>` when the key of that tool is not set, and `mktg transcribe` when the speech model cannot be loaded |
| 4 | execution failed | `core.Refusal { exit: 4, .. }` / `Done { exit: 4, .. }` | `STUDIO_FAILED` when a Studio in the terminal ended with an error, or did not answer; `mktg cmo` `TIMEOUT` (subprocess exceeded `--timeout`); `mktg verify` `SUITE_FAILED`; `mktg ship-check` verdict `block` (full report returned as data: `verdict:"block"`, `blockers[]`, not an error envelope); `mktg release` when a stage fails after the release commit (full state returned as data: `ok:false`, `failed_stage`, `recovery[]`); `mktg publish` when any item failed, in a dry run or a confirmed run (full publish result returned as data: `failed>0`, `adapters[].results[].status:"failed"` with `detail`); `mktg outbox retry` when the post needs a person again (the post returned as data); `mktg compete scan` and `mktg catalog sync` when no page or release at all could be read (full result returned as data: every entry has an error); `mktg ad render` when no concept could be prepared (full result returned as data); `mktg skill validate` when the skill is not valid (the full report returned as data: `valid:false`, `errors[]`); `CONNECT_FAILED`, `OUTBOX_REFUSED`, `NO_RESULTS`, `TIMER_FAILED`, `ELEVENLABS_REFUSED`, `ELEVENLABS_UNCLEAR` |
| 5 | network error | `core.network(message)` | Network request failed, or `ELEVENLABS_BUSY` |
| 6 | not implemented | `core.not_built(what)` | Reserved for unimplemented commands (`NOT_IMPLEMENTED`). Not for "this adapter does not support this flag": that is exit 2 `UNSUPPORTED_FLAG` |

## Findings vs failures

Some commands report a *finding* that an agent must act on, but which is not a process failure. These exit 0 and carry the signal in data:

| Command | Finding | Where to look |
|---|---|---|
| `mktg ship-check` | non-blocking warnings | `verdict:"warn"`, `warnings[]` (exit 0). `verdict:"block"` is exit 4 with `blockers[]` |
| `mktg publish` | none: a failed item is a failure | Exit 4 with the full result as data whenever `failed>0`. This holds for a dry run too: an item that cannot be planned (missing key, unconnected provider, provider error on a read) would fail the same way on a real run. Items that succeeded in the same run are still reported (`published`, `drafts`, `queuedLocal`, `writtenFiles`) |
| `mktg show` | the page has faults, or no window of Studio is open, so it was not opened for the person | `shown:false`, `next`, `look.faults[]`. `look.state:"unchecked"` with `look.why` when the check did not finish: then the page is shown |
| `mktg compete` (bare) | tracked watch list | `urls[]`, `total`, `help[]` (offline; `mktg compete scan --json` performs the network scan) |
| `mktg lint media` | banned or retired wording on a picture or a film | Full report as data: `ok:false`, `issues[]` with `phrase`, `replacement` and `timestamp`. Exit 4. `mktg lint copy` answers with the error `LINT_FAILED` and exit 1 instead |
| `mktg brand truth check` | site or copy disagrees with `brand/product-truth.md`, says a phrase retired in `brand/claims.md`, or the outbox cannot be read | `ok:false`, `mismatches[]` (exit 0). `--strict` exits 4 with the same report |
| `mktg lint campaign` | posts of a calendar that are twice in it, name the wrong account or day, or miss a file | Full report as data: `ok:false`, `errorCount`, `issues[]` with `row` and `rule` (exit 0). `--strict` answers with the error `CAMPAIGN_REVIEW_FAILED` and exit 4 |
| `mktg media check` | a file that the place would refuse or spoil | Full report as data: `ok:false`, `errorCount`, `checks[]` (exit 0) |
| `mktg community check` | a draft breaks a seeded community rule | Full report as data: `ok:false`, `issues[]` with `source` and `verified`. Exit 4. Warnings alone stay exit 0 |
| `mktg schedule verify` / `recheck` | dishonest states, drifted files, copy or rights faults | `ok:false`, `issues[]`. Exit 0 unless `--strict`, then exit 4 |

## A yes from the person

`NEEDS_YES` (exit 2) has one more field than other errors, `error.yes`:

| Field | What it is |
|---|---|
| `leaves` | All that would leave, as a list of `{what, parts}`: words, pictures, platforms, accounts, recipients, time, price. Show the person all of it |
| `say` | The question to ask them |
| `changed` | What is not as it was when they were last asked, for example `item 0 (typefully): text`. Empty the first time |
| `command` | The same command with room for their yes: `--yes-by "<their name>" --said "<their words>" --yes-to <code>` |
| `code` | What `--yes-to` in that command carries: it stands for exactly this, shown now. The yes to it counts, and a yes that was refused never does, however often the same command is run again |

`error.message` says why there is no yes yet. When `error.yes` is missing, the run cannot be asked about right now, and the message says what to do: another run is doing the same, or the record of earlier yeses cannot be read or written.

## Agent Usage

Read the exit code first. With `--json`, standard output then holds one of two things:

```bash
mktg list --json          # exit 0: the command's own data, with nothing around it
# {"skills":[...],"total":43,...}

mktg list --nope --json   # any other code: usually an error object
# {"error":{"code":"UNKNOWN_FLAG","message":"...","suggestions":["..."]},"exitCode":2}
```

- An error always has `error.code`, `error.message` and `error.suggestions`, and its `exitCode` is the code of the process. This includes `UNHANDLED_ERROR` (exit 1), when a command breaks.
- An error of `mktg accounts connect`, `wait` and `answer` also has `next`: what to say or run instead.
- Exit 4 can hold the full result instead of an error object, as the table above says for `publish`, `ship-check`, `release` and `skill validate`.
- Exit 0 means the command ran, not that everything is well. `mktg doctor` exits 0 with `"passed": false` when a check fails.

## Security Utilities

Related to error handling, the Blood core and ground layers enforce:

- **`ground.inside.path` / `ground.inside.open` (`blood/ground/inside.blood`) and `core.inside.find` / `core.inside.open` (`blood/core/files/inside.blood`)**: Validate paths stay within the project root. Reject absolute paths, `..` traversal, symlink escapes, and hidden files/directories.
- **`core.say.refuse_control` (`blood/core/words/say.blood`)**: Rejects ASCII/Unicode control characters (allowing tabs and newlines for markdown).
- **`core.say.refuse_encoded` (`blood/core/words/say.blood`)**: Rejects double-encoded percent signs (`%25XX`) and single-layer percent-encoded path-critical bytes (`%2e`, `%2f`, `%5c`, `%00`, `%09`, `%0a`, `%0d`).
- **`core.project.inside` (`blood/core/files/project.blood`)**: Runs control-character rejection, percent-encoding detection, and path containment in sequence.
- **`core.resource_id` (`blood/core/refusal.blood`)**: Restricts resource IDs to lowercase alphanumeric, hyphens, underscores, and dots (max 128 chars).

## Source

Defined in `blood/core/refusal.blood` (`core.Refusal.exit: u8`, `0` to `6`) and formatted in `blood/mktg/output.blood` (`mktg.output.Done`).
