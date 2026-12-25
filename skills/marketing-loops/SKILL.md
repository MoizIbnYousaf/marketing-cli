---
name: marketing-loops
description: "Set up marketing work that repeats by itself, daily, weekly or when something happens: one ready message a week for an owner with no time, or a watch on search, ads, churn and outbound that speaks up only when something is wrong. Answers: should this run on a schedule or by hand, and how often? For one-off marketing ideas or campaigns, see cmo. For writing down the job itself, see create-skill."
metadata:
  version: 1.11.0
---

# Marketing Loops

A loop is a marketing job that comes back by itself. `/cmo` says what to try once. A loop does what would otherwise be forgotten.

There are two kinds, and they succeed in opposite ways.

| | A steady job | A watch |
|---|---|---|
| People say | "I have no time for marketing", "something every week" | "tell me when", "keep an eye on" |
| Each time | One finished piece is ready: a message, a post | It looks, and mostly finds nothing to do |
| It has failed when | A week comes and nothing is there | It acts on noise, or nobody reads it |
| Begin with | `references/weekly-message.md`: a tested program and page, for one message a week and for customers whose turn it is again | `references/loop-catalog.md`: 61 loops for search, ads, partners, outbound, first use, staying, income and recommendations |

Somebody who works alone and has few numbers to watch needs the steady job.

## Start

1. Read `brand/positioning.md`, `audience.md`, `voice-profile.md`, `stack.md` and `learnings.md` when they exist, and `mktg status --json` for what is running already.
2. **What should it protect or grow?** One thing: customers through people they know, places in search, the price of an ad customer, customers who stay.
3. **Which country, and is there room for more customers?** Dates, money and the law on advertising mail hang on it. Nobody there to ask? Write what is true everywhere, and list what you assumed.
4. **A steady job:** follow `references/weekly-message.md`. Posts instead of messages: `social-campaign` writes them ahead. **A watch:** take the closest loop and fill in the nine parts below.
5. **Agree** what it does alone and what waits for a yes. `references/loop-guardrails.md` has both lists, the spending limits and the rules on mail and reviews.
6. **Run its whole life by hand** before you promise anything (see Check). Then put it on a schedule.

More than one? `references/loop-orchestration.md` has the order: first that numbers arrive at all, then the weekly look, then one more.

## When NOT to loop

**Trigger:** "is this worth automating"

- **The work is a decision.** What we stand for, a new campaign, a new look: a person decides that once.
- **It would publish or spend alone.** Drafts are fine. Posting, sending and moving a budget wait for a yes, until the person allows exactly that, with a limit.
- **Too little happens to watch.** With 40 visitors a week, a weekly look at the signup rate is a guess.
- **Nobody would act on it.** A report without a reader teaches everybody to skip it.

## How often

A steady job keeps a pace the owner can hold, mostly weekly. A watch looks as often as things change.

| What | Look | Because |
|---|---|---|
| Places in search, links | weekly | they move slowly, days are noise |
| Tired ads, the price of a customer | every 2 to 3 days | ad systems need days to settle |
| New users who get going | weekly | it takes enough of them to mean anything |
| Customers about to leave | daily, or when it happens | there are only days to do something |
| Old pages that lose readers | monthly | it happens slowly |
| What competitors change | weekly | it is rare, and it matters |
| People who mention you | daily | an answer after three days is late |

## The nine parts of a watch

| Part | What to write |
|---|---|
| **Check cadence** | How often it looks |
| **Acts when** | What must be true before it does anything |
| **Purpose** | The one thing it should move |
| **Skills used** | Which skills do the work each time |
| **Loop body** | The steps, in order |
| **Self-check** | How it knows this is real: a season, a holiday and a broken counter look the same. A quiet time covers every message, or name the one that still comes |
| **State / idempotency** | When it last ran, whom it wrote to, how long it leaves them alone. `references/loop-state.md` has where and how |
| **Stop / bail-out** | When it skips, when it asks a person, and what happens after an error |
| **Output** | Where the result goes: a file, a draft, a message |

Looking and acting are two things: a daily look at customers about to leave writes only when one is new and heard nothing from you lately. Nothing fits? `references/loop-template.md` has an empty form with an example.

## Scheduling a loop

**Trigger:** "do this every week by itself", "check this every day", "run this on a schedule"

- **Your agent app has a scheduler:** use that one (in Claude Code a scheduled task, or `/loop` within a session). The owner only says "switch it on".
- **Another agent:** cron starts it with a prompt, for example `0 9 * * 1` for Mondays at nine.
- **By hand:** a calendar reminder, or "every Monday, ask for this".

**What the schedule starts must also work alone.** Put into the prompt what to read first, what it may do, where the result goes and when it stays quiet. A question nobody answers ends the run, so it writes the question into its report and goes on.

**Say what it needs before they rely on it:** the computer on, the app open, a program installed. Check that yourself.

Do not build again what exists: planned posts leave through `mktg outbox` once its timer is on (`mktg outbox timer on` on macOS via `launchd`; on Linux, schedule `mktg outbox run --timer --json` every minute via `cron` or a `systemd --user` timer). The weekly looks at search and at the AI engines (`mktg studio do seo.weekly` and `aeo.weekly`) run while Studio is open. Each asks for the person's yes, and you pass it on. With Studio closed, schedule `mktg aeo ask --due --confirm --json`: it asks only when that switch is on and a week has passed.

## A whole channel

- **Search:** `references/seo-operator.md` puts the search loops into one plan, with one memory and a report of one page a week.
- **Writing to companies that do not know you:** `references/outbound-operator.md` works through the table of `mktg leads`. The person sends every message.

## Check

- **Every week of its life,** with as many names or numbers as this owner has: is something there, does anything repeat, when does it run out? Promise that and no more.
- Run it twice in a row: the second run changes nothing.
- **Count a watch's wrong messages** on numbers where nothing happened: false good news as well as false trouble.
- **One result has arrived** where the person reads it, by the road it takes each time. An agent app's scheduler shows it without a mail to build. Cannot switch it on here? Say first that nothing arrives yet, and why.
- They know how to switch it off, what it never does alone and what it may spend.

Hand back to `/cmo` with the loop, its next run and the day you look whether it was worth it. Did it move nothing by then? Show the person the numbers and propose to end it. It does not end itself.

## Anti-Patterns

- **It runs dry unseen.** Say from the start how long it lasts, and make more before that day.
- **Ten loops at once, or everything daily.** Start with one and see that it earns its place.
- **Promising that marketing now runs by itself.** It prepares, people decide.

## Related Skills

- **create-skill**: the job itself is not written down yet. Make the skill first, then put it on a schedule.
- **conversion-tracking** and **attribution**: the numbers most watches read.
- **reverse-engineer-marketing**: what others do, and the loop that keeps such a move going.
- The work inside a loop belongs to its own skill: `ads`, `seo-audit`, `email-sequences`, `social-campaign`, `churn-prevention`, `pricing-strategy`, `referral-program`, `lead-generation`.

## Attribution

Adapted from `skills/marketing-loops` in [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT, Copyright (c) 2025 Corey Haines). See `THIRD_PARTY_NOTICES.md`.
