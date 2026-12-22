# CLI Runtime Index

Live schema wins: if this file disagrees with `mktg schema --json`, trust the live CLI.

## Startup Discovery

```bash
mktg grow --json
mktg status --json --fields health,brandSummary,integrations,nextActions
mktg doctor --json --fields passed,checks
mktg index status --json
mktg schema --json --fields commands.name,commands.flags,commands.subcommands
```

## Core Command Families

| Command | Subcommands / Role |
|---|---|
| `schema` | Discover flags, subcommands, output JSON Schema (`mktg schema <cmd> --json`). |
| `init` | Bootstrap `brand/`, skills, agents (`--from <url>` for site import). |
| `doctor` | Health checks (`--fix` auto-remediates; `--dry-run` previews). |
| `status` | Project marketing state, brand summary, integration checks, next actions. |
| `index` | Local lookup index: `build` (default, `--check`), `query <term>`, `status`. |
| `list` | Installed skills and routing metadata (`--routing`, `--format toon`). |
| `route` | Deterministic no-LLM skill routing (`mktg route "<ask>" --json`). |
| `run` | Load skill (`--with-context --budget <n>`, `--strict`), close loop (`--complete --writes <paths> --result success`; leaves out the skill text unless `--with-skill`). |
| `skill` | `info`, `validate`, `graph`, `check`, `register`, `evaluate`, `unregister`, `add`, `history`, `log`. |
| `brand` | `export`, `import`, `update`, `freshness`, `diff`, `append-learning`, `claims`, `evidence` (`--strict`), `kit`, `refs` (`list\|scan\|add\|update\|rename\|retire\|verify`), `research` (`init\|check\|blind-review-packet`), `delete`, `reset`. |
| `context` | Compile token-budgeted brand context (`--layer`, `--budget`). |
| `grow` | The growth loop: bare for the next step; `goal`, `numbers`, `focus`, `move`, `message`, `agree`, `made`, `approve`, `live`, `progress`, `measure`, `avoid`, `drop` save a step (`--input '{...}'`, or `--input -` for stdin). |
| `plan` | Task queue, the growth step first: default list, `next`, `complete <id>`, `--save`. |
| `publish` | Route to `mktg-native`, `postiz`, `typefully`, `resend`, `file` (dry-run default; exit 4 on any failed item). |
| `compete` | `list` (default, offline), `watch <url>`, `scan` (network), `diff <url>`. |
| `seo` | OpenSEO state: `status`, `link-project`, `sync-keywords` (`--confirm`), `open`. |
| `catalog` | External REST/MCP catalogs: `list`, `info`, `sync`, `status`, `add`. |
| `email` | Versioned templates & QA: `list`, `get`, `new`, `save`, `versions` (`--diff`), `preview`, `snapshot` (`--images-off`), `qa`. |
| `media` | Video pipeline: `probe`, `check`, `encode` (`--preset`), `loudnorm`, `sample` (`--cuts`), `readability`. |
| `ad` | Visual ad packs: `init`, `concept add`, `render`, `check`, `pack`. |
| `lint` | Structural copy QA: `copy` (em dashes, markers, Claims Blacklist, unsourced customer counts and results, unattributed numbers, empty words, duplicates, meta-commentary). |
| `transcribe` | Audio/video -> transcript (`yt-dlp` + `ffmpeg` + `whisper-cli`). |
| `tool` | Inspect/run integrated helper tools (`mktg tool --list`). |
| `studio` | Launch/preview local Studio dashboard (`--dry-run --intent cmo`). |
| `verify` / `ship-check` | For releasing marketing-cli itself, not a project: verification suites and a go/no-go verdict (`block` = exit 4). |
| `cmo` / `update` / `release` / `setup` | Headless `/cmo`, package/skill refresh (`--check`, `--upgrade`), release, SessionStart hook. |

## Discipline
- Always pass `--json` (use `--format toon` for large read lists if supported).
- Always pass `--fields` to keep payloads compact.
- Always pass `--dry-run` before mutating or external calls; `--confirm` for destructive ops.
- Always pass `--cwd <path>` across repos; never assume `process.cwd()` matches a sibling checkout (`marketing-cli/`, `mktg-site/`, legacy `mktg-studio/`).
- Never hardcode command or skill counts in agent logic.
