---
name: churn-prevention
description: "Keep paying customers: find out who leaves and why, spot the ones about to go, build a fair cancel page, write the emails for failed payments, and ask old customers back. Answers: why do people stop paying, what do we show when someone cancels, what happens when a card is declined, how do we win them back? For changing the price or the plans, see pricing-strategy. For welcome and other email series, see email-sequences."
allowed-tools: []
---

# Churn Prevention

Customers leave for three reasons, and each has another cure: the payment failed, they never got to the point where it helps, or it no longer fits. Find out first which one it is. Most of the work people do here, such as discounts on the cancel page, treats a reason nobody checked.

## On Activation

1. Read `marketing/retention/plan.md` if present: what was found, tried and measured.
2. Read `brand/audience.md`, `brand/positioning.md` and `brand/voice-profile.md` if present.
3. Is it urgent and narrow, such as "cards are declined" or "write the cancel page"? Go to that step. Otherwise begin with step 1.

## Step 1: Analyze Churn Triggers

**Trigger:** "customers keep leaving", "why do people stop paying"

**Count.** For each customer who left in the last three months: since when, which plan, last time they used it, payment failed or cancelled, and what they said. From the payment service (an export, or `mktg tool paddle subscriptions list` and `transactions list` when Paddle is connected; both only read) and from the owner. Then one line:

```
Customers at the start of the month: 84. Left: 7 = 8.3%.
Of the 7: 3 failed payments, 3 never got past the set-up, 1 went to a competitor.
```

**Talk.** Write to the last five who left, from the owner's own address. One question: "What did you hope it would do, and what happened?" No offer in the same mail. You draft, the owner sends. Under 100 customers these five answers tell you more than any number.

**Then take the largest group first:**

| What you see | What is behind it | Go to |
|---|---|---|
| Payment failed, they still used it | Nothing. A card ran out | Step 4. Quickest to repair |
| Gone within 30 days, hardly used it | They never got the first result | The first week: set-up, a call, the welcome series in email-sequences |
| Used it less and less | It lost its place in their week | Step 2 |
| Used it until the end | Price, a missing thing, a competitor | Step 3, and pricing-strategy or positioning-angles |
| It was for one project | It did its job | A break instead of an end, and step 5 |

Is one in ten or more leaving every month? Say so plainly. New customers will not make up for that, and it comes before any advertising.

## Step 2: Design Health Score

Find those who are about to go, while there is still something to do.

**Under about 100 customers: a list.** Every Monday: who has not used it for two weeks, who never finished the set-up, who had a problem that is still open. The owner writes to three of them by name. No score.

**More:** look at the customers who left and at those who stayed, and take the two or three things in which they differ. Usually that is the last use, whether the main thing was done at least once, and how many people of a company use it. Make three groups out of it:

| Group | For example | Do |
|---|---|---|
| Good | Used the main thing this week | Leave them alone. Ask for a recommendation now and then |
| Look | Half as much as a month ago | Something helpful about what they use, from a person |
| Now | Two weeks nothing, or an open problem | The owner writes or calls today |

Check it on last quarter: would it have shown the ones who left, and how many who stayed? When it cannot tell them apart, it is no use, however fine the number looks. Points from 0 to 100 only when that worked and there are too many to look at.

Use only what your privacy notice covers. "We saw you did not sign in on Tuesday" frightens people. Offer the help and leave the watching out.

## Step 3: Design Cancel Flow

**Trigger:** "people cancel their subscription", "what to show when someone cancels"

Whoever wants to leave can do it alone, in under a minute, the same way they signed up. That is the law in many places, and it is what they tell others about. You get one question and one honest offer:

```
1. WHY          "What is the main reason?"  (one press, may be skipped)
                [Cancel now] is on this page already

2. ONE OFFER    that fits the reason, see the table
                [Take the offer]   [Cancel my plan]     same size, same colour strength

3. DONE         "Cancelled. You can use it until 31 March, then nothing is charged.
                Your data stays until 29 June. Export it here."
                The same by email, at once
```

| Reason | Offer | Leave out |
|---|---|---|
| Too expensive | The smaller plan, with what they keep and lose. No smaller one: a lower price for three months, once | A discount for everybody. It teaches people to cancel |
| I don't use it | A break of one to three months, with a mail before it starts again | A tour of the features |
| Something is missing | It exists: show where. It is coming, with a date you will keep: offer to tell them | "It is on our list" |
| Something is broken | A person, today | An offer of money |
| I use something else now | "Which one?", and thank them | A list of why you are better |
| Just for a project | A break, or a cheap plan that keeps their data | |

