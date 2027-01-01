---
name: pricing-strategy
description: "Design or revise pricing: tiers, value metrics, freemium vs trial, price increases, discounts, and guarantees using real competitor math. Answers: what should we charge? For churn/dunning, see churn-prevention."
category: strategy
tier: must-have
reads:
  - brand/positioning.md
  - brand/audience.md
  - brand/competitors.md
writes:
  - marketing/pricing/strategy.md
metadata:
  version: 1.3.0
---

# Pricing Strategy

Find a price this product can ask, show what it rests on, and give the owner one number they can say yes to today. A range of options is homework, and they came to get rid of some.

## On Activation

1. Read `marketing/pricing/strategy.md` if present: what was decided, and why. Go on from there.
2. Read `brand/positioning.md`, `brand/audience.md` and `brand/competitors.md` if present, and the product's own price page. When the owner has settled the offer, write it in `brand/product-truth.md` with the live URLs, put the old offer under `## Retired` in `brand/claims.md`, and run `mktg brand truth check --json` so drafts and the site cannot keep the old price.
3. Pick the part that was asked for:

| They say | Go to |
|---|---|
| There is no price yet, or it was a guess | Find the Price |
| "How many plans?" | Tier Structure Overview |
| "Are we too cheap?" | When to Raise Prices |
| "Nobody buys, should we go lower?" | Offer Construction & Diagnostics |
| "Fix the price page" | Pricing Page Best Practices |

## Find the Price

**Trigger:** "what should it cost", "what would people pay", "how much can we charge"

### 1. Three Facts Only the Owner Has

Ask for these in one message, and leave out what you already read:

- What does one customer cost you a month? Hosting, AI calls, payment fees, the time you spend on them.
- Who has paid so far, how much, and did anybody hesitate? With `mktg` and Paddle connected, `mktg tool paddle prices list` and `mktg tool paddle subscriptions list` read it.
- What did those people do before they had this?

They do not know? Go on with a guess, and mark it as one in the file.

### 2. What the Buyer Pays Today

Three to five things the buyer would use instead. The spreadsheet, the freelancer and doing nothing count too, and are often the real competitor. Read each live price page with `firecrawl_scrape` or your own page reader. Prices from memory are old. A page you cannot open stays empty in the table: ask the owner, or say it is missing.

### 3. What It Is Worth to Them

Put a sum on it, in their terms: hours saved a month times what an hour costs them, or money that comes in or stays. Show the sum, so the owner can correct a number in it.

### 4. What You Count

Charge for the thing that grows when the customer gets more out of it, and that they can predict.

| Count | Fits | Watch out |
|---|---|---|
| One price for all | A simple product, one sort of customer | Your biggest customer pays like the smallest |
| People who use it | Tools for teams | They share one sign-in |
| Contacts, projects, places | The product holds something that grows | They clean up to pay less. Fine, as long as they stay |
| Use: calls, minutes, pages | Your own cost rises with it | A bill that surprises. Set a limit they choose |
| A share of sales | You handle the payment itself | You have to be able to measure it |

### 5. The Number

- **Floor:** what a customer costs you, fees included. Below it, each new one makes it worse.
- **Ceiling:** what it is worth to them. They want to keep most of that.
- **In between:** next to the alternative they know. Dearer needs a reason a stranger understands in one sentence. Cheaper needs costs that allow it for years.

Commit to one number. Then write what would prove it wrong.

### 6. Ask Before You Build

Name the price to the next five to ten people who really want it, and stop talking. Count who pays, not who finds it fair. Everybody says yes at once: the next ones hear a higher price. Everybody hesitates: ask what they compare it with. [references/research-methods.md](references/research-methods.md) has the surveys that need a hundred answers and more.

## What You Hand Over

Write `marketing/pricing/strategy.md`, and say the first three lines in the chat:

```markdown
# Pricing: Harbor Notes, 2026-03-04

**Decide:** $29 a month for each clinic, $290 a year. One plan.
**Because:** they pay a typist $180 a month today, and the closest tool costs $49 a month for each person.
**Wrong if:** fewer than 2 of the next 10 trials pay.

## The Sums
| | Amount | Where it comes from |
|---|---|---|
| Costs us per clinic | $6 a month | Hosting bill, February. Fees at 5% + $0.50 |
| Worth to them | $180 a month | Two owners we asked. Guess for the rest |

## What They Pay Today
| Instead of us | Price | Counted by | Page and day |
|---|---|---|---|

## Plans
[name, for whom, what is in it, price. Only the plans that exist]

## Looked At and Left Out
[the other prices and models, and why]

## When We Look Again
[the day, and the number that decides]
```

Is it the next move for the business? Then it goes into the plan with `mktg grow move`, with the count before and after, so somebody checks whether it worked. The owner changes the price in the shop or payment service. You do that only after their yes to exactly that price, and never for customers who already pay.

## Tier Structure Overview

**Trigger:** "how many plans should we have"

