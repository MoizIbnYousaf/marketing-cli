---
name: openseo
description: "Find out where you stand on Google: what people find you for, how many search for a word, your place in the results and on the map, who links to you, and how fast your website loads. Free checks of your own site come first, and hosted OpenSEO only when asked. Answers: where do we rank, and why is my site slow? For a site that Google does not show, see seo-audit. For keywords/content, see seo-content."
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
  - MOZ_API_TOKEN
allowed-tools:
  - Bash(mktg catalog *)
  - Bash(mktg doctor *)
  - Bash(mktg seo *)
  - Bash(mktg browser *)
  - Bash(mktg run *)
---

# OpenSEO

`mktg seo` now ships native compiled Blood engines for technical crawls, headless Chromium CWV rendering (`--render`), batch keyword metrics, organic competitor discovery (`others --find`), native IndexNow (`setup`, `check`, `submit`), cross-source Opportunity Scoring (GSC + GA4/Plausible/PostHog/Umami), keyword cannibalization detection, 2-day hysteresis search alerts, spherical Local SEO geo-grids, self-contained editorial HTML reports, a 90-day SQLite research log, and optional Moz Data API v3 authority/backlinks (`MOZ_API_TOKEN`).

Use an external OpenSEO account only when the person already keeps scheduled trackers, hosted OAuth integrations, or shared dashboards in OpenSEO.

## On Activation

1. Run `mktg seo overview --json` and `mktg seo research-log --json`. Check what is fresh before buying anything twice.
2. When native `mktg seo` covers the question, run it directly and stop here.
3. Only when an external OpenSEO account is needed, run `mktg seo status --json --fields readiness,project,bindingCorrupt`. `readiness` is one of:
   - `hosted_oauth_ready`: the person signed in through this agent app.
   - `hosted_api_key_ready`: `OPENSEO_API_KEY` is set.
   - `selfhost_ready`: they run OpenSEO themselves.
   - `not_configured`: continue with native `mktg seo`. A number nobody measured is `unknown`, never 0 and never a guess.
4. For external OpenSEO calls, call `get_project_context` and pick tools from the [tool list](references/tools.md) (checked against OpenSEO v0.1.37).

## Native `mktg seo` vs External OpenSEO

| Question | Native `mktg seo` | External OpenSEO |
|---|---|---|
| Technical site audit + CWV + regressions | `mktg seo health --strict --render`, free (`mktg browser install` optional) | `run_site_audit` for hosted Lighthouse |
| Search Console clicks & queries | `mktg seo found --file <zip>` (free) or native GSC credentials | `get_search_console_performance` via OpenSEO OAuth |
| Keyword ideas & batch metrics | `mktg seo ideas "<words>"`, `mktg seo metrics "<w1,w2>"` | `research_keywords` |
| Striking-distance opportunities | `mktg seo opportunities` (joins GSC + GA4/Plausible/PostHog/Umami) | `get_search_opportunities` |
| Keyword cannibalization & search alerts | `mktg seo cannibal`, `mktg seo alerts` (2-day hysteresis) | OpenSEO notifications |
| Rank tracking over time | `mktg seo places`, also whether Google's AI Overview cites you and what people also ask | `create_rank_tracker` for cloud schedules |
| Backlinks & authority | `mktg seo links` (treg/DataForSEO) + optional Moz v3 (`MOZ_API_TOKEN`) | `get_backlinks_profile` |
| Competitor discovery & comparison | `mktg seo others --find --seeds "..."`, `mktg seo others` | `find_serp_competitors` |
| Local Maps geo-grid & SoLV | `mktg seo local status\|grid\|save\|run` | OpenSEO local tools |
| Notify Bing, Yandex, Yep of updates | `mktg seo indexnow setup\|check\|submit`, free. submit asks for a yes | `submit_indexnow_urls` |
| Editorial HTML report & research log | `mktg seo report` (writes to `made/`), `mktg seo research-log` | OpenSEO shared reports |

What the numbers mean for the work belongs to another skill: `seo-content` picks searches and builds pages, `seo-audit` handles faults, `off-page-seo` handles links, `competitive-intel` handles competitors, `ai-seo` handles AI answers.

## Save external OpenSEO numbers

### Show the checked setup on Results

After reading a linked external OpenSEO project, use `mktg seo save setup --source openseo --input - --dry-run --json` with a JSON object on standard input. For a valid observation, repeat without `--dry-run`. Supply `projectId`, the exact `site` and `country` from `mktg seo overview`, and the UTC `observedAt` timestamp.

- `tracker` describes the rank tracker (`device`, `language`, `depth`, `interval`, `keywords`, optional `savedKeywords`).
- `console` uses `from` and `through` in YYYY-MM-DD Pacific dates, with `hasRows` from an unfiltered Search Console web performance response by date.

Keep credentials and raw provider responses out of the snapshot. Verify the saved setup under `dashboard.discovery` in `mktg studio read results --json`.

Hand in external numbers so they show up in Studio Search and `mktg seo overview`:

```bash
mktg seo save places --source openseo --input '{"rows":[{"words":"coffee beans","place":7,"page":"https://example.com/beans"}]}' --json
```

| What | Each row | Beside `rows` |
|---|---|---|
| `found` | `words`, `place`, and when known `page`, `volume`, `difficulty` | `total` |
| `ideas` | `words`, and when known `volume`, `difficulty`, `intent`, `cpc` | |
| `places` | `words`, and when known `place`, `page`, `sites` (best first) | |
| `links` | `from`, `to`, and when known `words`, `follow`, `since` | `links`, `sites`, optional `broken` |

At most 200 rows. Leave out what is not known. Searches saved in OpenSEO merge into `brand/keyword-plan.md` via `.seo/keywords-sync.json` and `mktg seo sync-keywords --confirm`.

## Money and changes

- Before any paid call or IndexNow submit, preview with `--dry-run` first and get the person's explicit yes.
- External OpenSEO spends from its own balance; Studio monthly limits do not cap external MCP calls.
- `set_report_sharing` makes a page public; only the person decides that.

## Connect external OpenSEO (optional)

- Hosted OAuth in an agent app: sign in to `https://app.openseo.so/mcp` when prompted.
- Headless API key: set `OPENSEO_API_KEY` in the environment, never in the repository.
- Self-hosted server: set `OPENSEO_MCP_URL` in the shell. An address in the project's `.env.local` does not count.
- Bind once: `mktg seo link-project --input '{"projectId":"...","domain":"example.com"}' --confirm --json`.

## Anti-Patterns

- **Buying what is already fresh.** Check `mktg seo overview --json` and `mktg seo research-log --json` first.
- **Reading an error as zero.** Say that it failed, and keep the last number with its day.
- **Mixing two sources in one trend line.** Keep each source and date distinct.

After finishing, log it: `mktg run openseo --complete --writes <paths> --result success --json`.

---

OpenSEO is [every-app/open-seo](https://github.com/every-app/open-seo), MIT.