- Say what changes, in facts. No "you will lose everything", no "are you sure?" twice.
- Large customers may get a call offered. The button to cancel stays for them too.
- A pause or a discount that starts to cost again gets a mail a week before.
- When the page breaks, the cancelling still goes through.

Texts for special cases (teams, yearly plans, free plans) and what the law asks: [references/cancel-flow-patterns.md](references/cancel-flow-patterns.md). Read it before anything goes live.

## Step 4: Build Dunning Sequence

**Trigger:** "payments fail and we lose the customer", "a card was declined"

They did not want to leave. So: help, no threats, and one button.

1. **Look at what the payment service does already.** Stripe, Paddle and others try again by themselves and can send mails. Turn that on first, and never have two systems write about the same payment.
2. **Before it fails:** a mail 30 and 7 days before a card runs out.
3. **After it failed**, until it is paid. The first payment that works stops all the rest:

| Day | Mail | Access |
|---|---|---|
| 0 | It did not go through. Here is the button | Everything |
| 3 | We tried again. Another card works too | Everything |
| 7 | On [date] it becomes read-only | Everything, with a line in the product |
| 10 | Last mail. What happens tomorrow, and that nothing is deleted | Everything |
| 11 | None | Read-only |

```
Subject: Your payment for Harbor Notes didn't go through

Hi Mara,

We could not charge the card ending in 4242 for $29. Mostly it has
simply run out.

Update your card: [link, signed in, one page]

Nothing changes for now. We try again on 6 March.
Questions? Reply, and Jo reads it.
```

The other three mails, which declines are worth another try, and settings for each service: [references/dunning-playbook.md](references/dunning-playbook.md).

## Step 5: Create Win-Back Campaign

**Trigger:** "get old customers back", "regulars stopped coming", "customers do not come back"

Only to people who may be written to: they agreed to get mail and have not unsubscribed. A receipt is a different thing from an advertisement, and this is one.

1. **Sort them by why they left.** Without that you can only offer money.
2. **Write when the reason is gone:** the missing thing is there, the smaller plan exists, their season begins. "You left because there was no export. There is one now" is the best mail of this kind.
3. **Two mails, at most three**, over three months. Then leave them in peace.
4. **A lower price** only for those who left because of it, for a set time, with the normal price next to it.

By hand for the twenty best, from the owner. The rest through email-sequences and send-email, after a yes to the exact text and list.

## Output

`marketing/retention/plan.md`, and in the chat the first three lines:

```markdown
# Keeping customers: Harbor Notes, March

**Found:** 7 of 84 left in February. 3 because of a card, 3 in the first week.
**First:** mails for failed payments. Two hours of work, about $87 a month at stake.
**You decide:** the four mails below, and read-only after 11 days.

## Who left
[since when, plan, reason, source. No names, when others read this file]
## What we do
[one thing at a time: what, who does it, by when]
## Texts
[every mail and page, ready to use, in the voice of the brand]
## Did it work?
[the count today, the day we look, and what we expect]
```

One thing goes into the plan at a time, with `mktg grow move`. Settings in the payment service, the cancel page and all mails are for the owner to turn on or to say yes to.

## Did It Work?

| Count | How |
|---|---|
| Customers left | Left ÷ customers at the start of the month |
| Money left | Their monthly payments ÷ all monthly payments |
| Payments saved | Paid after all ÷ failed |
| Stayed after an offer | Still paying three months later ÷ all who took it. Not on the day itself |
| First month | New customers who did the main thing within a week |

Compare with your own months before. What is normal differs so much by price and customer that other people's averages lead you astray. With a few dozen customers one person changes the percentage: write the number of people next to it.

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| A discount for everybody who cancels | People learn to cancel, and the reason stays | One offer that fits the reason |
| Making it hard to leave | Chargebacks, bad reviews, and in many places it is against the law | Out in a minute |
| A score for sixty customers | Weeks of work for something you see in a list | Three letters every Monday |
| Threats in payment mails | The card ran out, and now they are angry too | What happened, one button, what comes next |
| Mails every week to those who left | They mark it as spam, and your other mail suffers | Two or three, with news that concerns them |

## Related Skills

- **email-sequences**: the first week, and sending these mails.
- **conversion-flow-cro**: new customers who get stuck before the first result.
- **pricing-strategy**: a smaller plan, or a price that does not fit.
- **referral-program**: customers who stay and tell others.
- **conversion-tracking**: counting who does what in the product.
