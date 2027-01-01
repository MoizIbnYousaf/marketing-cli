---
name: seo-content
description: "Research keywords (brand/keyword-plan.md), plan multi-page SEO roadmaps, write/refresh SERP-gap articles, and build fair competitor/alternatives comparison pages. Answers: what to target and write next? For site faults, see seo-audit."
category: copy-content
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/keyword-plan.md
  - brand/audience.md
  - brand/positioning.md
  - brand/landscape.md
  - brand/competitors.md
  - brand/stack.md
  - brand/learnings.md
writes:
  - brand/keyword-plan.md
  - brand/assets.md
  - brand/learnings.md
  - docs/seo-machine.md
  - .seo/config.json
  - .seo/keyword-research.json
  - marketing/comparisons/
---

# SEO content

One page that answers one search better than what is there now. The sixth page that says the same as the first five does not get in, so the work starts with what they leave out, and with what the owner knows and they do not.

## On Activation

1. `mktg run seo-content --with-context --json` gives the brand files that are filled in, and `brief` when this page is a move the person said yes to: what it says, its proof, its limits and its folder. Keep to the brief. With nothing, go on in plain, direct words.
2. Pick the job:

| They want | Go to |
|---|---|
| Choose keywords, topics, or write `brand/keyword-plan.md` | [Keyword Research Mode](#keyword-research-mode) |
| A new article, guide or page | [Write One Page](#write-one-page) |
| An article that is out already, made better | [Content Refresh Mode](#content-refresh-mode) |
| A fair `us vs them`, `alternatives`, or `A vs B` comparison page | [Comparison and Alternatives Pages Mode](#comparison-and-alternatives-pages-mode) |
| A multi-week roadmap or batch of search pages (`/alternatives/`, `/compare/`, `/for/`, templates) | [Multi-Page SEO Roadmap Mode](#multi-page-seo-roadmap-mode) and [references/pseo-playbooks.md](references/pseo-playbooks.md) |
| "What should I write next?" | [Which page first](#which-page-first) |

3. You need the search: the words somebody types. Take it from the request, from `brand/keyword-plan.md`, or from an existing brief (`mktg index query "<words>" --json` finds files in `marketing/` and `brand/`). If no plan exists yet, run Keyword Research Mode first. Ask only when none of them has it.

## Which page first

People who are about to choose come before people who are only reading. So: pages against a competitor, pages for one kind of customer or use, then the big guide, then the rest of the blog. A `/for/` page needs a measured search, a customer who asked, or a buyer's question from `ai-seo`. `mktg seo fixes --json` names the searches this site almost comes first for. A better page there is often the quickest win. When `docs/seo-machine.md` exists, follow its prioritized queue in Multi-Page SEO Roadmap Mode.

## Write one page

### 1. Look at the search

- `mktg seo overview --json` says what is known about this search already. A page that `mktg seo fixes` asks for is written after the person's yes in the plan, and its move holds the number it is judged by.
- Get the results with `firecrawl_search`, in the country of the readers, and read the first five in full with `firecrawl_scrape`. No key is needed. Without Firecrawl, use the host's own web search and page reading.
- The questions people also ask and the AI answer are not in those. Get them from treg (`treg catalog search "google results with people also ask"`, and say the price before the call), from the host's browser, or from a screenshot the person sends. When you cannot see them, leave those columns out and say so.

Look at the kind of page first. When all five are shop pages, a guide will not rank for this search: say that, and name the search it could rank for.

### 2. Who covers what

Make the table in [references/serp-analysis-format.md](references/serp-analysis-format.md), which has a finished example. **Before you open our own draft or the old page**: eight to ten rows, each one thing a person who types this search needs, one column for each source, only yes or no, the same test for all.

Then choose the rows: nobody has it, then one or two have it, then everybody has it but it is out of date. Open the pages again for every "nobody" before you believe it. The first two or three rows the owner has real proof for are the reason this page exists. Write that reason down in one sentence.

When a row needs their own number or story, ask them that one question. When no row is left, say so and offer another search. Do not write it anyway.

### 3. Show the plan of the page

Title, the reason in one sentence, the headings in order, and the one question if there is one. [references/content-structures.md](references/content-structures.md) has the order for a how-to, a guide, a comparison and a list. Go on without waiting unless the question decides what the page says.

### 4. Write it

- The first two sentences answer the search.
- **Every number, test, quote and story comes from the owner, from their files, or from a page you link to with the day you looked.** What is missing stands as `[NEED: ...]`. "We tested" is written only when they did.
- Each row gets the room it needs, then stop. There is no word count to reach.
- It sounds like `voice-profile.md`. Read [references/anti-ai-detection.md](references/anti-ai-detection.md) before the second draft: what to ask the owner, and what gives a machine away.
- What `landscape.md` lists under Claims Blacklist stays out. Claims about the market that are older than 14 days are checked again.

Then the parts search engines read: title, description, address, links in and out, pictures, structured data. [references/on-page-seo.md](references/on-page-seo.md).

### 5. Check it

1. `mktg lint copy marketing/content/<slug>.md --json`. It stops at counts and results without a source on the same line and at long dashes, and names each `[NEED]` that is left. With `--strict` it stops at those too.
2. Go down the chosen rows and point at the sentence that answers each one. No sentence, no page.
3. Open every link.
4. Somebody who did not write it reads it, another agent if you can start one, with one question: what here could stand on any other site? Cut that.
5. Before it goes live, when you have the code of the site: build it here and run `mktg seo health <local address> --local --json`. After the release, open the address once.

### 6. Save and hand over

Save as `marketing/content/<slug>.md`, or in the folder of the brief, where Studio and `mktg index` find it:

```yaml
---
title: "Cold brew ratio: grams per litre for light and dark roast"
description: "80 grams for one litre, ready to drink. What to change for a light roast, and what a litre costs at home."
search: "cold brew ratio"
reason: "The only page with a ratio for each roast, from the bar of a roastery"
author: "<who stands behind it>"
date: 2026-03-04
updated: 2026-03-04
results_seen: 2026-03-02
status: draft
---
```

Add a line to `brand/assets.md`. Tell the person in a few lines what this page has that page one does not, which `[NEED]` is open, and which two pages here should link to it. **Putting it on the site is their yes**, also when the site is in this folder.

Afterwards: `social-campaign` makes posts from it, `email-sequences` can carry it in a newsletter issue, and `mktg seo places --dry-run` says what following its place would cost. When a result is known, `mktg brand append-learning --input '{...}'` keeps it.

## Content Refresh Mode

**Trigger:** "update an old article", "my old article lost traffic", "refresh this blog post", "this article is out of date"

**Is it the article?** Rewriting does not help when the page is shut to search, has moved or the whole site fell. So when nobody knows why the traffic went, `seo-audit` comes first. It is the article when only this page fell, and the pages above it are newer, answer something it does not, or are another kind of page.

1. **Keep the old one.** Save it as `marketing/content/<slug>.old.md`, from the file in the project or from the live page with `firecrawl_scrape`. The live page stays as it is until the person says yes.
2. **Make the table** as in step 2 above, and only then read the old page and give it a column of its own.
3. **Change what the table asks for**, and every fact that is no longer true. Leave the rest: the address, the part people come for, their own numbers, pictures and tables. It earned its place with those.
4. **See what got lost:**

   ```bash
   python3 scripts/what_got_lost.py marketing/content/<slug>.old.md marketing/content/<slug>.md
   ```

   The script is in the folder of this skill. It lists each link, picture, table, heading and number that is gone, and the words before and after. It does not judge: put each one back, or name it to the person with the reason in one line.
5. **Show both, side by side:** what is new and why, what is gone and why, and what you need from them. After their yes the new one goes in, with today's date as `updated`. The old file stays until the numbers are in.

Look again after four to six weeks, with `mktg seo found` or their export from Search Console. Whether AI answers name the page is a question for `ai-seo`.

## When something is missing

- **No web at all:** ask for the first five results as links or text. Without them, write from what the owner knows, and say that nobody looked at page one. Never describe results you did not see.
- **The owner has no proof for any row:** help them make some. A photo, a price list or an afternoon with two jars is enough.
- **No Python:** compare the two files yourself, by the same five things.

## Keyword Research Mode

**Trigger:** "what should we write about", "what do people search for", "which keywords", "blog topics", "build a keyword plan"

Pick 5 to 10 searches in priority order where all three hold: (1) brings real buyers, (2) winnable on page one given who ranks today, (3) we have unique experience, numbers, photos, or an answer competitors lack (2 of 3 goes to later).

1. **Check state and free numbers first:** Read `brand/positioning.md`, `brand/audience.md`, `brand/competitors.md`, and `brand/learnings.md`. Check `mktg brand freshness --json` (a template `brand/keyword-plan.md` counts as blank; when populated, preserve existing work and leave any `OpenSEO Sync` section untouched). Pull `mktg seo overview --json`, ask for a free Search Console ZIP (`mktg seo found --file <zip> --json`), preview paid lookups with `mktg seo ideas "<seed>" --dry-run --json` before spending, or import Ahrefs/Semrush/OpenSEO via `mktg seo save ideas`. Without metrics, inspect live SERPs and write `unknown` (never invent or `~`-estimate volume/difficulty).
2. **Seed and expand (6 Circles):** Start with 10 to 20 customer-language seeds (inbox, calls, reviews; company jargon last) and expand across: **what you sell**, **the problem**, **the result**, **what makes you different**, **adjacent topics**, and **known rival names** (`alternative`, `vs`, `for <segment>`, `without`, pricing). For local storefronts, Google Business Profile comes before articles for `near me` queries.
3. **Inspect live SERPs (never skip):** Open top results for the 20 best candidates. Forums, outdated answers, or small sites = green light; big brands only or zero-click Google answers = narrow or skip. Match the page format Google already ranks (product page vs guide vs comparison).
4. **Cluster and check cannibalization:** Merge two queries onto one page when their SERPs mostly overlap; run `site:<domain> <query>` or check the sitemap so you improve an existing page instead of creating a duplicate.
5. **Prioritize with DR reality check:** (1) Striking distance (`near`, ranks 4 to 20), (2) high-intent winnable buyer queries, (3) unique-proof pre-purchase questions, (4) everything else later. Check [references/dr-cap-and-confidence.md](references/dr-cap-and-confidence.md) before putting any query in the top 10. Never promise rankings (typical new page: 2 to 6 months).
6. **Write & hand off:** Update `brand/keyword-plan.md` (`Primary` 5 to 10 rows with Keyword, Intent, Volume, Difficulty, Priority, Confidence, Page, Why we can win it; plus `Secondary`, `Long-tail`, and `Left out`) and draft briefs for the top 1 to 3 pages in `marketing/content-plan/<slug>.md`. After owner approval, run `mktg seo set --follow "<queries>" --json` and `mktg seo fixes --json`.

## Comparison and Alternatives Pages Mode

**Trigger:** "write a comparison page", "us vs them", "alternatives page", "win customers leaving X"

Buyers searching `X vs Y` or `X alternative` expect bias and hunt for where you cheat. One fair, verified page beats ten rigged checkmark tables.

1. **Choose the page:** `rival vs us` (buyers already compare us), `rival alternative` (best first page when rival is larger), or `rival A vs rival B` (we appear transparently as option 3). Check `mktg brand claims --json`; if `brand/landscape.md` is missing or older than 14 days, forbid superlatives like "the only one".
2. **Verify facts today:** Open the rival's homepage, pricing, terms, and help docs live (note exact URL and date) and do the same for us. Compare 5 to 8 real buying criteria, including one worked pricing example for both (e.g., exact monthly total for a concrete team/usage case). Write `not stated on their site (YYYY-MM-DD)` rather than `no`. Use only sourced public review themes (no private names, no unsourced quotes, no memory-recalled prices).
3. **Write where the rival wins FIRST:** List 1 to 3 genuine strengths or buyer types better served by the rival. Fake weaknesses ("we care too much") destroy trust.
4. **Draft and format:** Open with a candid short answer, disclose who wrote it and the checked date, use factual numbers in tables (no self-awarded checkmarks or stars), include where they win, where we win with proof, migration steps, and one next step. See [references/comparison-templates.md](references/comparison-templates.md) for alternatives, `A vs B`, and migration blocks. Use consistent slugs (`/compare/<rival>-vs-<us>` or `/alternatives/<rival>`).
5. **Aligned markup:** Follow [references/on-page-seo.md](references/on-page-seo.md) (`Article` with published/modified dates, `ItemList` on listicles; include `FAQPage` only if Q&As already sit on the page and never add Q&As just for schema since Google dropped FAQ rich results in May 2026; never copy or invent star ratings).
6. **Save, lint, and approve:** Save under `marketing/comparisons/vs/<rival>-vs-<us>.md` or `marketing/comparisons/alternatives/<rival>-alternatives.md`, name 2 internal linking pages (pricing + use-case page), run `mktg lint copy`, verify no rival logos/screenshots are reused, and apply the rival-employee fairness test. Because it names another company, require explicit owner review before publishing, then track with `mktg seo set --follow` and `mktg compete watch <url>` (and recheck pricing quarterly).

## Multi-Page SEO Roadmap Mode

**Trigger:** "seo roadmap", "seo machine", "batch of alternatives pages", "programmatic SEO", "plan many pages", "/for/ pages"

Build buyer-intent search pages in small, measured batches tracked in one persistent file (`docs/seo-machine.md`) so any session can resume cleanly.

**Scaled-content guardrail:** Every page must carry unique proof, pricing math, photos, tests, or buyer specifics. Remove the brand and keyword: if the page could sit on a rival's site or next to your own sibling page, do not build it. Ten genuinely distinct pages beat 100 templated pages (which risk Google's scaled content abuse policy).

- **Start (no `docs/seo-machine.md` yet):**
  1. Check technical crawlability first (`mktg seo health <site> --json`; fix blockers via `seo-audit` before building pages) and check `mktg seo found` for striking-distance wins.
  2. Gather queries via `mktg seo ideas` / `mktg seo others` (preview paid spend first) or free methods in [references/web-research-recipes.md](references/web-research-recipes.md) and [references/api-stack-recipes.md](references/api-stack-recipes.md); store raw outputs in `.seo/keyword-research.json`.
  3. Inspect live SERPs, record what unique proof we own for each candidate (no proof = no page), and rank by buyer proximity (`alternatives` -> `compare` -> `use-case /for/` -> guides).
  4. Initialize `docs/seo-machine.md` from [assets/roadmap-template.md](assets/roadmap-template.md) with a first batch of 3 to 5 pages and `.seo/config.json` (stack, folders, `research_backend`, `domain_rating_estimate`). Stop for owner approval on named competitors and order, and log the batch with `mktg grow propose --input`.
- **Next batch (tracker exists):**
  1. Review the prior batch via `mktg seo found` before starting a new one (unindexed after a month -> fix internal links/value first; impressions with no clicks -> fix title/opening; converting -> expand that pattern).
  2. For each approved page, follow [references/page-types.md](references/page-types.md) and [references/stacks.md](references/stacks.md), re-verify competitor prices live with URL + date, and link from 2 existing pages.
  3. **Batch gate:** site builds cleanly, `mktg seo health localhost:<port> --local --json` passes (no empty JS pages, duplicate titles, dead links, or orphans), two sibling pages differ by >50%, every rival price/claim is dated with URL, `mktg lint copy` passes, and pages are checked at 390px width. Mark `built` in the same commit; owner publishes; mark `live` with a 4 to 6 week review date.

## Anti-Patterns

- **Reading our own page first.** Then the table proves that we cover everything.
- **Proof that nobody has.** An invented test or customer is the one sentence people quote, and it costs the owner their name.
- **Everything the others have, plus more.** Longer is not a reason to read it. The two rows nobody has are.
- **A new version that dropped the good parts.** The page falls for what it used to rank for, and nobody knows why.
- **A new date on an old text.** Readers notice, and `updated` stops meaning anything.
- **The search in every heading.** It reads like a machine and has not helped for years.
- **Doorway swaps, rigged comparisons, or unmeasured batches.** Never churn city/rival find-and-replace pages, win every comparison row, invent search volumes, or ship batch 2 before checking batch 1.
