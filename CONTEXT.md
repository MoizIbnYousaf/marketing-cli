# CONTEXT.md: Agent Cheatsheet

Read this before calling `mktg`. Live schema always wins: `mktg schema --json`.

## Rules of Engagement

1. **Always use `--json`** (auto-enabled when piped). Compact single-line JSON by default; omit `--pretty`.
2. **Run `mktg doctor --json` first** to verify installed tools, brand state, and integrations.
3. **Never hardcode skill/agent/command counts.** Query `mktg list --json` / `mktg schema --json`.
4. **Always `--dry-run` before mutations**; `--confirm` executes destructive or external actions.
5. **Pass `--cwd <path>`** whenever operating outside `process.cwd()`.

## Core Syntax & Global Flags

```text
mktg <command> [subcommand] [--json] [--dry-run] [--fields <dot.path>]
```

| Flag | Purpose |
|---|---|
| `--json` / `--pretty` | Compact JSON contract (errors are always JSON) / 2-space indent for humans |
| `--format toon` | ~40% smaller TOON encoding for large successful list reads |
| `--fields` | Dot-notation field filter (e.g. `brandSummary.populated,integrations`) |
| `--input <json>` | Raw JSON payload for mutating commands. `--input -` reads stdin |
| `--dry-run` / `--confirm` (cmd) | Preview without side effects / authorize destructive or external writes |
| `--ndjson` (cmd) | Streaming newline-delimited JSON for list/batch commands |
| `--verbose` / `--full` (cmd) | Expanded item shapes / full schema dump |
| `--cwd <path>` | Override target project root (exits 2 if missing) |

## Exit Codes

| Code | Meaning | Action |
|---|---|---|
| 0 | Success (incl. non-blocking findings like `ship-check` warn) | Branch on data fields |
| 1 | Not found | Check ID via `mktg list` / `mktg schema` |
| 2 | Invalid args (`UNKNOWN_FLAG`, `UNKNOWN_FIELD`, `UNSUPPORTED_FLAG`, `CONFLICT`, `IDEMPOTENCY_CONFLICT`, `VERSION_CONFLICT`, `EPHEMERAL_URL_REJECTED`) | Follow `Did you mean` hint or fix conflict |
| 3 | Missing dependency (`MISSING_DEPENDENCY`, `PLAYWRIGHT_UNAVAILABLE`) | Run `mktg doctor --json` for install hint |
| 4 | Execution failed (`publish` partial/failed, `ship-check` block, `TIMEOUT`, `FFMPEG_ERROR`) | Read stdout JSON payload (`adapters[].results[]`, `blockers[]`) |
| 5 | Network error | Retry once or check connectivity |
| 6 | Not implemented | Check `mktg schema <cmd> --json` |

## Start Here: the Growth Loop
```bash
mktg grow --json                             # where things stand + the one next step
mktg grow <step> --input '{...}' --json      # save the step's answer, get the step after it
mktg grow <step> --input - --json < in.json  # same, from stdin (text with apostrophes)
```
`next.who` is `owner` when a person has to answer: show them what the step lists and stop. Data lives in `marketing/growth.json`; people read `marketing/GROWTH.md`. Never edit either by hand.

## Common Agent Workflows

### Bootstrap & Discovery
```bash
mktg init --yes --json                       # scaffold brand/ + install skills/personas
mktg update --host all --dry-run --json      # preview skill/agent sync across all 8 CLI-sync host IDs
mktg setup --json                            # install Claude Code SessionStart hook (use --host all for status)
mktg doctor --json --fields passed,checks
mktg status --json --fields health,brandSummary,integrations,nextActions
mktg index status --json                     # compiled .mktg/index.json health
mktg index query "<term>" --json             # fast lookup across brand, refs, emails, research
mktg route "<request>" --json                # deterministic no-LLM skill routing
```

### Run & Close the Loop
```bash
mktg run <skill> --with-context --budget 4000 --json    # loads skill + relevant brand context
mktg run <skill> --strict --json                        # exit 3 if prereqs missing
mktg run <skill> --complete --writes <paths> --result success --json
mktg brand append-learning --input '{"action":"...","result":"...","learning":"...","nextStep":"..."}'
```
Only `completed` events with `--result success` count as finished work in `mktg plan` and publish readiness.

