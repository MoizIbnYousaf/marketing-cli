# Web Research Recipes

Seven ways to do keyword research from public pages when nothing measures volume or difficulty. When `mktg seo` or OpenSEO can measure them, take those numbers for difficulty, volume, results and backlinks, and use these recipes for what people say and what competitors publish.

**Which tool:** `firecrawl_search` and `firecrawl_scrape` when the host lists them (they work without a key, with a daily limit). Otherwise the host's own web search and page reading, with the same queries. No web at all: the last part of this file.

**What a search can prove:** what ranks, who mentions whom, what people complain about. It cannot prove volume, difficulty or authority. Write those as `unknown`, or as an estimate with its `confidence`.

`firecrawl_search` takes `query`, `objective` (one line on what you want from the page), `limit` up to 100, and `tbs` for age (`qdr:w` week, `qdr:m` month, `qdr:y` year). `site:`, `-site:`, `intitle:` and quotes work in the query.

---

## Recipe A: Domain baseline (how much authority a site has)

1. Count its pages: read `https://<domain>/robots.txt` for the sitemap address, then the sitemap with `firecrawl_scrape` (`formats: ["rawHtml"]`). A sitemap index lists more sitemaps: add them up. No sitemap: `firecrawl_search` for `site:<domain>`, limit 100. A result of 100 means "100 or more".
2. Count who mentions it: `firecrawl_search` for `"<brand>" -site:<domain>`, limit 100. Count different sites, not results.
3. Open source only: `gh repo view <owner/repo> --json stargazerCount,forkCount,createdAt`

| Pages on the site | Other sites in the first 100 mentions | DR estimate |
|---|---|---|
| Under 50 | Under 20 | 0-10 (greenfield) |
| 50-500 | 20-50 | 10-25 |
| 500-5000 | Over 50 | 25-45 |
| Over 5000 | Over 50, known publications among them | 45+ |

More than 1k GitHub stars adds 5, more than 10k adds 10. When the two columns disagree, take the lower row. With no data use 10: a guess that is too low wastes less work than one that is too high.

Save it as `domain_rating_estimate` in `.seo/config.json`.

## Recipe B: What a competitor ranks for

1. `firecrawl_search` for `site:<competitor-domain>`, limit 50. Titles and addresses show their page types (`/vs/`, `/alternatives/`, `/for/`).
2. For each page that looks like a comparison, alternative or use-case page, write the keyword it is after, then search that keyword. Keep it only if the competitor shows up.
3. Open source: `gh api repos/<owner/repo>/contents/docs` and `/website` show the real page list.

Save per competitor in `.seo/keyword-research.json`:

```json
{
  "competitor": "<slug>",
  "indexed_pages_sampled": 50,
  "high_value_pages": [
    { "url": "...", "inferred_keyword": "...", "page_type": "alternatives|compare|for|guide" }
  ],
  "win_angles_for_our_brand": []
}
```

## Recipe C: Ideas for `/for/` pages and guides

1. **Seeds:** search `<seed> for`, `best <seed> for`, `<seed> vs`, `how to <job> with <seed>`. Note who and what each result is for.
2. **Numbers:** `mktg seo ideas "<seed>"`, or with OpenSEO `research_keywords`. Without it, volume stays `unknown`.
3. **Complaints this month:** `<category> (problems OR frustrating OR alternative) site:reddit.com` with `tbs: "qdr:m"`, then Hacker News and the forums this audience uses. A complaint that keeps coming back is a page.

Stop when new searches bring nothing new. Group by topic, and label each `confidence: high | medium | estimated`.

## Recipe D: Is a comparison worth a page?

1. Search `<a> vs <b>`, limit 10. Count the results that really compare the two.
2. Search `"<a>" "<b>" (site:reddit.com OR site:news.ycombinator.com)` with `tbs: "qdr:y"`. Count the threads that weigh one against the other.
3. With OpenSEO, `get_keyword_metrics` and `get_serp_results` for `<a> vs <b>`.

**Write the page** when step 1 finds 5 or more and step 2 finds 3 or more. Otherwise leave it for later.

## Recipe E: Can we win this search?

Search the keyword, limit 10, and sort each result:

| Result | How hard |
|---|---|
| G2, Capterra, an established competitor, a big publication | Hard (KD 60+) |
| A list on a niche site with some authority | Medium (30-50) |
| Reddit, Quora or a forum thread | Easy (10-30): nobody wrote the answer |
| A thin or old post on an unknown site | Easy (10-30) |
| A video at position 5 or lower | Medium |

Five or more hard results: KD 60+. Five or more medium: 30-50. Three or more easy ones in the top five: 20 or under. Not sure how big a site is? Run Recipe A on it.

Save `serp_signal_kd` and `confidence`: `medium` when you opened all ten results, `estimated` when you went by titles. Only a measured source earns `high`.

## Recipe F: Who links to competitors

Use the `off-page-seo` skill. It writes `.seo/backlink-targets.json`.

## Recipe G: What they rank for and we do not

1. Take the keywords from Recipe B, for every competitor.
2. List our own pages from our sitemap or `git ls-files`.
3. Theirs minus ours is the gap. Drop anything over the DR cap (Recipe E).
4. Rank what is left: buying intent before reading intent, then the easiest.

Give each one an address and a type from [page-types.md](page-types.md). They become candidates in the tracker.

## Without any web

Ask for what the owner can see: the Search Console export (`mktg seo found --file <zip>`), a list from a keyword tool they have, or the numbers in Google Keyword Planner (free with a Google Ads account). Then three questions: who do customers compare you with, what did they use before, what did they say they needed? Competitors become alternatives pages, needs become `/for/` pages. Everything stays `unknown` until somebody measured it.
