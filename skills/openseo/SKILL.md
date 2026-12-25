---
name: openseo
description: "Use the person's own OpenSEO account for what `mktg seo` does not measure: rank checks on a schedule, Search Console and Analytics without an export, local search, Lighthouse, IndexNow. Its numbers are then saved so they show up in Search. Without an account, use `mktg seo`. For which searches deserve a page, see keyword-research. For faults on the site, see seo-audit."
category: seo
tier: nice-to-have
layer: strategy
reads:
  - brand/keyword-plan.md
writes:
  - brand/keyword-plan.md
  - brand/learnings.md
env_vars:
  - OPENSEO_API_KEY
  - OPENSEO_MCP_URL
allowed-tools:
  - Bash(mktg catalog *)
  - Bash(mktg doctor *)
  - Bash(mktg seo *)
  - Bash(mktg run *)
---

# OpenSEO

`mktg seo` measures search by itself: faults on the site, what it is found for, ideas, places, links, and the others side by side. OpenSEO is a service with its own account and its own tools. Use it when the person has that account, or for what only it has.

## On Activation

1. Run `mktg seo overview --json`. It says what is measured, from which source, on what day, and in `prices` what can be asked now and what it costs. Do not buy again what is fresh.
2. When `prices` can answer the question, use `mktg seo` and stop here.
3. Run `mktg seo status --json --fields readiness,project,bindingCorrupt`. `readiness` is one of:
   - `hosted_oauth_ready`: the person signed in through this agent app.
   - `hosted_api_key_ready`: `OPENSEO_API_KEY` is set.
   - `selfhost_ready`: they run OpenSEO themselves.
   - `not_configured`: go on without it. A number nobody measured is `unknown`, never 0 and never a guess.
4. Call `get_project_context`. Its research log says what was bought before.
5. Pick tools from the [tool list](references/tools.md), which was checked against OpenSEO v0.1.37.

## Which one

| Question | `mktg seo` | OpenSEO |
|---|---|---|
| What is wrong with the site | `health`, free | `run_site_audit` for Lighthouse scores |
| What people find it for | `found --file` with an export, free | `get_search_console_performance`, when Google is connected there |
| Searches worth going after | `ideas "<words>"` | `research_keywords`, `get_search_opportunities` |
| Place in Google over time | `places` | `create_rank_tracker` for checks on a schedule |
| Who links here | `links` | `get_backlinks_profile` for the long list |
| Up to 5 others beside the site | `others` | `find_serp_competitors` to find out who they are |
| Maps and local results, reviews | not measured | the local tools |
| Visitors and sales from search | not measured | the Analytics tools |
| Tell Bing and others about a new page | not possible | `submit_indexnow_urls` |

What the numbers mean for the work belongs to another skill: `keyword-research` picks searches, `seo-audit` handles faults, `off-page-seo` handles links, `competitive-intel` handles the others, `ai-seo` handles answers of AI apps.

## Save the numbers

### Show the checked setup on Results

After reading the linked project, use `mktg seo save setup --source openseo --input - --dry-run --json` with a JSON object on standard input. For a valid observation, repeat without `--dry-run`. Supply the binding's `projectId`, the exact `site` and `country` from `mktg seo overview`, and the UTC `observedAt` timestamp. Include the sections you verified in the same observation.

- `tracker` describes the rank tracker for the same domain and market. Include `device`, `language`, `depth`, `interval` and the actual tracker keyword count in `keywords`. If checked, `savedKeywords` is the separate count on the project's saved list.
- `console` uses `from` and `through` in YYYY-MM-DD Pacific dates, with `hasRows` from an unfiltered Search Console web performance response by date. An empty response leaves clicks unknown.

Keep credentials and raw provider responses out of the snapshot. It replaces the prior observation only when newer, and never starts a check. Use the measured-results commands below for actual numbers. Verify the saved setup under `dashboard.discovery` in `mktg studio read results --json`.

What stays in a conversation is lost. Hand it in, and it shows up in Search in Studio and in `mktg seo overview`:

```bash
mktg seo save places --source openseo --input '{"rows":[{"words":"coffee beans","place":7,"page":"https://example.com/beans"}]}' --json
```

| What | Each row | Beside `rows` |
|---|---|---|
| `found` | `words`, `place`, and when known `page`, `volume`, `difficulty` | `total` |
| `ideas` | `words`, and when known `volume`, `difficulty`, `intent` | |
| `places` | `words`, and when known `place`, `page`, `sites` (the first ones, best first) | |
| `links` | `from`, `to`, and when known `words`, `follow`, `since` | `links` and `sites`, the totals. `broken` when known |

At most 200 rows. Leave out what is not known. A null place from OpenSEO means it was not among the results it read, so leave out `place`.

Searches saved in OpenSEO go into the plan with `.seo/keywords-sync.json` and `mktg seo sync-keywords --confirm`.

## Money and changes

- Before a call that uses credits, say which tool, how many rows and about how many credits, and wait for a yes. OpenSEO spends from its own balance, so the monthly limits in Studio do not stop it.
- A tracker with a schedule spends again each time. Call `estimate_rank_tracker_cost`, get a yes to the amount per month, and pass that amount on.
- Saving, archiving, deleting and sharing change what others in that account see. Ask first.
- `set_report_sharing` makes a page public. Only the person decides that.

## Connect

- In an agent app: the person signs in to `https://app.openseo.so/mcp` when the app asks. The project's `.mcp.json` has the address and no key.
- Without a window to sign in: `OPENSEO_API_KEY` in the environment, never in the repository.
- Their own server: `OPENSEO_MCP_URL`.
- Bind this project once: `mktg seo link-project --input '{"projectId":"...","domain":"example.com"}' --confirm --json`.

The person makes the account and accepts its terms. An agent does neither.

## Anti-Patterns

- **Buying what is known.** The overview, the research log and the saved searches come first. The same question twice costs twice.
- **Reading an error as zero.** Say that it failed, and keep the last number with its day.
- **Mixing two sources in one line.** Each measures its own way, so a change between them is not a change on the site. Every number keeps its source and day.
- **Opening the browser instead of asking.** Use the tools when they answer. `mktg seo open` is for the person who wants to look.

## Without OpenSEO

`mktg seo` needs none of this. Site health and the Search Console export are free. For volumes, places and links the person connects treg, or their own DataForSEO key, in Studio on the page Sources.

After saving, log it: `mktg run openseo --complete --writes <paths> --result success --json`.

---

OpenSEO is [every-app/open-seo](https://github.com/every-app/open-seo), MIT.