### Brand Memory, References & Evidence Rigor
```bash
mktg brand freshness --json
mktg brand kit --json                                   # typed colors/typography/visual tokens
mktg brand claims --json                                # Claims Blacklist hard gate
mktg brand evidence --strict --include-refs --json      # epistemic tags, em dashes, attributions
mktg brand refs scan --json                             # read-only discovery (add --write to save)
mktg brand refs add <slug> --category brand-design --source <path> --dry-run --json
mktg brand refs verify --strict --json
mktg brand research init <slug> --question "..." --depth full --json
mktg brand research check <slug> --strict --json
mktg brand research blind-review-packet <slug> --json   # strips conclusion for unbiased review
mktg lint campaign marketing/calendar.json --json        # local report with profile and date checks
mktg lint copy <file...> --json                         # structural anti-slop & blacklist lint
```

### Campaign Email Studio (no sending)
```bash
mktg email list --json
mktg email new <slug> --file draft.html --subject "..." --idempotency-key k1 --json
mktg email save <slug> --file v2.html --expected-sha <sha> --json
mktg email versions <slug> --diff 1..2 --json
mktg email snapshot <slug> --viewports desktop-640,mobile-390 --images-off --json
mktg email qa <slug> --reader-state state.json --json
```
Email dispatch stays strictly in `mktg publish --adapter resend --dry-run|--confirm`.

### Video Craft & Delivery
```bash
mktg media probe <file> --json
mktg media encode <in> <out> --preset x --fps 60 --loudnorm --dry-run --json
mktg media loudnorm <in> <out> --target-lufs -14 --true-peak -1.0 --dry-run --json
mktg media sample <file> --count 12 --cuts --mobile-width 390 --json
mktg media readability <file> --mobile-width 390 --json
mktg media check <file> --platform both --check-audio --json
mktg media encode clip.mov demo.mp4 --audio-file effects.wav --dry-run --json
mktg media check demo.mp4 --require-audio --json
```

### Visual Ad Packs
```bash
mktg ad init <campaign> --direction "..." --brand-assets logo.svg --confirm-direction --json
mktg ad concept add <campaign> --id c1 --angle-type proof --premise "..." --headline "..." --json
mktg ad render <campaign> --backend html --dry-run --json
mktg ad check <campaign> --strict --json
mktg ad pack <campaign> --json
```

### Publishing & Status Truth

Use the [calendar and media guide](docs/campaign-review.md) for existing posts. Confirm the provider draft ID, exact profile and current state before a write. A planned Typefully draft stays inert even when it has a date. Scheduled edits affect delivery.

```bash
mktg publish --list-adapters --json
mktg publish --adapter postiz --diagnose --json
mktg publish --adapter <name> --dry-run --input '<manifest>' --json
mktg publish --adapter <name> --confirm --input '<manifest>' --json
```
Status enum (definitions in `skills/cmo/rules/publish-index.md`): `queued-local` (native queue, NOT sent) | `draft-external` (external draft, NOT scheduled) | `sent` (confirmed sent/scheduled) | `written-file` | `failed` (check provider if Unconfirmed) | `skipped`. `published` counts `sent` only. Any `failed` item exits `4`.

### SEO, Catalogs, Compete & Studio
```bash
mktg catalog list --json
mktg seo status --json
mktg seo link-project --input '{"projectId":"proj_123","domain":"example.com"}' --json
mktg seo sync-keywords --dry-run --json
mktg compete list --json                    # offline; use `compete scan` to fetch
mktg studio --dry-run --json --intent cmo --session <id>
mktg tool --list --json                     # list 12 standalone MIT CLIs in tools/clis/ (run: mktg tool <name> [args])
```

### Research Backend Matrix
| Job | Preferred | Fallback |
|---|---|---|
| KD / volume / SERP / backlinks / GSC | OpenSEO MCP (`mktg seo status`) | Mark numeric metrics `unknown` |
| Open-web discovery / communities | Exa MCP (`EXA_API_KEY`) | Local context marked `~` estimated |
| External social scheduling | Postiz (`POSTIZ_API_KEY`) / Typefully | `mktg-native` queue or `file` adapter |

## Brand Files (Contract in `brand/SCHEMA.md`)

All in project-root `brand/`: `voice-profile.md` (30d), `positioning.md` (30d), `audience.md` (30d), `competitors.md` (30d), `landscape.md` (14d claims / 90d), `keyword-plan.md` (90d), `creative-kit.md` (180d), `stack.md` (180d), `assets.md` (append-only), `learnings.md` (append-only). Non-templated companion: `cmo-preferences.md` (90d).
