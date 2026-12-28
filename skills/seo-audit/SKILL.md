---
name: seo-audit
description: "Find out why a site does not show up in Google or lost visitors, and what to repair first on the technical side: crawling, indexing, site architecture, internal linking, redirects, schema markup. Answers: why isn't this site ranking, why did traffic drop, and which technical fix comes first? For AI answers, see ai-seo. For writing articles, see seo-content. For which searches to go after, see keyword-research."
category: seo
tier: nice-to-have
reads:
  - brand/voice-profile.md
  - brand/stack.md
  - brand/audience.md
  - brand/keyword-plan.md
writes:
  - marketing/seo/audit-report.md
  - marketing/seo/site-architecture.md
  - marketing/seo/schema-implementation.md
---

# SEO Audit

Three jobs:

| Mode | When | They say |
|---|---|---|
| **Audit** (default) | Find out what is wrong | "SEO audit", "why am I not ranking", "traffic dropped" |
| **Architecture** | Plan pages, navigation, addresses and links between pages | "site structure", "what pages do I need" |
| **Schema** | Write JSON-LD for rich results | "schema markup", "rich snippets" |

For the other two, load their file and follow it: [Architecture](references/architecture.md), [Schema](references/schema.md).

## On Activation

1. Read `voice-profile.md`, `stack.md`, `audience.md` and `keyword-plan.md` in `brand/` when they are there. Say which ones loaded. Without them the audit still works.
2. Run `mktg seo overview --json`. It shows the site, the last check with its day, and what people find the site for. Ask for the address only when `site` is null.
3. Ask what changed lately if traffic dropped: a new design, new addresses, another domain.
4. Pick one mode by what the person needs. Ask only when it is not clear.

## Mode: Audit

**Trigger:** "our traffic from Google dropped", "we lost visitors from search", "we changed our domain", "our rankings are gone", "Google does not show our pages", "our pages are not in Google"

### 1. Read the site

```bash
mktg seo health example.com --strict --render --json
```

It is free and needs no key. It reads up to 50 pages (`--pages` up to 500), one a second with sticky adaptive 429 backoff and a budget-aware frontier that preserves sitemap URLs, checks `/llms.txt`, detects malformed JSON-LD and non-reciprocal `hreflang`, and suppresses noisy raw-HTML faults on SPA JS shells.

- `--strict` enables OpenSEO parity checks (`broken-page`, `rate-limited-page`, `redirect-loop`, `no-outgoing-links`, `canonicalized-page`).
- `--render` runs template-sampled headless Chromium rendered-DOM and Core Web Vitals checks (`LCP`, `CLS`, `TTFB`, transfer bytes, JS-only content gaps) using `blood-browser` (`mktg browser install`) or system Chrome. If no browser is present, it degrades cleanly without failing the crawl.
- Completed audits with matching scope `(start_url, max_pages, strict, rendered)` are diffed automatically for regressions (`newly-broken-internal-link`, `new-server-error`, `new-missing-title`, `mass-accidental-noindex`), which also surface in `mktg cmo brief`.
- For a site on this computer: `mktg seo health localhost:3000 --local --json`. Do that before it goes live.
- Any other site is only shown, and the person's own stays. `mktg seo set --site example.com` changes it, after they say so.
- `stopped` says why it ended early. Bot interstitials (Cloudflare, Vercel, AWS WAF, Imunify360, SiteGround) are classified honestly as refused rather than real 4xx/5xx errors.

Do not check by hand what it covers: titles, descriptions, headings, dead links, redirects, the sitemap, `robots.txt`, `/llms.txt`, pages closed to search, copies, invalid JSON-LD, hreflang return links, pictures without alt text, mobile viewport, https, slow answers, CWV (`--render`), and orphan pages.

### 2. Look at opportunities, cannibalization, alerts, and what a crawl cannot see