Start with one plan, monthly and yearly. A second one comes when a real group of customers wants something others do not need, or uses ten times as much. Three is enough for almost everybody: a small one, the one most should take, and one for those who need more.

- Let plans differ in amount before they differ in features. "Up to 3 projects" is understood at once.
- What makes the product work belongs in every plan. A small plan that disappoints sells no bigger one.
- Name them after who they are for.
- A free plan costs you support and running costs for good. Choose it when free users bring others or the running costs are close to nothing. Otherwise a trial of 14 days.

Worked plans, trials, contracts for large customers, phone apps and marketplaces: [references/tier-structure.md](references/tier-structure.md).

## When to Raise Prices

**Trigger:** "should we raise our prices", "are we too cheap"

**Signs:** nobody ever mentions the price, nearly everybody who asks buys, customers say it is cheap, it does far more than when the price was set, or serving them costs more. That a competitor went up is no sign on its own.

Do the sum first. It takes the fear out of it:

```
May leave before you earn less = 1 − (old price − cost) ÷ (new price − cost)
From $29 to $39, cost $6:  1 − 23 ÷ 33  = 30%
```

Up to three in ten customers could stay away, and the owner would still earn the same with less work. The same sum tells you when a rise is not worth the trouble.

### Price Increase Strategies

| Way | When | What to know |
|---|---|---|
| New customers only | First, nearly always | Done today and undone tomorrow. It tells you in weeks whether it holds |
| Old customers later | It held, and the old price loses money or is far off | At their next renewal, told at least 30 days ahead, better 60. Read your own terms first. Contracts and the law on renewals decide what is allowed |
| Old customers keep it | Few of them, and they talk about you | Say so to them. It is a thank-you |
| New plans | What you sell has changed | Nobody loses something they had |

The letter to old customers says the new price, the day, the reason in one honest sentence, and what they can do: stay, pay a year at the old price, or leave. No "exciting news". The owner reads and sends it, or email-sequences does after their yes.

**Did it work?** Compare the share of trials that pay, and the money per new customer, over the same number of weeks before and after. With ten customers a month you see big changes only. Say that, and wait.

## Offer Construction & Diagnostics

**Trigger:** "should we give a discount"

A lower price is seldom what is missing. Find out what holds them back, in this order, and repair the weakest one:

```text
Value = (what they get × how sure they are of it) ÷ (how long it takes × how much work it is)
```

1. **What they get:** is it said in their words, on the first screen?
2. **How sure they are:** a real customer, a trial, a guarantee that fits. See [references/guarantee-design.md](references/guarantee-design.md).
3. **How long:** what would they have in the first hour?
4. **How much work:** moving over, setting up, convincing others. Doing it for them is often worth more than any discount. See [references/saas-offers.md](references/saas-offers.md) for worked offers.
5. **Why now:** only when something really ends. See [references/scarcity-urgency.md](references/scarcity-urgency.md).

A discount has a price too:

```
More customers needed = discount ÷ (price − discount − cost)
$10 off $49, cost $6:  10 ÷ 33  = 30% more, only to stand still
```

It is right for a year paid ahead, for a customer who takes more, and for a real date such as a season's end. It is wrong as the answer to silence: whoever does not see the use will not see it at $39 either.

**Leave out:** "worth $997" on something never sold for that, a clock that starts again, "only 3 left" on software, a guarantee the owner could not pay if one buyer in ten used it. Buyers check, and in many countries it is not allowed.

These offer parts and their references are adapted from the MIT-licensed material by Corey Haines.

## Pricing Page Best Practices

- The price stands there. "Contact us" makes a small buyer leave.
- Each plan: for whom, the price, the one thing that sets it apart, one button. The plan most should take is marked, and is really the right one for most.
- Yearly next to monthly, with the amount for the whole year in plain sight.
- Under it the questions that stop people: what happens after the trial, can I cancel by myself, what if I need more, does tax come on top.
- Next to the button one real customer with a name. None yet? Leave the space out.
- Everything they will pay is on this page, not on the last step.

The rest of the page is the work of page-cro. Trying two prices on visitors at the same time needs a lot of buyers and annoys those who notice: change it for everybody and compare the weeks.

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| Copying a competitor's price | They may have guessed, or live from other customers | Read theirs, then do your own sum |
| Prices from memory | They change, and the owner decides on them | The live page, with the day |
| "It depends" and three options | The owner is where they were before | One number, the reason, and what would prove it wrong |
| Four plans for ten customers | Nobody can choose, and you maintain all of them | One plan until customers ask for another |
| Raising it for everybody at once | Old customers feel tricked, and you cannot tell what caused what | New customers first |

## Related Skills

- **churn-prevention**: customers who cancel, and failed payments.
- **page-cro**: the rest of the price page.
- **positioning-angles**: when nobody understands why it is worth it.
- **competitive-intel**: following what competitors charge over time.
- **referral-program**: a reward for customers who bring others, worked out from this price.
