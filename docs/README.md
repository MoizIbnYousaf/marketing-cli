# docs/

Documentation for `mktg` internals and contracts.

For runtime agent operation, start with root `CONTEXT.md` and the /cmo
indexes under `skills/cmo/rules/`:
`cli-runtime-index.md`, `publish-index.md`, and `studio-api-index.md`.

| File | What it covers |
|------|----------------|
| [skill-contract.md](skill-contract.md) | Skill format spec: frontmatter, body structure, manifest entry, cross-harness CI checks, and validation |
| [transcribe.md](transcribe.md) | `mktg transcribe` command: usage, flags, pipeline, and dependencies |
| [EXIT_CODES.md](EXIT_CODES.md) | Exit code reference: codes 0-6, constructors, findings vs failures, and security utilities |
| [cli-improvement-plan.md](cli-improvement-plan.md) | Phased CLI improvement plan: honest run lifecycle, plan/publish truth, and portable route |
| [openseo-integration-plan.md](openseo-integration-plan.md) | Historical OpenSEO integration plan (decision history; see `mktg seo status --json` and `catalogs-manifest.json` for current v0.1.6 contract) |

## Subdirectories

| Directory | Contents |
|-----------|----------|
| `integration/` | Ecosystem integration notes and contracts |
| `thermo/` | Thermo (release/health) reports |
| `solutions/` | Past solutions and learnings |
