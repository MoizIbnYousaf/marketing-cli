# Can we win it, and how sure is the number?

Read this before a search goes into the first ten. Two checks: is it in reach for our site, and can the number be trusted?

## In reach

Sites that many others link to come up more easily. The strength of a site (DR, 0 to 100) against the difficulty of a search (KD, 0 to 100) gives a rough limit. It is a rule of thumb: it keeps you from betting three months on a hopeless search. What you saw in the results counts for more.

| Our DR | Difficulty up to | What that means |
|---|---|---|
| 0 to 10, new | 30 | Exact searches, and comparisons with a name in them |
| 10 to 20 | 40 | Pages for one use, pages about alternatives |
| 20 to 30 | 50 | Searches of people ready to buy, of middle size |
| 30 to 50 | 60 | Most main searches of a niche |
| Over 50 | 70 | Nearly everything but the names of others |

Over the limit? Mark it `out_of_reach`, put it under Secondary or Left out, and look for a more exact version that is in reach. Tell them plainly, with the replacement: "We will not get onto page one for 'coffee subscription' this year. For 'coffee subscription for small offices' we can."

Exception: forums and thin pages stand on page one although the number is high. Then go, and write down why.

## How strong is our site?

Best is a measured number from Ahrefs, when they have it. `mktg seo links` counts the sites that link here. That is no DR, but it says whether an estimate makes sense. Otherwise estimate:

1. Count the pages from `sitemap.xml` (`firecrawl_scrape`, or your own page reading).
2. Search `"<brand>" -site:<domain>` and count the different sites in the first 100 results.

| Pages on the site | Other sites in the first 100 mentions | DR estimate |
|---|---|---|
| Under 50 | Under 20 | 0-10 (greenfield) |
| 50-500 | 20-50 | 10-25 |
| 500-5000 | Over 50 | 25-45 |
| Over 5000 | Over 50, known publications among them | 45+ |

For software: more than 1,000 stars on GitHub adds 5, more than 10,000 adds 10. When the two columns disagree, take the lower row. With no data use 10: a guess that is too low wastes less work than one that is too high.

Using Multi-Page SEO Roadmap Mode (`docs/seo-machine.md`) too? Save it as `domain_rating_estimate` in `.seo/config.json`, where `seo-content` reads it.

## How sure is the number?

Each line in the plan has one of these under Confidence. `seo-content` reads it for both single articles and multi-page roadmaps.

| Label | When |
|---|---|
| `high` | Google counted it (Search Console), or two sources that do not depend on each other roughly agree |
| `medium` | One tool says so, and the results you opened fit |
| `estimated` | No tool. You judged from the results |

Volumes from tools are estimates and can be far off for small searches. Two searches with 40 and 90 are the same size. So a page built on an `estimated` line needs a second reason: a customer asked for it, or it fits a page that is already found.
