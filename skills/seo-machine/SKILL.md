---
name: seo-machine
description: "Plan and build many search pages over weeks, with a roadmap that survives between sessions: a programmatic SEO tracker, batches of alternatives pages, comparisons, use-case and /for/ pages, town or category pages, long guides. Answers: which pages are worth building, in what order, and is the last batch being found? For one article, see seo-content. For one comparison page, see competitor-alternatives. For faults on the site, see seo-audit."
category: seo
tier: nice-to-have
reads:
  - brand/keyword-plan.md
  - brand/positioning.md
  - brand/competitors.md
  - brand/audience.md
  - brand/stack.md
writes:
  - docs/seo-machine.md
  - .seo/config.json
  - .seo/keyword-research.json
---

# SEO Machine

Build the pages buyers search for and this site does not have, a few at a time, and let the results of one batch decide the next. `docs/seo-machine.md` is the memory: which pages, why, where each stands. Anybody can pick it up there in a new session.

**The one rule that decides everything: every page needs something of its own.** Facts, prices, photos, tests, customers or an opinion that the other results do not have. Take the brand and the search words out of the draft. Could the rest stand on a competitor's site, or on your own page beside it? Then do not build it. Google calls many pages made mainly to rank [scaled content abuse](https://developers.google.com/search/docs/essentials/spam-policies), however they were written, and it can cost the whole site its place, the good pages too.

So ten pages that each help somebody beat a hundred from a template. Say so when the owner asks for a hundred.

## On Activation

1. Read `docs/seo-machine.md` (or the `roadmap_path` in `.seo/config.json`). It is there: go to **Next batch**. It is not: **Start**. An older tracker with other headings is fine. Go on in it, and leave out its word counts and link counts.
2. Read what exists of `brand/keyword-plan.md`, `positioning.md`, `competitors.md`, `audience.md` and `stack.md`. Without them, take the product, the buyer and the competitors from the site and the repository, and ask at most three things you could not find.
3. `mktg seo overview --json` says where the site stands, what was measured, and what asking for more costs. Say the price (`--dry-run`) and wait for a yes before anything paid.

## Start

1. **Is the site readable?** `mktg seo health <site> --json` (free). What stops or hurts goes first: new pages on a site search engines cannot read are lost work. **seo-audit** repairs it.
2. **Is there a quicker win?** `mktg seo found --file <Search Console export>` lists `near`: searches where a page already comes close. Making that page better comes before a new one.
3. **Collect searches.** `mktg seo ideas "<words>"` and `mktg seo others` when a source can be asked, otherwise [web-research-recipes.md](references/web-research-recipes.md), free. For what people complain about, and for new or open source competitors: [api-stack-recipes.md](references/api-stack-recipes.md). Volume or difficulty nobody measured is `unknown`. Keep the raw results in `.seo/keyword-research.json`.
4. **Look at the results page** of each candidate. What kind of page answers it? Is there a weak or old answer among the first ten? Only big names, or an answer Google gives itself: leave it.
5. **Write down what is ours** for each candidate: the fact, test, price, photo or story. No answer, no page.
6. **Put them in order.** Nearest to buying first: alternatives, comparisons, use cases, then guides. The owner's own numbers and what customers ask go before this order. Within a type: the one with the most of its own first.
7. **Write the tracker** from [roadmap-template.md](assets/roadmap-template.md), with the first batch of three to five pages and the rest as candidates. Save stack and folders in `.seo/config.json`.
8. **Show it and stop.** Which competitors to name in public, and in what order, is the owner's choice. The batch is a move in the plan: `mktg grow propose --input`, source `seo`, stage `reach`.

## Next batch

1. **How did the last one do?** A page needs weeks. Look at `mktg seo found` with a new export: found at all, for which words, any visits? Write it in the tracker.
   - Not in Google after a month (Search Console, Pages): more pages will not help. Look at the links to it, and at what it adds.
   - Shown and not clicked: the title and first lines. Near the first page: make it better.
   - Bringing people: more of that kind.
2. **Say what comes next** in one line, and start on a yes. A yes covers this batch.
3. **For each page:**
   1. Read its part of [page-types.md](references/page-types.md).
   2. Look up prices and features of others today, on their own pages. Note the link and the date.
   3. Write it in the project's own way: [stacks.md](references/stacks.md). Copy how existing pages are made.
   4. Link to it from two pages where a reader would want it, and from it to the next step.
4. **Check** (below), then set the row to `built` in the same change, with the date.
5. **Hand over:** the pages to look at, what is of its own in each, what you could not verify, and a suggested commit message. The owner commits and publishes. After it is out, set `live` and the day to look back, four to six weeks on.

## Check each batch

- [ ] Build passes. Run the site, then `mktg seo health localhost:<port> --local --json`: no page that is empty without JavaScript, no two with the same title or words, no dead link, no page without a link to it.
- [ ] Each page says in its first lines what the searcher asked.
- [ ] Two pages of the same type side by side: less than half reads the same. Otherwise merge them.
- [ ] Every price, date and claim about others has a link and a date in the tracker. Nothing invented: no numbers, quotes, customers or tests.
- [ ] `mktg lint copy <file> --json` for the words. Looked at once at 390px wide.

## Files

| File | Holds |
|---|---|
| `docs/seo-machine.md` | The plan and the state of every page. The only place for state |
| `.seo/config.json` | Stack, folders, `research_backend`, `domain_rating_estimate` |
| `.seo/keyword-research.json` | Raw research, with source and date. Look again after 90 days |

## Anti-Patterns

- **A page per town, trade or competitor by swapping the name:** that is a doorway page. One page with real differences on it does more.
- **Publishing thin and filling in later:** a page nobody needed on day one seldom gets its second half, and it pulls the site down meanwhile.
- **Word counts as a goal:** they make filler. The page is done when the question is answered.
- **Numbers that look measured:** an invented volume decides which pages get built.
- **A comparison where we win every row:** nobody believes it. Name at least three things the other does better.
- **A second batch before looking at the first:** then the mistake is made forty times.
- **Starting again when a tracker exists:** it throws away what was learned.

## Related Skills

- **keyword-research** writes `brand/keyword-plan.md`. **off-page-seo**: links and listings, beside this.
- **ai-seo**: whether AI answers name you. **marketing-loops**: look at the numbers every week by itself.
- **seo-audit**: pages that search engines cannot read. **free-tool-strategy**: one tool that answers it better than a hundred pages.
