# Cross-API Compound Recipes

Single APIs answer single questions. Compound recipes (chaining two or three live tools in one move) answer the questions a single SEO database alone can't. The four recipes here are mktg-native and depend only on tools in the active stack: **OpenSEO MCP** (measured metrics), **Exa MCP** (`deep_search_exa`, `web_search_advanced_exa`, `company_research_exa`, `people_search_exa`, Exa Websets), **gh CLI**, **DeepWiki** (optional), and built-in web search/fetch (`competitive-intel`, `audience-research`, `lead-generation`).

Each recipe in this file is a sequence: run the steps in order, accumulate outputs, hand the consolidated result to the parent skill.

---

## Recipe 1: Pain-Point Cluster Discovery

Finds the *real* complaints the audience has today, not yesterday's keyword data. Drives `/for/` use-case page angles and `/playbooks/` opening hooks.

**Tools chained:** Exa `deep_search_exa` + Exa `web_search_advanced_exa` (recent 30-day Reddit/HN/community search) + `audience-research`

```
Step 1: Aggregate recent organic signal (last 30 days)
  Run Exa `web_search_advanced_exa` (with startPublishedDate = 30 days ago) across
  Reddit, Hacker News, YouTube, and niche forums:
    query: "<product-category> (frustrations OR problems OR struggling with OR alternative)"
  -> Returns recent community discussions and complaints
  -> Filter to threads with multiple replies or concrete user pain (skip promotional noise)

Step 2: Cluster the complaints
  For each high-signal complaint, extract the verb phrase:
    "I keep losing track of..." -> "keep losing track of <object>"
    "Why is <task> so hard?" -> "<task> being hard"
    "There has to be a better way to..." -> "better way to <task>"
  Cluster phrases by verb-object similarity. 5-10 clusters typical.

Step 3: Validate via Exa deep search
  For each cluster, run:
    mcp__exa__deep_search_exa(
      objective: "What are people saying about <cluster-phrase> in <product-category>?",
      type: "deep",
      numResults: 8
    )
  -> Confirms cluster is real (not a single noisy post)
  -> Surfaces authoritative articles already covering the pain

Step 4: Extract lived-experience quotes
  For the top 2-3 clusters, fetch 2-3 public thread URLs (via Exa content retrieval or web fetch):
  -> Pull verbatim pain language for the page's problem section
  -> Collect three-beat vignette material (scenario / surprise / lesson)

Step 5: Map to page candidates
  Each surviving cluster becomes either:
    - A /for/<audience>/<verb> use-case page (Pattern B)
    - A /playbooks/<topic> playbook opening hook (Pattern E)
  Output schema: array of { cluster, sources[], page_type, draft_h1, draft_lede }
```

**Why this beats static keyword tools:** Static question reports lag behind real product adoption. Live 30-day community discussions reflect real complaints today; for B2B SaaS and developer tools, conversation signal leads search volume by 3-6 months.

---

## Recipe 2: OSS Competitor Teardown

For competitors that are open source (most agent / dev-tool competitors are), pull a full profile in one fan-out. Replaces single-source competitor research with a multi-source mosaic.

**Tools chained:** `gh CLI` + `mcp__deepwiki__read_wiki_contents` (optional) + Exa `company_research_exa` + Exa `web_search_advanced_exa` + `competitive-intel`

```
Step 1: GitHub baseline (parallel fan-out)
  gh repo view <owner/repo> --json description,homepageUrl,stargazerCount,forkCount,createdAt,updatedAt
  gh api repos/<owner/repo>/contents/README.md --jq '.content' | base64 -d
  gh api repos/<owner/repo>/contents/skills 2>/dev/null  # skill catalog if applicable
  gh api repos/<owner/repo>/releases --jq 'length'      # release cadence
  gh api repos/<owner/repo>/contributors --jq 'length'  # contributor count

Step 2: Deep documentation read (if DeepWiki MCP is available)
  mcp__deepwiki__read_wiki_structure(repoName: "<owner/repo>")
  -> Get the wiki TOC; identify the architecture/getting-started sections
  mcp__deepwiki__read_wiki_contents(repoName: "<owner/repo>", path: "<section>")
  -> Read the most informative sections (limit to 3-5 to avoid token bloat)

Step 3: Business context (Exa company research / competitive-intel)
  mcp__exa__company_research_exa(companyName: "<competitor-brand-name>")
  -> Returns funding state, team size, positioning, customer list
  -> Note: only meaningful if the OSS project has a parent company

Step 4: Live SERP context
  mcp__exa__web_search_advanced_exa(
    query: "<competitor-brand> review",
    numResults: 10,
    enableSummary: true
  )
  -> What 3rd-party reviewers say (the "weaknesses" most users cite)

Step 5: Consolidate into competitor profile
  Output a single block per competitor:
    {
      "slug": "<canonical-slug>",
      "github": { stars, contributors, last_release, release_cadence_days },
      "positioning": "<from README intro>",
      "pricing": "<free / freemium / paid + price points>",
      "weaknesses_cited": ["<from Exa review summaries>"],
      "differentiators": ["<what they emphasize>"],
      "our_win_angles": ["<derived by comparison with our brand>"]
    }
```

**Where it lands:** the competitor profile goes into `brand/competitors.md` (via `competitive-intel` / `mktg-competitive-scanner`) AND into `.seo/keyword-research.json` per-competitor block for the alternatives pages.

---

## Recipe 3: Outreach Prospect Discovery

