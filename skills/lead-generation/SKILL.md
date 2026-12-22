---
name: lead-generation
description: "Build scored ICP prospect lists and CSVs for outbound: enriched at scale via Exa Agent, or a short hand-checked list from public pages and your own contacts without it. Answers: which companies match our ICP and who should outbound prioritize? Distinct from lead-magnet (gated content that captures inbound emails) and audience-research (persona docs)."
allowed-tools:
  - Bash
  - Read
  - Write
  - Skill
  - WebFetch
  - WebSearch
license: MIT
metadata:
  version: "0.1.0"
  author: "Exa Labs (ported by mktg)"
  user-invocable: true
  openclaw:
    emoji: 🎯
---

## On Activation

1. Read `brand/audience.md`, `brand/positioning.md`, and `brand/competitors.md` if present to seed ICP + exclusions. All optional.
2. Confirm Exa MCP with Agent tools (`agent_tools` / `agent_run`) or `EXA_API_KEY`. Without Agent access, say so, show the MCP config from this skill, and offer the [manual list](#manual-list-without-exa-agent) below. Do not stop there.
3. Confirm ICP with the user before large runs (default 200 leads is expensive).
4. Write CSV under the project (e.g. `marketing/leads/` or cwd). Never write credentials into brand/.

# Lead Generation with Exa Agent


## mktg runtime note

Prefer **Exa MCP** when available (tools: `web_search_exa`, `web_search_advanced_exa`, `web_fetch_exa`, `agent_run`).
If MCP Agent tools use the older create/wait/get names (`agent_create_run`, `agent_wait_for_run`, `agent_get_run_output`), use those equivalently.
Without MCP, call the HTTP API with `x-api-key: $EXA_API_KEY` (`POST https://api.exa.ai/search`, `/contents`, `/agent`).
Firecrawl remains the path for deep scrape of a **known URL** after Exa discovery.


Generate enriched lead lists using the Exa Agent API. An Agent run is an asynchronous, multi-step web research task: you describe the list you want plus an output schema, and Exa handles query decomposition, searching, verification, enrichment, and structured output internally. You do NOT need to orchestrate parallel searches, subagents, or manual deduplication.

For very large or continuously maintained lead lists with per-item verification, consider Exa Websets instead: https://docs.exa.ai/websets/api/overview

## Prerequisites

Steps 1 to 5 need the Exa MCP server with the Agent tools enabled (`agent_tools`): `agent_create_run`, `agent_wait_for_run`, `agent_get_run_output`, `agent_cancel_run`.

If the Agent tools are not available, tell the user:

> A large enriched list needs the Exa MCP server with the Agent tools and your API key.
> Instructions: https://docs.exa.ai/reference/exa-mcp
> Without it I can make a short list by hand, 10 to 25 companies, each with the page I read.

If they want the short list, follow the next section instead of steps 1 to 5.

## Manual list without Exa Agent

A short list you checked beats a long one you guessed. Every row comes from a page you opened or a person the owner knows.

1. **Agree who to look for.** Write the ideal customer in one sentence (what they are, where, how big, what makes them need this now) and confirm it with the owner.
2. **Ask for the owner's own contacts first.** Past customers, people who asked about it, suppliers, former colleagues. Someone who knows the owner is likelier to answer than a stranger.
3. **Then open public pages that already list such companies:** a trade association's member page, an event's exhibitor list, a local business directory, a marketplace category, a competitor's published customer page. Web search is fine for finding these pages. A search result is not a source: open the page.
4. **Open each company's own site** and confirm that it exists, still trades, and fits the sentence from step 1. Drop it when you cannot confirm.
5. **Write 10 to 25 rows** to `{target_company}_leads_{YYYY-MM-DD}.csv` with these columns:

| Column | What goes in it |
|---|---|
| `company_name`, `website` | As written on their own site |
| `why_fit` | One line quoting or naming what you saw on the page |
| `icp_fit_score` | 1 to 10, from what you saw, not from reputation |
| `contact` | A public business email, phone or contact form shown on the page. Blank when there is none |
| `source_url` | The exact page this row came from. For an owner's contact, the company's own page |
| `how_known` | `public page`, or how the owner knows them ("bought in March") |
| `checked_on` | The date you opened the page |

**Never guess an email.** No `first.last@company.com` patterns, no address you did not read on a page or get from the owner. A wrong guess bounces, hurts the sending domain, and may reach the wrong person. Leave `contact` blank and link the contact form.

Open only pages anyone can read. Do not sign in to scrape a list, and do not collect personal details beyond a business contact.

Then tell the owner what this is: "{count} companies, checked by hand on {date}. Not enriched, not complete. {blank} have no public contact." If you could open no pages at all, hand over the empty table with the kinds of page to look at; do not fill it from memory.

## Tool Restriction

This applies to the Exa path, steps 1 to 5. Use the Exa Agent tools (`agent_create_run`, `agent_wait_for_run`, `agent_get_run_output`, `agent_cancel_run`), plus Write and Bash (for CSV output). Do NOT mix in results from generic web search: they carry no grounding. The manual list above has its own rules.

## Workflow

```
1. Confirm the ICP with the user (one small Agent run if research is needed)
2. Create the lead-gen Agent run(s) with an outputSchema
3. Wait for completion (agent_wait_for_run)
4. Read output.structured (agent_get_run_output)
5. Write the CSV
6. Optional: expand with follow-up runs (previousRunId + input.exclusion)
```

## Step 1: Understand the ICP

When the user says something like "Make a list of 200 leads for [company]", first establish the Ideal Customer Profile. If the user already described the ICP, confirm it. If not, run one small Agent run to research it:

```
agent_create_run {
  "query": "Research {company_name}: what they sell, who their existing customers are, and what their ideal customer profile is.",
  "effort": "low",
  "outputSchema": {
    "type": "object",
    "properties": {
      "company_description": { "type": "string", "description": "What the company does in 2 sentences or less" },
      "icp_description": { "type": "string", "description": "Concise ICP description that clearly defines target companies" },
      "sub_verticals": { "type": "array", "maxItems": 10, "items": { "type": "string" }, "description": "Sub-verticals breaking down the ICP" },
      "useful_enrichments": { "type": "array", "maxItems": 8, "items": { "type": "string" }, "description": "Enrichment columns useful for filtering high-signal companies" }
    },
    "required": ["company_description", "icp_description", "sub_verticals", "useful_enrichments"]
  }
}
```

Present the ICP to the user and confirm:

- Is the ICP description accurate?
- Any companies to exclude (competitors, existing customers)?
- How many leads do they want? (default 200)
- Any specific enrichment columns they care about?

## Step 2: Create the Lead-Gen Run

Design an `outputSchema` with a bounded `companies` array. Keep schemas small, flat, and explicit; always bound arrays with `maxItems`.

**Core fields to always include:**

- `company_name` (string)
- `website` (string)
- `product_description` (string, "in 12 words or less")
- `icp_fit_score` (integer, 1-10)
- `icp_fit_reasoning` (string, "compelling one-liner in 20 words or less")

Add enrichment fields tailored to the campaign (funding stage, headcount range, headquarters, hiring signals, etc.). Give string fields a length hint in their description to keep CSV output clean.

Use the run inputs for the pieces the old manual pipeline handled by hand:

- `query` - describe the list: the ICP, geography, stage, and how many companies you want
- `outputSchema` - the exact structure back, with `maxItems` bounding the companies array
- `systemPrompt` - scoring rules, source preferences, dedup/exclusion emphasis
- `input.exclusion` - companies to avoid (competitors, existing customers, results from earlier runs)
- `effort` - `"auto"` by default; `"high"` or `"xhigh"` for large or hard lists

Example:

```
agent_create_run {
  "query": "Find 100 companies matching this ICP: {icp_description}. Prioritize {sub_verticals}. For each company, score ICP fit 1-10 for {user_company}.",
  "effort": "auto",
  "systemPrompt": "Prefer official company sites and recent funding announcements. Do not include duplicates or subsidiaries of the same parent company.",
  "input": {
    "exclusion": ["{competitor_1}", "{existing_customer_1}"]
  },
  "outputSchema": {
    "type": "object",
    "properties": {
      "companies": {
        "type": "array",
        "maxItems": 100,
        "items": {
          "type": "object",
          "properties": {
            "company_name": { "type": "string" },
            "website": { "type": "string", "format": "uri" },
            "product_description": { "type": "string", "description": "in 12 words or less" },
            "icp_fit_score": { "type": "integer", "description": "1-10" },
            "icp_fit_reasoning": { "type": "string", "description": "one-liner in 20 words or less" }
          },
          "required": ["company_name", "website", "product_description", "icp_fit_score", "icp_fit_reasoning"]
        }
      }
    },
    "required": ["companies"]
  }
}
```

`agent_create_run` returns an `agent_run_...` ID immediately. Save it.

## Step 3: Wait and Read Output

1. Call `agent_wait_for_run` with the run ID. It polls until the run reaches a terminal status (`completed`, `failed`, or `cancelled`) or times out - call it again if the run is still going.
2. When `completed`, call `agent_get_run_output`. Read the companies from `output.structured`, citations from `output.grounding`, and the run cost from `costDollars`.

Do not paste the full raw output into the conversation - go straight to CSV.

## Step 4: Write the CSV

Write `output.structured.companies` to `{target_company}_leads_{YYYY-MM-DD}.csv`, sorted by `icp_fit_score` descending. Join any array fields with " | ". Use Python's `csv.writer` (handles quoting/escaping) via Bash, or Write directly for small lists.

Print a summary:

```
## Lead Generation Complete

- Total leads: {count}
- ICP score distribution: 8-10: {N} | 5-7: {N} | 1-4: {N}
- Run ID: {agent_run_id}
- Cost: ${costDollars}
- Output: {filename}
```

## Step 5: Expanding the List

If the user wants more leads than one run returned:

- Create a follow-up run with `previousRunId` set to the completed run's ID, asking for additional companies
- Put the company names already collected into `input.exclusion` so the new run avoids them
- Append the new results to the CSV and re-deduplicate by normalized company name (strip "Inc"/"Ltd"/etc., case-insensitive)

For lists in the many hundreds, run a few runs sequentially this way rather than one giant run, and confirm scope with the user first: "This will require ~{N} Agent runs. Proceed?"

## Handling Failures

- If a run ends `failed`, read the error from `agent_get_run_output`, adjust the query or schema, and retry once with different wording
- Use `agent_cancel_run` if a run is clearly researching the wrong thing
- If results are consistently below the requested count, narrow the ICP into 2-3 sub-vertical runs instead of one broad run

## MCP Configuration

Requires an Exa API key. Get yours at https://dashboard.exa.ai/api-keys

```json
{
  "servers": {
    "exa": {
      "type": "http",
      "url": "https://mcp.exa.ai/mcp?tools=agent_tools",
      "headers": {
        "x-api-key": "YOUR_EXA_API_KEY"
      }
    }
  }
}
```

## References

- Exa Agent guide: https://docs.exa.ai/reference/agent-api-guide
- Exa MCP setup: https://docs.exa.ai/reference/exa-mcp
- Websets (verified list-building at scale): https://docs.exa.ai/websets/api/overview
- Full docs for LLMs: https://docs.exa.ai/llms.txt

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| Using Claude native WebSearch when Exa is configured | Misses niche companies and cited sources Exa ranks highly. | Use the Exa path when it is available; use the manual list when it is not. |
| Guessing an email from a name and a domain | It bounces, hurts the sending domain, or reaches the wrong person. | Copy only an address shown on a page, with its link; otherwise leave it blank. |
| Filling rows from memory when no page can be opened | The companies may be closed, renamed or invented, and the owner cannot tell which. | Say that nothing could be opened and hand over the empty table. |
| Calling Exa without `EXA_API_KEY` / MCP auth | Requests 401 and the agent invents results. | Set `EXA_API_KEY` (dashboard.exa.ai) or configure `.mcp.json`; surface the fix via `mktg doctor`. |
| Dumping raw result JSON into the user chat | Burns context and hides the answer. | Synthesize; cite URLs from grounding / result lists. |

## Attribution

Ported from [exa-labs/agent-skills](https://github.com/exa-labs/agent-skills) - adapted for mktg's drop-in contract on 2026-07-18.

Upstream commit: 390ffee2d7e1d0dce2ed8efe4994c2b3c1c0173b

Drift detection: if the upstream skill changes, re-run `mktg-steal https://github.com/exa-labs/agent-skills` to evaluate the diff.
