# Sub-Agent & Persona Orchestration

`/cmo` is the only orchestrator. Workers never spawn other workers. Use host-native subagents when available; on hosts without custom-agent directories, load the matching skill-local persona from `../references/agents/<name>.md` and run it in-context or via a generic subagent.

## The 7 Specialist Personas

| Persona | Category | Writes | Skill Methodology | Local Copy |
|---|---|---|---|---|
| `mktg-brand-researcher` | research | `brand/voice-profile.md` | `brand-voice` | `references/agents/brand-researcher.md` |
| `mktg-audience-researcher` | research | `brand/audience.md` | `audience-research` | `references/agents/audience-researcher.md` |
| `mktg-competitive-scanner` | research | `brand/competitors.md` | `competitive-intel` | `references/agents/competitive-scanner.md` |
| `mktg-backlink-prospector` | research | `.seo/backlink-targets.json` | `off-page-seo` | `references/agents/backlink-prospector.md` |
| `mktg-content-reviewer` | review | none (read-only score) | `quality-gate.md` | `references/agents/content-reviewer.md` |
| `mktg-seo-analyst` | review | none (read-only score) | SEO audit rubric | `references/agents/seo-analyst.md` |
| `mktg-strategy-reviewer` | review | none (read-only verdict) | Strategy rubric | `references/agents/strategy-reviewer.md` |

## Dispatch Rules

1. **Batch concurrently.** When a move needs research, spawn the researchers it needs (`brand-researcher`, `audience-researcher`, `competitive-scanner`) in ONE parallel batch, each with the question the move depends on. After content/SEO drafts land, spawn `content-reviewer` (+ `seo-analyst` for SEO assets) together.
2. **Pass paths, not full prose.** Hand each worker the target file paths, compact scope, and required output contract so the orchestrator stays thin.
3. **Reserve capacity for blind review.** For full research packs (`mktg brand research`), use `mktg brand research blind-review-packet <slug>` so the independent reviewer reads raw evidence BEFORE seeing the team's conclusion.
4. **Leaf separation (merge vs report).** Reconcile conflicting findings explicitly in a merge step; never silently overwrite one agent's finding with another's. Review agents stay read-only by default.
5. **Sequential fallback.** If subagents are unavailable, execute the 3 foundation skills sequentially: `brand-voice` -> `audience-research` -> `competitive-intel`.

## Gate Thresholds

- `mktg-content-reviewer` (Gate 3): `VERDICT: SHIP` (overall >= 8/10). `SHIP WITH FIXES` or `REWRITE` fails.
- `mktg-seo-analyst` (Gate 4, SEO assets): overall >= 8/10.
- `mktg-strategy-reviewer`: `PASS` proceeds; `REVISE` fixes material gaps and re-checks once; `REJECT` returns to diagnosis/evidence.

## Anti-Patterns
- Spawning research agents sequentially instead of one parallel batch.
- Asking a review agent to rewrite files (they score/report only).
- Writing `.seo/backlink-targets.json` inside `brand/` (it is project state, not brand memory).
- Letting any agent spawn another agent.
