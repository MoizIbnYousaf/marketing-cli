# Manual Research Mode (Ahrefs MCP unavailable)

When `mcp__ahrefs__*` tools aren't available, the skill still works — keyword data quality just drops. The goal of this fallback is to produce *good-enough* keyword research to populate the roadmap, not to pretend Ahrefs-grade data is there.

Be honest with the user: "Ahrefs MCP isn't connected, so I'll work in manual mode. We'll have less precise volume/KD numbers, but we can still ship a roadmap. You can re-run with Ahrefs later to refine it."

## Three substitution patterns

### 1. User pastes data from their UI

If the user has Ahrefs, Semrush, Mangools, Ubersuggest, or similar — ask them to paste:

- Their domain's DR / DA / authority score
- Top 20 competitor organic keywords (export CSV → paste here)
- Striking-distance keywords (pos 5-20 in their GSC)
- Comparison-keyword volumes for the pairs we want to target

Parse the pasted CSV/text into the same `.seo/keyword-research.json` schema you'd build from Ahrefs. Validate columns; warn if KD or volume are missing.

### 2. Web-search-based competitor reverse-lookup

If the user has nothing:

1. **Identify competitors** — ask the user, or pull from their pricing page / about page.
2. **Web search for each competitor**: use built-in web search to query `"<competitor name> alternatives"` and `"<competitor name> vs"`. Look at:
   - Autocomplete suggestions on Google
   - "People also ask" boxes
   - Related searches at the bottom of the SERP
3. **Inspect top-3 ranking competitor-alternative pages**: these are your benchmark. Capture their H1/H2/comparison structure to understand intent and quality bar.
4. **Estimate volume crudely.** Use Google Trends (web search) for relative interest, and mark numeric volume `unknown` unless confirmed via OpenSEO or a keyword tool.

Document estimated volumes as **ranges** (e.g. "100-500 monthly") and **mark as estimated** in `keyword-research.json` (`"source": "estimated"`). The user can refine later.

### 3. Manual question-driven discovery

Failing all the above, ask through the host's blocking question tool:

- "Who are your 3-5 most-known direct competitors?"
- "What problems do customers tell you they're trying to solve when they sign up?"
- "What tools did customers tell you they tried before yours?"
- "What does your ideal customer's job title look like? Industry?"

From those answers, generate hypothesis keywords:
- Competitor names -> `/alternatives/[competitor]` candidates
- Stated problems -> `/for/[use-case]` candidates
- Industries / personas -> `/for/[audience]` candidates

Mark all as unvalidated and **encourage the user to validate volumes via OpenSEO (`openseo`) or free tools** before deep work:
- Google Keyword Planner (free with any Google Ads account)
- Mangools KWFinder free tier (5 queries/day)
- Keywords Everywhere browser extension (paid, but cheap)

## What's degraded vs OpenSEO / Ahrefs mode

Be explicit with the user about what's missing:

| Capability | OpenSEO / Ahrefs mode | Manual mode |
|---|---|---|
| Keyword volume | Measured monthly searches | Range estimate or `unknown` |
| Keyword difficulty (KD) | 0-100 score | Heuristic ("competitive" if top-3 are established sites) |
| Traffic potential | Per-keyword TP score | Not available; use volume x CTR estimate |
| Striking-distance | GSC pos 5-20 via OpenSEO MCP | Requires user to paste GSC data manually |
| Backlink target research | Competitor referring domains | Manual: who links to top-3 competitor results? |
| SERP overview | Top 10 with authority per result | Built-in web search/fetch of top results |

## Roadmap impact

In manual mode, the roadmap doc should:
- Front-load the "validate this volume" step on every phase
- Use 3-tier confidence labels per row: `high`, `medium`, `estimated`
- Include a top-of-doc note: "Manual research mode: refine with OpenSEO when connected."

When OpenSEO (or Ahrefs) MCP becomes available later, run an "Initialize: refresh" pass to upgrade `estimated` rows to measured numbers.
