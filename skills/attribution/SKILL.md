---
name: attribution
description: "Find out where customers come from, whether a channel is worth its money, which numbers to trust when tools disagree, or how to credit podcasts and word of mouth: attribution models, over-claiming platforms, MMM, holdout tests, and self-reported attribution. For pixels, CAPI and missing conversions, see conversion-tracking. For what AI answers say about you, see ai-seo."
category: conversion
tier: must-have
reads:
  - brand/stack.md
  - brand/positioning.md
  - brand/learnings.md
writes:
  - marketing/attribution/report.md
  - brand/learnings.md
metadata:
  version: 1.2.1
---

# Attribution

Answer the question every owner has: **where do our customers come from, and which of the things I pay for or spend evenings on is worth it?** No tool knows. Each one shows its own part and claims the sale. Your job is an answer good enough to decide with, and honest about what it rests on.

## On Activation

1. Read `brand/stack.md`, `brand/positioning.md` and `brand/learnings.md` when they exist, and `mktg grow --json` for the goal and the counts already saved.
2. Name the decision first: more of what, less of what, stop what? With no decision behind it, one table is enough.
3. Choose the road by the number of new customers in the period.

| New customers | Road |
|---|---|
| Under about 50 | Few sales, below. No model says anything at this size |
| More, and tools that disagree | [interpretation-and-first-party.md](references/interpretation-and-first-party.md), Pillar A |
| They own the site and want the journey recorded, or the sale happens on another domain (a booking tool, a hosted checkout) | [first-party-tracking.md](references/first-party-tracking.md) |

## Few sales: go through them one by one

1. List every new customer of the last two or three months from the shop, the payment provider or the inbox: date, what they paid, the first trace (link, campaign, first page, first mail).
2. Fill the gaps by asking, in one line: **"How did you first hear about us, and what made you buy now?"** The first half finds the source, the second the push. Put the question on the order, booking or signup page from today, as free text. The owner sends the messages, or says yes to yours.
3. Keep what they said and what the link says in two columns. They answer two questions: where it began, and what they clicked last. Never overwrite one with the other.
4. Group by source, with people, money, cost, and the owner's own hours.

| Source | Customers | Paid | Cost | Hours | Read |
|---|---|---|---|---|---|
| A friend told them | 7 of 19 | $610 | $0 | 0 | Nobody asks for this yet |
| Search advert | 5 of 19 | $290 | $340 | 2 | Costs more than the first order brings. Do they order again? |
| Instagram | 3 of 19 | $95 | $0 | 10 | Ten evenings for three small orders |
| Unknown | 4 of 19 | $300 | | | Ask them |

Say it in counts ("7 of 19"). The unknown stay in the table: leaving them out makes every other row look surer than it is. Then one advice: do more of what works and nobody pushes yet, before cutting anything.

To learn whether a paid channel causes sales, pause it for two or three weeks with nothing else changing, and watch **all** sales rather than its own report. Ask the owner first, and say what it may cost.

## Core Pillars (Load Detail on Demand)

**Trigger:** "where do our customers come from", "which channel brings customers", "which channel is worth it", "does the flyer bring anybody in", "can we stop paying for this"

Whatever the size:

- **One count of sales,** from where the money is: shop, payment provider or CRM. Everything else explains where those came from.
- **Never add up what platforms claim.** Google 80 and Meta 100 with 120 orders is 120 orders with two claimants.
- Same currency, time zone, days and meaning of "sale" before you compare two tools.
- "Direct" and searches for your own name are where people arrive who heard of you elsewhere. Do not praise them as channels, and do not cut what feeds them.
- A model hands out credit. It does not show cause. Only holding something back does.
- Every number carries its source and its dates.

| Read | When |
|---|---|
| [attribution-models.md](references/attribution-models.md) | Two models disagree, or one must be chosen: the same journey scored six ways |
| [demo-attribution.md](references/demo-attribution.md) | Sales go through a demo or a call |
| [by-business-type.md](references/by-business-type.md) | Long sales with several people, or a shop with real advertising money |
| [measurement-paradigms.md](references/measurement-paradigms.md) | Holdout tests, mix models (MMM), and how to read their result |

## Where the numbers are

Read-only through `mktg tool`, when its key is set (`mktg tool --list --json` shows which): `ga4`, `plausible`, `google-search-console`, `google-ads`, `meta-ads`, `dub` for links, `paddle` for money. Otherwise ask for an export, or for the numbers on their screen.

## What you give back

Save it as `marketing/attribution/report.md`, the answer first:

```markdown
# Where customers come from: <dates>

<The answer in two sentences, and what to do.>

| Source | Customers | Paid | Cost | What they said | What the link says | How sure |
|---|---|---|---|---|---|---|

- Counted in: <the one place, with dates>
- Platforms claim: <Google 80, Meta 100> against <120> orders
- We cannot see: <the unknown, and what would show it>
- Next: <one change, the count to watch, the date>
```

For long sales add first and last touch side by side: the gap between them is the finding. Compared two money systems? Give the difference, and the difference you would expect (refunds, fees, payout days).

Save the lesson with `mktg brand append-learning`. A change of money or hours is a move: `mktg grow propose --input`, with these counts as its proof.

## Anti-Patterns

- **Adding up platform reports:** the total is larger than the business, and money follows whoever claims loudest.
- **Cutting what starts the story because it never finishes it:** the podcast goes, and two months later "direct" falls too.
- **Changing the model until a channel looks good:** nobody believes the next report.
- **Percentages of twelve people:** one more customer turns the ranking round.

## Related Skills

- **conversion-tracking**: sales are missing or counted twice, pixels, server-side events. **cmo** (its analytics guide): named links (UTMs), and what to count at all.
- **ai-seo**: what assistants say about you. Their part in a sale is mostly invisible here.
- **ads**: what to do with the advertising money. **ab-testing**: whether a change on the site helped.
