---
name: competitor-alternatives
description: "Write a fair page that compares us with a rival: 'us vs them', 'alternatives to them', or two others side by side, for people who are about to choose. With checked facts, real prices, a clear answer who should take which, and markup for search. Use for: a comparison page, a vs page, an alternatives page, people compare us with X, show how we differ from X, win customers who leave X. To find out about rivals first, see competitive-intel. For many such pages at once, see seo-machine."
category: seo
tier: nice-to-have
reads:
  - brand/competitors.md
  - brand/positioning.md
  - brand/voice-profile.md
  - brand/audience.md
  - brand/landscape.md
  - brand/learnings.md
writes:
  - marketing/comparisons/vs/{competitor}-vs-{product}.md
  - marketing/comparisons/alternatives/{competitor}-alternatives.md
---

# Comparison pages

Whoever searches "X or Y" has decided to buy and only wants to know which. They know that you wrote the page yourself, so they look for the place where you cheat. The page wins when it helps somebody to choose, also when that is the other one.

One page about one rival, finished and checked, is worth more than ten tables with ticks.

## Start

Read `brand/competitors.md`, `positioning.md`, `voice-profile.md`, `audience.md`, and `learnings.md` if they are there.

- **No facts about the rival?** Do steps 1 to 3 of this work here for the one rival. For all of them, `competitive-intel` comes first.
- **No positioning?** Ask one thing: "Who took you over them, and why?"
- **Claims.** `mktg brand claims --json` lists what must not be said about the market. When `brand/landscape.md` is missing or older than 14 days, write nothing like "the only one" or "the most used".

## Workflow

**Trigger:** "write a page about us and a competitor", "write a page comparing us with somebody", "show how we compare", "people look for something instead of a rival"

### 1. Choose the page

| People search | Page | Take it when |
|---|---|---|
| "[rival] vs [us]", "[rival] or [us]" | **Us and them** | Buyers name this rival in talks, and our name is searched a little |
| "[rival] alternative", "instead of [rival]" | **Alternatives to them** | They are much better known. This is the usual first page for a small company |
| "[rival A] vs [rival B]" | **Two others** | Nobody knows us yet. We are the third option, and say so |

`mktg seo ideas "[rival] alternative" --dry-run --json` says what the volume costs to ask. Without numbers, look at what comes up with `firecrawl_search` or your own search: does anybody answer the question at all? Take the rival whose customers would be happiest with us. That is not always the biggest.

### 2. Get the facts, today

Open their front page, price page, terms and help pages, with Firecrawl (`firecrawl_scrape`) or your own page reading. For each thing the buyer decides on, write down what is there, the address and the day. Then the same for us, just as strictly. Take five to eight things that really decide, in the order the buyer asks about them.

- **Price:** work out one real case for both. "Two people, two cups a day, one month: 34 against 41 dollars, delivery included." That says more than any list of plans.
- **Not found** is written as "not stated on their site (day)". Never "no".
- **What their customers say:** praise and complaints that several people share, with the place. No names of private people, and no quote without a source.

Without the web: ask for their price page as a copy or screenshot, and put the day on it. A price from your memory does not go on the page.

### 3. Where are they better?

Write this before the rest. At least one point, usually two or three, and each one real: a thing they have and we do not, a customer who is better off there. Their customers praise it, or our own lost buyers named it. A weakness that is none ("we care too much") is worse than no point.

Can you not find any? Then you do not know them well enough yet.

### 4. Write

Order for **us and them**. The [other two pages, and a part about moving over](references/templates.md): read it when you write one of those.

```markdown
---
title: "<Harbor Coffee or Tide Roasters: which one for whom>"
description: "<one sentence with the answer>"
slug: /compare/<tide-roasters>-vs-<harbor-coffee>
checked: <YYYY-MM-DD>
status: draft
---

# <Harbor Coffee or Tide Roasters?>

**Short answer.** Take <Tide Roasters> if <you like to choose from forty kinds>.
Take <Harbor Coffee> if <you want it to arrive before it runs out>.
We are <Harbor Coffee>, so read this with that in mind. Prices and facts checked on <day>.

| | <Harbor Coffee> | <Tide Roasters> |
|---|---|---|
| <What a month costs for two> | <$34, delivery included> | <$41, delivery $5 of it> |
| <Roasted> | <after you order> | <not stated on their site> |

## <The thing that decides most, as a question>
<How each of them does it, what that means on an ordinary day, who is better off with which.>

## Where <Tide Roasters> is the better choice
- <Exact case, and why>

## Where we are
- <Exact case, with the proof>

## Moving over
<What it takes, what is lost, how long.>

<One next step that fits: see the price for your case, or ask a question.>
```

In the table stand facts and numbers, no ticks and no stars that we gave ourselves. Each row where we lose stays in.

### 5. Markup

`Article` with author and both days (published, changed). A list page also gets `ItemList`. `FAQPage` only when the questions stand on the page. No star ratings of our own product, and none of theirs copied over. This helps machines to read the page. It earns no place by itself.

### 6. Save and link

Save as `marketing/comparisons/vs/<rival>-vs-<us>.md`, or `marketing/comparisons/alternatives/<rival>-alternatives.md`. Name two pages of the site that should link to it (prices, and the page about this use). Without a link nobody finds it, Google included.

## Check

```bash
mktg lint copy marketing/comparisons/vs/<rival>-vs-<us>.md --json
```

- Each fact about them has an address and a day in your notes, and you opened it today.
- Read it as somebody who works for the rival. Which sentence would they object to, and would they be right?
- Cover the names. Can you still tell who wrote it? Then it is not fair yet.
- Their name stands in text. Their logo and their pictures do not.

## Hand back

Show the page, the points where they win, and what you could not check. It goes online after the person has read exactly that text and said yes: it speaks about another company by name.

To `/cmo`: the page, the search it is for, the day it was checked. Then `mktg seo set --follow "<the search>"`, and `mktg compete watch <their address>` for changes. That sees titles and headings, never a price inside the page, so look at the prices yourself every three months and change the day. Save which point won or lost buyers with `mktg brand append-learning`.

## Anti-Patterns

- **Win every row.** Nobody believes it, and the one true advantage is lost among them.
- **Put them down.** "Fine if you do not need much" says more about us than about them.
- **Promise what nobody measured.** "Most switch within an hour" needs somebody who counted.
- **One page for each rival by changing the name.** Such pages say nothing, and Google's spam rules are written against them.
