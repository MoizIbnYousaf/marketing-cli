---
name: keyword-research
description: "Find out what people type into Google when they need what we sell, and pick the few searches a page of ours can win. Writes brand/keyword-plan.md and a brief for the first page. Use for: what should we write about, what do people search for, which keywords, what should the blog be about, blog topics, which searches are worth a page, content plan for Google. For writing the page, see seo-content. For many pages at once, see seo-machine. For why a site does not rank, see seo-audit."
---

# Keyword research

Five to ten searches in order, each with the page that should answer it, why we can win it, and a brief for the first one. A small team writes one page a week at best, so the order is the work.

## The Core Job

For each search that goes into the plan, three questions have a yes:

1. **Does it bring buyers?** Whoever types this could need us, now or soon.
2. **Can we get onto the first page?** Seen from who stands there today, not hoped.
3. **Do we have something to say?** Experience, numbers, pictures or an answer that the ten others do not have.

Two yes out of three goes on the list for later.

## Start

Read `brand/positioning.md`, `audience.md`, `competitors.md` and `learnings.md` if they are there. Missing the offer or the buyer? Ask for both in one message.

**Blank form.** `mktg init` writes `brand/keyword-plan.md` as a blank form, so a file that is there may still be empty. `mktg brand freshness --json` says `template` for it: that is a first run. Without the CLI, it is blank when every value is still a hint in an HTML comment. When it is filled in, keep what is there: say which pages are out and how they do (`mktg seo places`), then change only the lines that changed. The section `OpenSEO Sync` belongs to a program, so leave it as it is.

**Numbers, the free ones first:**

1. `mktg seo overview --json` has everything measured so far, with source and day. No site yet? `mktg seo set --site harborcoffee.example --country US --json`.
2. `found` is empty? Ask for the export from Search Console (Performance, Export, Download ZIP), then `mktg seo found --file <zip> --json`. Free, and the only numbers that Google itself counted.
3. `mktg seo ideas "coffee subscription" --dry-run --json` says what it costs to ask. After their yes, the same without `--dry-run` gives volume, difficulty from 0 to 100, and intent.
4. They have Ahrefs, Semrush or OpenSEO? Keep those numbers with the rest: `mktg seo save ideas --source ahrefs --input '{"rows":[{"words":"office coffee subscription","volume":320,"difficulty":18}]}' --json`.

**None of these?** The work can still be done. Look at real results with `firecrawl_search` or your own web search. Write `unknown` for volume and difficulty. A number out of your memory is an invented one, also with a `~` in front.

## The Process

Six phases, then the plan and the first brief. Phase 3 decides most: do not skip it because you have numbers.

## Phase 1: Seed Generation

**Trigger:** "what should we write about", "what should the blog be about", "what do i write about", "is the blog dead"

Ten to twenty starting points in the words of the customer. Good places: the language in `audience.md`, questions in their inbox, what people ask at the counter or on calls, the names of what they buy instead. The company's own words for its product come last, because nobody else types them.

## Phase 2: Expand (The 6 Circles Method)

**Trigger:** "what do people search for", "what do people type into google"

| Circle | For a coffee shop that delivers |
|---|---|
| What you sell | coffee subscription, coffee beans delivered |
| The problem | coffee tastes bitter, how long do coffee beans keep |
| The result | best coffee at home without a machine |
| What makes you different | freshly roasted coffee same week |
| What lies next to it | coffee grinder for beginners, how much coffee per cup |
| Names people know | [big rival] alternative, [rival] vs [rival] |

Add what makes a search exact: for whom, where, how much, "vs", "without", "for offices". The exact ones have fewer searches and more buyers. `mktg seo ideas "<seed>"`, or `seo.find-ideas` when Studio is open, adds what people really type. Say the price first. Forty to eighty lines are plenty.

A shop with a door: searches with a town or "near me" are mostly answered by the map. The business entry on Google comes before a page.

## Phase 3: Look at who stands there

For the twenty best candidates, open the results and read the first ones.