| What | How |
|---|---|
| Cross-source opportunities | `mktg seo opportunities --json` (joins GSC striking-distance pages with GA4, Plausible, PostHog, or Umami) |
| Keyword cannibalization | `mktg seo cannibal --json` (multi-URL GSC queries and oscillating rank snapshots) |
| Search click drop/win alerts | `mktg seo alerts --json` (2-day hysteresis state machine over daily clicks) |
| Local Maps rankings | `mktg seo local status --json` / `mktg seo local grid` (3x3, 5x5, 7x7 spherical geo-grid) |
| Instant Bing/Yandex/Yep ping | `mktg seo indexnow setup\|check\|submit --confirm --json` |
| Client-ready HTML report | `mktg seo report --json` (writes strict-CSP self-contained HTML into `made/` for Studio) |
| Field CWV for real users | [PageSpeed Insights](https://pagespeed.web.dev): LCP under 2.5 s, INP under 200 ms, CLS under 0.1 |
| Rich results eligibility | [Rich Results Test](https://search.google.com/test/rich-results) |
| Search intent match & trust | Open the page beside the top three results; verify author, first-hand proof, and contact details |

| Kind of site | Look first at |
|---|---|
| SaaS | Thin product pages, a blog that never links to the product, no comparison pages |
| Shop | Thin category pages, the maker's own descriptions, filters that make copies |
| Blog | Old posts, several posts after one search |
| Local business | Name, address and phone that differ, no page for each place |

### 3. Say what to do first

The order is the work, not the list. `faults` comes with the worst first: `stops` keeps the site out of search, `hurts` costs visitors, `tidy` can wait. Put your own findings in the same order, and pages that earn money before the others. When people almost find a page (`near` in the overview), a better page there often beats ten tidy fixes.

For each finding: what is wrong, on which page, how you know, and the exact fix. New titles and descriptions follow `voice-profile.md` and `keyword-plan.md`.

Save it in `marketing/seo/audit-report.md`: the state in two sentences, the first three things to do, then the rest in order. Architecture goes in `marketing/seo/site-architecture.md`, Schema in `marketing/seo/schema-implementation.md`.

### 4. Put the first one into the plan

`mktg seo fixes --json` is the list in that order: faults on the site, searches the site almost comes first for, and searches worth a page. Take the first one with `inPlan` null and `when` not `later`. Check each field of its `move` against what you saw, and put it into the plan with `mktg grow propose --input` (`plan.propose` in Studio). It carries its proof, what it takes and when to stop. Something you found yourself goes in the same way, with `source` set to `seo`.

The plan shows it, and the person's yes there starts it: change nothing before. One at a time. `inPlan` says where each one stands, and one they said no to stays out.

### 5. Fix and check again

After the yes, `mktg grow move <its id>` begins it. Fix in the code when you have it, one kind of fault at a time. Then run `mktg seo health` again and read `before`. Only what it no longer finds is fixed.

## When something is missing

- **No address, or the site is down:** say so, and look at what the person can send.
- **No web search:** the health check still works. Say that the comparison with other sites is missing.
- **No numbers from Google:** the person exports them from Search Console under Performance, for free, and adds the file in Studio in Search. Or `mktg seo found --file <zip>`.
- **Rankings, volumes, links:** `mktg seo overview` says in `prices` whether a source is connected. If not, they are `unknown`.

## Anti-Patterns

- **A list of 50 findings.** Nobody starts on it. Name the first three.
- **A finding without a page.** "Titles need work" helps nobody. Show the title and the better one.
- **A new design in an audit.** Audit says what is wrong with what is there. For a new structure, switch to Architecture.
- **Tools the person does not have.** Look in `brand/stack.md` before you name a paid one.

## Next

- `seo-content` for pages that are missing or thin, `seo-machine` for many of one kind.
- `off-page-seo` when the site is sound and nobody links to it.
- `keyword-research` when there is no plan for which searches to go after.
- `ai-seo` when AI apps do not name the product.
- `competitor-alternatives` when the others have comparison pages and this site has none.
- `page-cro` when people come and do nothing.
- `openseo` for linking an external OpenSEO account when the person wants hosted OAuth or shared cloud trackers.
