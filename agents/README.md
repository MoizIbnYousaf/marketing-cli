# Marketing CLI Agents

Research and review sub-agents used by `/cmo`.

`mktg init` and `mktg update` (or `mktg update --host all`) install these files
across supported agent hosts (for example `~/.claude/agents/` in Claude Code)
with a `mktg-` prefix to avoid collisions, and mirror inline personas under
`skills/cmo/references/agents/` for hosts without standalone agent directories.

## Agent set

`agents-manifest.json` is the source of truth. Research agents (`research/`):

- `mktg-brand-researcher`
- `mktg-audience-researcher`
- `mktg-competitive-scanner`
- `mktg-backlink-prospector`

Review agents (`review/`):

- `mktg-content-reviewer`
- `mktg-seo-analyst`
- `mktg-strategy-reviewer`

## Rules

- Agents do not call other agents.
- Agents do not orchestrate. `/cmo` orchestrates.
- Research agents may write only their declared target files (`brand/` files, or `.seo/backlink-targets.json` for `mktg-backlink-prospector`).
- Review agents score and critique; they do not mutate project files.

The source of truth is `../agents-manifest.json`.