| You see | It means |
|---|---|
| Forums, old answers, pages that miss the question | Nobody has written the good page yet. Go |
| Small sites like ours among big ones | Can be won with a better page |
| Only big brands and well known magazines | Not now. Take a more exact version |
| Shops and product pages | People want to buy. An article will not come up |
| Guides and how-to pages | People want to learn. A product page will not come up |
| Google answers it right on the page | Few clicks. Take it only when being named is enough |

What stands there says which kind of page Google wants for this search. Build that kind. Note the questions the results answer, and the one they leave open: it becomes the angle of our page.

## Phase 4: One page for each need

Two searches go on one page when mostly the same pages come up for both. Different pages, different need: two pages. This is safer than judging by the words. Three or more pages on one subject get a main page that links to them.

## Phase 5: What do we have already?

Search `site:<our domain> <search>`, or read the sitemap. A page about it is there? Improve that one. Two of our own pages for one search get in each other's way.

## Phase 6: Prioritize

**Trigger:** "which searches should we go after", "which google searches matter most"

Volume and difficulty come from `mktg seo ideas` (`seo.find-ideas` when Studio is open), the rest from the results you opened.

1. **Nearly there.** `near` in the overview: we stand at place 4 to 20. Improving that page is the shortest way.
2. **Ready to buy, and can be won.** Price, "for offices", "alternative", "vs", delivery.
3. **Questions on the way to buying** where we know something the others do not.
4. **Later:** everything out of reach, and what brings readers who never buy.

Is a search out of reach for a site as young as ours? [The table and how sure a number is](references/dr-cap-and-confidence.md): read it before you put a search in the first ten.

Give a time only as an experience: a new page often needs two to six months. Never promise a place.

## Write the plan

`brand/keyword-plan.md`:

```markdown
# Keyword Plan
Checked <YYYY-MM-DD>, <country>. Numbers from <source>, or unknown.

## Primary
| Keyword | Intent | Volume | Difficulty | Priority | Confidence | Page | Why we can win it |
|---|---|---|---|---|---|---|---|
| <coffee subscription for offices> | <buy> | <320> | <18> | <1> | <medium> | <new: /offices> | <three forum threads on page one, no price anywhere> |

## Secondary
<the same table: worth a page after the first ones>

## Long-tail
- <exact search>: goes into <which page above>

## Left out
- <search>: <why, so that nobody starts it again>
```

Five to ten lines under Primary. For the first one to three, a brief in `marketing/content-plan/<slug>.md`, which `seo-content` takes up:

```markdown
# <Working title>
- **Search:** <main one>, also <those on the same page>
- **They want:** <what the reader wants to have done after reading>
- **Kind of page:** <guide, comparison, product page>, because <that is what stands there>
- **Stands there now:** <three results: address, and what is missing in each>
- **Ours has:** <the thing only we can say, and what proves it>
- **Questions to answer:** <in the order the reader has them>
- **What to do next:** <one thing, on which page>
```

## Check

- Every number has a source and a day, or says `unknown`.
- You opened the results for each Primary search yourself.
- No two lines want the same page.
- A stranger could start on the first brief without asking you.

## Hand back

Show the first three with one reason each, say where to start, and ask for a yes. Then:

```bash
mktg seo set --follow "coffee subscription for offices, coffee beans delivered" --json
mktg seo fixes --json
```

The first follows the chosen searches, and `mktg seo places` later shows whether the pages work. The second has each search as a ready move for `mktg grow propose`: one goes into the plan at a time, and they agree to it there.

Back to `/cmo` with the first search, its brief and the date. Next is `seo-content`, or `competitor-alternatives` for a "vs" or "alternative" page. What people ask an assistant instead of Google is `ai-seo`. With an OpenSEO account, `openseo` checks places on a schedule. Save what surprised you with `mktg brand append-learning`.

## Anti-Patterns

- **Go for the biggest number.** "Coffee" has millions of searches and no buyer for a small shop.
- **Write about what the company likes to talk about.** Nobody searches for "our method". It can be the angle of a page, never its search.
- **Fill a calendar for twelve weeks.** After the third page you know more than now. Plan three, then look.
- **Copy the plan of a rival.** They may come up because of their name. Look at what they leave open.
