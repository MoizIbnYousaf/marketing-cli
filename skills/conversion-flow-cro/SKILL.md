---
name: conversion-flow-cro
description: "Find the step where people give up between starting and finishing: signup, checkout, booking, onboarding, trial to paid, upgrade. Counts how many reach each step, walks the way on a phone, and rewrites or removes the one that loses the most. For one page that people leave, see page-cro. For customers who cancel, see churn-prevention. For testing two versions, see ab-testing."
allowed-tools: []
---

# Fix the steps where people give up

Somebody started: they put something in the cart, typed an email, opened the trial. Between there and done, some of them leave. Find the one step that loses the most by counting, learn why, and fix that step.

## On Activation

1. Read `brand/audience.md`, `brand/positioning.md` and `brand/voice-profile.md` when they exist. Without them, go by the screens themselves.
2. Came here from `mktg run conversion-flow-cro --with-context --json`? Its `brief` holds the agreed message and the limits. Those win over this page.
3. Settle where it starts and what counts as finished: the paid order, the booked class, the first useful result. "Signed up" is seldom the end. An account nobody uses is not a customer.

## Workflow

### Step 1: Map the Current Flow

Take the best source you have: the code of the flow (routes, forms, validation, mails), the live site, screenshots or a recording, and last a description.

**Walk it yourself**, at 390px wide first, then on a desktop. Use invented data. Stop before anything real happens: a payment, a booking in someone's calendar, an account on a live service. For those ask for the test mode, or for a yes to one test order. When you could not walk a step, write "not seen" beside it.

Write one row per screen, and count waiting for a mail or a code as a step of its own:

| Step | What they must do | What they get for it | Reached | Went on |
|---|---|---|---|---|
| Cart | Check, press "Checkout" | sees the total without delivery | 210 | 140 |
| Address | 9 fields and an account | delivery cost appears | 140 | 61 |
| Payment | Card | | 61 | 48 |

### Step 2: Identify Drop-Off Points

**Trigger:** "people drop out during signup", "people start but do not finish", "nobody finishes the form", "nobody finishes the booking"

Fill the last two columns first. Look in the shop's own checkout report, `mktg tool plausible` or `mktg tool ga4`, the database (accounts made, first project made, paid), or the payment provider. The same days for every step, people and not page views.

- The step that loses the most **people** comes first, not the one with the ugliest screen. Above, the address loses 79 and payment 13.
- Few people? Under about 30 at a step, read each case: the orders that stopped, the last thing each person did, and ask three of them. "What made you stop?" beats any table.
- Nothing is counted? Say so, and make counting these steps the first change. Meanwhile go by what you saw on the walk, and call it a guess.
- Look at phone and desktop apart when there are enough people. A step that fails only on a phone is a fault, not a matter of persuasion.

Then find the reason at that step, in this order: it breaks (test the wrong inputs, the back button, a declined card, autofill), it asks too much, it shows something unwelcome (a cost, a rule, a wait), it is not clear why it is asked, it is asked too soon.

### Step 3: Apply Friction Reduction

Try the first that fits. Each one down the list is weaker.

1. **Repair** what fails.
2. **Take the step out.** Is this needed before they get what they came for? A company size, a password, a phone number usually is not.
3. **Move it later,** after the first thing of value, when the reason is plain.
4. **Do it for them:** a sensible default, autofill, an example already filled in, an import.
5. **Tell the truth earlier:** the full price, delivery, the time it takes, whether a card is needed.
6. **Say why,** beside the field: "Your number, so the driver can call you."
7. **Rewrite** the heading and the button so that they name what comes next. "Pay $24" beats "Continue".

Keep what the law or safety needs (consent, age, identity, a confirmed address). Make it shorter or clearer, and never remove it. When you do not know why a step is there, ask before you take it out.

### Step 4: Redesign Each Step

Write out only the step you change, and any screen that changes because of it:

```markdown
### <step>: <what is wrong>

**Now:** <heading, fields, button, as they are>
**Change to:** <heading, fields, button, error messages, finished>
**Gone or moved:** <what, and to where>
**Evidence:** [the counts, the screenshot, the person who said it. "None yet" when there is none]
**Measure:** [people who go on from this step, today's count, where to read it, and when to look]
```

Check the words with `mktg lint copy <file> --json`.

### Step 5: Put it in, and see

- In this project: change the step, walk the whole way again on both widths, wrong inputs included, and show before and after. On a hosted shop or form: say which setting to change, and give the words.
- A checkout or signup is where money and accounts live. It goes live only after the owner has seen it and said yes.
- Compare the same number of days before and after, for this step and for the finish. An easier step can send people on who stop one screen later.
- A split test needs many people: **ab-testing** says in a minute whether you have them.
- Not in the plan yet? `mktg grow propose --input` saves it: source `results`, stage `buy`, its proof and its sign.

## What each kind needs

### Signup Flow

They came to use the thing. One field or one tap ("Continue with Google"), then the product. A mail to confirm can wait until something depends on it. No password where a mailed link will do, as long as the mail comes within seconds.

### Onboarding Flow

**Trigger:** "new users get lost after signing in"

Name the first moment at which it was worth it: the first invoice sent, the first class booked. Count how many people get there, and cut everything before it. Start them with an example or their own data. A tour of the features is not a start, and an empty screen is where people leave. Whoever stops halfway gets one mail that leads back to that very step (**email-sequences**).

### Trial-to-Paid Flow

**Trigger:** "trial users do not pay", "people start a trial and never come back"

First split them: those who never reached that first moment, and those who did and still did not pay. The first is onboarding. The second is price, trust or timing: ask them. Ask for money when they meet a limit they care about, show what they made so far, and say what happens to it when the trial ends.

### Checkout Flow

**Trigger:** "people leave at checkout"

The full price before the first form. Buying as a guest. The ways to pay that people there use. Delivery time, returns and a way to reach a person beside the button. What shoppers name as their reason for leaving, measured across shops, is in [references/flow-benchmarks.md](references/flow-benchmarks.md).

## Anti-Patterns

- **Invented company:** "12,000 teams finished this step today" when nobody counted. It is a lie at the moment they decide to trust you.
- **False hurry:** countdowns that start again, "only 2 left". A real end date is fine, said once.
- **Hiding the bad news** (delivery, renewal, a card for a "free" trial): they find it one step later, and then they leave angry.
- **Making it hard to leave or to say no:** it lowers the count of today and the trust of tomorrow, and in many places it is against the law.
- **Promising a lift:** nobody has measured this change here. Name the evidence and the count to watch.
- **More signups as the goal:** easier entry for people who never use it moves the loss, and hides it.

## Related Skills

- **page-cro**: they leave before they start. **pricing-strategy**: they reach the price and stop there.
- **conversion-tracking**: the steps are not counted. **churn-prevention**: they paid, and leave later.
