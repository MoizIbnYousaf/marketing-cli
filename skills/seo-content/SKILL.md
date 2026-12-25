---
name: seo-content
description: "Write SEO content: a blog post, a guide or a page that people find in search, or bring an old article up to date without losing what worked. Starts with a table of who covers what on page one, and builds on proof only the owner has. Answers: what should this page say that no result says yet? For choosing topics first, see keyword-research. For a drop in traffic nobody can explain, see seo-audit. For a roadmap of many pages, see seo-machine. For a page that sells, see direct-response-copy."
category: copy-content
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/keyword-plan.md
  - brand/audience.md
  - brand/positioning.md
  - brand/landscape.md
writes:
  - brand/assets.md
  - brand/learnings.md
---

# SEO content

One page that answers one search better than what is there now. The sixth page that says the same as the first five does not get in, so the work starts with what they leave out, and with what the owner knows and they do not.

## On Activation

1. `mktg run seo-content --with-context --json` gives the brand files that are filled in, and `brief` when this page is a move the person said yes to: what it says, its proof, its limits and its folder. Keep to the brief. With nothing, go on in plain, direct words.
2. Pick the job:

| They want | Go to |
|---|---|
| A new article, guide or page | Write one page |
| An article that is out already, made better | Content Refresh Mode |
| The same page for many places, tools or customers | [references/pseo-playbooks.md](references/pseo-playbooks.md) |
| "What should I write next?" | Which page first |

3. You need the search: the words somebody types. Take it from the request, from `brand/keyword-plan.md` or from a brief that `keyword-research` left (`mktg index query "<words>" --json` finds files in `marketing/` and `brand/`). Ask only when none of them has it.

## Which page first

People who are about to choose come before people who are only reading. So: pages against a competitor, pages for one kind of customer or use, then the big guide, then the rest of the blog. `mktg seo fixes --json` names the searches this site almost comes first for. A better page there is often the quickest win. When the project has a `docs/seo-machine.md`, the order is in there, and `seo-machine` goes on with it.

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

Afterwards: `content-atomizer` makes posts from it, `newsletter` can carry it, and `mktg seo places --dry-run` says what following its place would cost. When a result is known, `mktg brand append-learning --input '{...}'` keeps it.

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

## Anti-Patterns

- **Reading our own page first.** Then the table proves that we cover everything.
- **Proof that nobody has.** An invented test or customer is the one sentence people quote, and it costs the owner their name.
- **Everything the others have, plus more.** Longer is not a reason to read it. The two rows nobody has are.
- **A new version that dropped the good parts.** The page falls for what it used to rank for, and nobody knows why.
- **A new date on an old text.** Readers notice, and `updated` stops meaning anything.
- **The search in every heading.** It reads like a machine and has not helped for years.