Turn a backlink target list into an actual person to pitch. Required for the listicle outreach phase in the seo-machine roadmap.

**Tools chained:** `off-page-seo` Recipe F output + Exa `people_search_exa` + Exa `web_search_advanced_exa` + `lead-generation`

```
Step 1: Start from .seo/backlink-targets.json
  Read the `listicles` and `guest_posts` arrays from the existing target list.
  These have { domain, dr, url, topic }.

Step 2: Find the byline author per target
  For each listicle URL:
    mcp__exa__web_search_advanced_exa(
      query: "site:<domain> author <topic>",
      numResults: 5,
      enableSummary: true,
      summaryQuery: "Who wrote this article? What's their role and contact info?"
    )
  -> Extract: { name, role, social handle, public contact page if visible }

Step 3: Enrich with Exa people search (or lead-generation)
  For each name surfaced:
    mcp__exa__people_search_exa(query: "<name> <company>")
    -> LinkedIn role, recent talks, public handles, areas of focus

Step 4: Pre-pitch context (recent public articles/posts)
  Run Exa `web_search_advanced_exa` for `"<name>" "<topic>"` (last 90 days):
  -> Reveals their current beat and recent publications for a relevant, non-spammy pitch angle

Step 5: Output enriched prospects
  Schema appended to .seo/backlink-targets.json:
  {
    ...listicle entry...,
    "prospect": {
      "name": "Jane Doe",
      "role": "Senior Editor",
      "linkedin": "...",
      "social_handle": "@janedoe",
      "recent_focus": "AI search optimization, recent article series",
      "pitch_angle": "Her recent series on AI overviews aligns with our /playbooks/ai-citation page; lead with that"
    }
  }
```

**The prospect block is consumed by:** `direct-response-copy` (`--mode cold-email`) when `/cmo` chains into outreach email writing.

---

## Recipe 4: Newcomer Surveillance (ongoing competitive radar)

Replaces ad-hoc "I saw a new tool launched on Product Hunt" lookups with continuous monitoring. Refreshes `brand/competitors.md` automatically when new entrants appear.

**Tools chained:** Exa Websets MCP + Exa `web_search_advanced_exa` + `competitive-intel` skill

```
Step 1: Create a webset for the category (one-time setup)
  mcp__exa-websets__create_webset({
    criteria: "AI marketing tools launched in the last 90 days targeting <persona>",
    enrichments: [
      { type: "company_basics" },
      { type: "founder_lookup" }
    ]
  })
  -> Returns a webset ID. Persist to .seo/config.json as `surveillance_webset_id`.

Step 2: On every seo-machine Resume invocation
  mcp__exa-websets__list_webset_items(websetId: "<id>", since: "<last-check>")
  -> Returns new entries since last check
  Persist `last_surveillance_check` to .seo/config.json.

Step 3: Validate organic signal for each new entry
  For each new tool name, run Exa `web_search_advanced_exa` (last 30 days) for `"<new-tool-name>"`:
  -> Confirms the tool has real organic signal (>=5 independent mentions in 30d)
  -> Filters out vaporware and stale listings

Step 4: Triage decision
  For each surviving entry, `/cmo` runs the standard `competitive-intel` check:
    - Is this a direct overlap with our positioning? -> propose alts page
    - Is it adjacent? -> propose comparison content
    - Is it tangential? -> log to brand/competitors.md "Watching" section, no immediate action

Step 5: Auto-refresh brand/competitors.md when triggered
  When a new direct overlap clears triage, `/cmo` spawns `mktg-competitive-scanner`
  on just that one competitor, which appends to brand/competitors.md without
  rewriting the existing entries.
```

**Cadence:** weekly via a scheduled loop (`marketing-loops`) or on every `seo-machine` Resume invocation (whichever comes first). Cheap because Exa Websets is incremental: only new items get processed.

---

## When to use which recipe

| You want... | Recipe |
|---|---|
| Real audience complaints -> use-case page hooks | 1 (Pain-Point Cluster Discovery) |
| Full competitor profile in one pass | 2 (OSS Competitor Teardown) |
| Actual humans to email for backlink outreach | 3 (Outreach Prospect Discovery) |
| Continuous radar on new entrants in the category | 4 (Newcomer Surveillance) |

For numeric volume/KD/SERP data -> use `openseo` when configured, or see `references/exa-recipes.md` (the 7 Exa-native recipes for qualitative keyword research).
For the manual fallback when no MCPs are available -> `references/manual-research.md`.

---

## Cost discipline

Each compound recipe touches 2-4 APIs. Token discipline:

| Recipe | Heavy API | Budget per run |
|---|---|---|
| 1: Pain-Point | Exa `deep_search_exa` | ~$0.05 (deep): run weekly, not per session |
| 2: OSS Teardown | DeepWiki contents | ~$0.02 per competitor: cache for 30 days |
| 3: Outreach Prospect | Exa Websets / people search | ~$0.10 per 50 prospects: run once per off-page phase |
| 4: Newcomer Surveillance | Exa Websets list | ~$0.01 per check: run weekly |

Cache to `.seo/<recipe>-cache.json` per recipe. Re-run only when:
- Recipe 1: every 7 days (audience pain cycles weekly)
- Recipe 2: every 30 days per competitor (competitive movement is slower)
- Recipe 3: per off-page phase (one-shot)
- Recipe 4: every 7 days (newcomer cadence)

Total monthly research cost stays low for a project running all four recipes on the recommended cadence while covering community and product signals that static keyword databases miss.
