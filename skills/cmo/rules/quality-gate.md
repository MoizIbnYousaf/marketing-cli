# Quality Gate: Pre-Ship Pipeline & AI Slop Audit

Run before shipping copy (`direct-response-copy`, `seo-content`, `email-sequences`, `content-atomizer`, `newsletter`, `lead-magnet`, `social-campaign`, `competitor-alternatives`, `marketing-brief`). Do NOT apply to raw research or technical markup. For a `mktg grow` move, the one reader in `rules/grow.md` is enough; score only when the owner asks for a score. For strategy documents, invoke `mktg-strategy-reviewer` (decision logic, not prose polish).

## 4 Structural Anti-Slop Dimensions

Fix the production gap, not just synonyms:
1. **Empty polish:** Well-formatted prose with no falsifiable idea, concrete example, evidence, or decision.
2. **Reader-effort dumping:** Unsynthesized length shifting verification or interpretation onto the reader.
3. **Unjustified proliferation:** Variants created without distinct audience or distribution jobs.
4. **Hype exceeding proof:** Hooks, urgency, or superlatives stronger than cited evidence.

## How to Audit (Gate 2)

1. Run `mktg lint copy <file...>` (em dashes, unresolved markers, Claims Blacklist, customer counts and results with no source, unattributed metrics, empty words, duplicates, meta-commentary).
2. Read [references/ai-slop-patterns.md](../references/ai-slop-patterns.md) and scan the full draft in sequence.
3. Check structural patterns (triple anaphora, "It's not X, it's Y", dramatic reveals), filler openers, vocabulary tells, and batch-level uniformity.
4. Compare against `brand/voice-profile.md` and rewrite failing lines in place.

## Full Pre-Ship Pipeline

| # | Gate | Purpose | How /cmo invokes | Fail behavior |
|---|---|---|---|---|
| 1 | Structural first pass | Hook, thesis, promise, stakes. Fastest gate; kills misses early. | Run [Structural first pass](#structural-first-pass) below; if external `editorial-first-pass` is installed, run it as advisory. | Bounce back to the content skill before gate 2. |
| 2 | AI slop audit | Line-by-line check against `references/ai-slop-patterns.md` + `mktg lint copy`. | Run [How to Audit](#how-to-audit) on every asset not self-audited; if external `ai-check` is installed, run it as advisory. | Rewrite flagged lines in place before review. |
| 3 | `mktg-content-reviewer` agent | Voice-profile consistency and AI detection gate. | Spawn agent (or load `references/agents/content-reviewer.md`). Pass = `VERDICT: SHIP` (overall ≥ 8/10, the agent's own band). | Loop back with exact Before/After fixes. |
| 4 | `mktg-seo-analyst` agent (SEO assets only) | Keyword targeting, intent match, on-page and AI-search readiness. | Spawn agent (or load `references/agents/seo-analyst.md`). Pass = overall score ≥ 8/10. | Loop back with ranked keyword-gap fixes. |

The checks in this file decide gates 1 and 2; an installed external skill is advisory only. Run it without stopping the pipeline: if it asks which path to take, record its findings and continue with this file's verdict, and if the two disagree, report both and go with this file's. Gates 3 and 4 use `agents/review/` (or inline copies in `references/agents/`).

### Structural first pass

Answer yes or no for the full asset:
1. **Hook:** Headline and first 3 sentences earn attention without throat-clearing?
2. **Thesis:** One arguable claim within the first 150 words?
3. **Promise:** At least 3 of: transformation, urgency, credibility, specificity, emotional pull? Never at the cost of the owner's limits or tone.
4. **Stakes:** Clear by paragraph 4 why it matters now or what ignoring it costs?

Any "no" fails Gate 1 with one concrete rework note per failed item.

### Gate Matrix

| Output | G1 | G2 | G3 | G4 |
|---|---|---|---|---|
| Landing page (`direct-response-copy`) | Yes | Yes | Yes | If SEO |
| Sales copy, cold email | Yes | Yes | Yes | - |
| SEO article (`seo-content`), comparison (`competitor-alternatives`), `ai-seo` | Yes | Yes | Yes | Yes |
| `email-sequences`, `newsletter`, `lead-magnet` | Yes | Yes | Yes | - |
| Atomized social (`content-atomizer`) | - | Yes (batch) | Yes (batch) | - |
| Research / strategy | - | - | - | - |
| Visual assets | `brand-kit-playground` / `mktg ad check` | - | - | - |

Never skip gates silently. If the user asks to bypass, name the concrete risk first and confirm.

```
PIPELINE: pre-ship-gates
INPUT:    <file path>
STEPS:
  1. Structural first pass (plus editorial-first-pass if installed) -> PASS required
  2. AI slop audit + mktg lint copy (plus ai-check if installed) -> rewrite in place
  3. Agent: mktg-content-reviewer -> VERDICT: SHIP (overall ≥ 8/10) required
  4. Agent: mktg-seo-analyst -> overall ≥ 8/10 required (SEO assets only)
OUTPUT:   ready-to-ship flag + final asset path
FAIL:     return to content skill with aggregated fixes
```
