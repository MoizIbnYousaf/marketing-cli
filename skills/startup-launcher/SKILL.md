---
name: startup-launcher
description: "Plan product launches (tiering, readiness stop-ship gates, owned/rented/borrowed channels, quiet-launch fallback) and execute Product Hunt, Show HN, and directory submissions. For ongoing backlinks, see off-page-seo."
category: growth
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
  - brand/competitors.md
  - brand/learnings.md
writes:
  - marketing/launch/plan.md
  - marketing/launch/checklist.md
  - marketing/launch/product-brief.md
  - marketing/launch/launch-tracker.md
  - brand/learnings.md
metadata:
  version: 1.2.0
---

# Startup Launcher

Choose the few places where the buyers of this product look, write what each one asks for, and get it to the point where the owner only presses submit. Three places done well bring more than fifty filled in the same way.

## On Activation

1. Read `marketing/launch/plan.md`, `marketing/launch/product-brief.md`, and `marketing/launch/launch-tracker.md` if present. They hold what was planned and submitted before.
2. Read `brand/voice-profile.md`, `brand/positioning.md`, `brand/audience.md`, `brand/competitors.md`, and `brand/learnings.md` if present, plus `mktg grow --json` (goal, owner hours/week, exclusions) and the product's own site.
3. **Need a launch plan (tiering, readiness check, channels, timeline)?** Start at Step 0 below. **Only need one Show HN post or directory listing with the strategy already settled?** Go straight to Step 1 or Step 3. (For a single one-page decision brief to share with a team, see `cmo`.)

## Step 0: Launch Strategy, Tiering & Readiness Gate

**Trigger:** "how should we launch this", "create a launch plan", "is this worth announcing", "go to market"

### 1. Classify the launch (and whether to announce at all)

| Launch tier | How you know | Do |
|---|---|---|
| New product, no audience | No list, no following, first launch | Direct conversations + one Borrowed channel, all leading to one email list |
| New product, existing audience | A list or following that replies | Tell them first, then ask them to share |
| Big new feature | Customers can do something new they asked for or left over | Two weeks: customers who asked first, then discovery channels |
| Small update | Fix, minor setting, polish | One line in the changelog + email to whoever asked. No launch plan (bundle small updates monthly) |

### 2. Stop-ship readiness gate

Check before fixing a launch date. Any **no** moves the date or drops this to a quiet release to a few people:
- A stranger who never saw the product completed the core task unassisted while you watched.
- Signup and payment work end-to-end on a phone with a real address.
- The primary outcome metric is tracked (`conversion-tracking`).
- There is real proof (a consented customer quote, measured result, or live product demo); otherwise state honestly that it is new (never write "loved by hundreds").
- The live site and the launch drafts say the same offer. Write `brand/product-truth.md` and run `mktg brand truth check --json`: without the file it says which headings it reads. A pricing page that still says the old beta, or a draft that still asks people to join a closed waitlist, moves the date.

### 3. Channels (Owned, Rented, Borrowed) & Five Launch Steps

Every rented or borrowed touch must lead into an **owned** channel (email list or customers), or the launch dies the next day.

| Audience size | Channel focus | Why |
|---|---|---|
| `< 1,000` | Direct outreach + 1 Borrowed channel (community, newsletter, or partner your buyers already follow) -> 1 email list | Launching across 6 empty owned/rented channels reaches nobody and splits reply time |
| `1K - 10K` | Owned list first, then 1 Rented channel (X, LinkedIn, marketplace) | Activate warm readers before adding reach |
| `10K+` | Owned + Rented + Borrowed (partners, press) | Layer reach on a proven funnel |

Find borrowed channels by checking what customers read (`firecrawl_search` / web search) and naming 3 concrete targets with operator and reader benefit (owner sends personal pitches). Progress through the **five launch stages** in order, skipping a stage only if its exit gate is already met: **(1) Friends** (5 to 10 watch-along sessions -> works unassisted), **(2) First strangers** (1-field waitlist, manual invites -> someone returns unprompted), **(3) Early access** (small paid cohorts -> someone pays and top bug stops), **(4) Launch day** (coordinated release), **(5) Week after** (replies, fixes, follow-up message, measure vs goal).

Write `marketing/launch/plan.md` (For, It says, Proof, What counts, We assume, named Channels with audience size/day/sender, Days schedule fitting owner hours including reply time, and "If it stays quiet" trigger) and a pruned `marketing/launch/checklist.md` using [references/launch-timeline.md](references/launch-timeline.md) and [references/launch-checklist.md](references/launch-checklist.md). After owner approval, record the move in `mktg grow move`; every public post, email, or listing still gets its own approval.

## Step 1: The Brief

Fill [references/templates/product-brief.md](references/templates/product-brief.md) into `marketing/launch/product-brief.md` from what you read. Then ask in one message only for what is missing. These decide the most: who pays for it, whether a stranger can use it today, whether it is open source, and what may be spent.

Can nobody use it yet? Then BetaList and a page with an email field. The other places give you one first look, and it should not meet a broken product.

## Step 2: Choose the Places

**Trigger:** "where can we launch", "where can we list our app"

[references/platform-matrix.md](references/platform-matrix.md) lists 56 places, and first which ones suit what you sell. Take three to five:

1. **Do the buyers look there?** Not the makers of other software, unless they buy it. A program for dentists has nothing to do on Product Hunt.
2. **Can the owner be there on the day?** Product Hunt and Hacker News need a whole day of answers. One of them a week at most.
3. **What does it need that you do not have?** Reviews for G2 and Capterra, a working demo without sign-up for Hacker News, a deal you can afford for AppSumo.

Show the owner the choice in a small table: place, who is there, what it costs, how long it takes them. Add the two or three you left out that they will ask about, with the reason. Go on with their yes. More places later, when one of these brought people who stayed.

For a Reddit or Hacker News launch, run `mktg community list --for <category> --json` and then `mktg community check <draft> --to <community> --at <utc time> --json`. It knows seven places: r/MacOS, r/unixporn, r/mac, r/macsetups, r/commandline, r/MacApps and Hacker News. Their rules, with source and date, are in [references/community-rules.md](references/community-rules.md), and a live page wins when it disagrees. For every other community, such as r/SaaS, read its own rules before you write: the same file says what to look for.

Links alone are no reason. A row of the same text on small directories does little for search, and each entry has to be kept right. Links worth having are the work of off-page-seo.

## Step 3: Look at the Live Form

The guides in `references/platforms/` cover twelve places and are from March 2026. Before you write, open the place's own page for handing in and its rules, with `firecrawl_scrape` or your own page reader. Write down which fields it has, the limits, the price and the waiting time. Where the guide says something else, the page is right. Is the page behind a sign-in? Ask the owner for a picture of the form.

## Step 4: Write for Each Place

- From the brief, and new for each place. The same paragraph everywhere reads like an advertisement on all of them.
- Count the characters. A line that is one too long is cut in the middle of a word.
- **Hacker News: the owner writes every word, title and comments too.** Its [rules](https://news.ycombinator.com/newsguidelines.html) refuse text that an AI wrote or edited. Give them the facts and the questions from [hackernews.md](references/platforms/hackernews.md), not a draft, and do not polish what they wrote. What it is and how it is built, in plain words, with what does not work yet. No "fastest", no "best".
- Every number and quote comes from the table in the brief. Nothing there? Say what the product does.
- Elsewhere, a comment in the owner's name is a draft. They change it until it sounds like them.

`mktg lint copy <file> --json` finds counts and claims without a source, when `mktg` is there. For Reddit and Show HN, `mktg community check` finds a wrong posting window, a missing developer disclosure, a link-only post, and an account that is too new. Did an AI write any of it? Add `--ai-written`: where that is banned, the check then fails instead of only warning.

## Step 5: Execution Flow

For each place, in the order the owner agreed to:

1. Put everything into one message: the address of the form, then each field with the text for it, ready to copy, and which file goes where. For Hacker News: the address, the link to hand in, the facts and the questions.
2. The owner signs in, accepts the terms, pays if it costs something, and presses submit. You do none of these for them.
3. They say it is in: write the day and the link into the tracker.
4. It is live: open the page yourself and read it. Wrong picture, wrong price, broken link? Tell them what to change.

```
Uneed, about 10 minutes. The free queue takes some weeks.
1. Open [address] and sign in.
2. Name: Harbor Notes
   Line (52 of 60): Meeting notes that write the follow-up email for you
   Picture: marketing/launch/shot-1.png
3. Press Submit and tell me. I check the page when it is live.
```

## Step 6: The Tracker

Keep `marketing/launch/launch-tracker.md` from [references/templates/launch-tracker.md](references/templates/launch-tracker.md), with only the places you chose. Refused? Write down why, repair that, and hand it in once more. Refused twice, let it go.

## Step 7: Pictures and Files

[references/templates/asset-checklist.md](references/templates/asset-checklist.md) has the sizes. Three things cover nearly all places: a square logo, three pictures of the product at work, and the picture for shared links.

## Step 8: Launch Day Operations

**Trigger:** "what to do on launch day", "we launch this week"

**Before the day.** Sign up and pay once as a stranger, on a phone. The first comment is ready: on Product Hunt the owner has changed your draft, on Hacker News they have written it alone. They have the day free. Look at [references/platforms/producthunt.md](references/platforms/producthunt.md) or [references/platforms/hackernews.md](references/platforms/hackernews.md) for the place itself.

| | Product Hunt | Hacker News |
|---|---|---|
| Starts | 12:01 am Pacific time, planned ahead | When the owner has four free hours. No appointment |
| First | The maker's comment, filled in with the form: why it exists, what it does, one real question | The first comment, in the owner's own words: how it works and what is missing |
| Then | People who know the product, one by one | Nothing. Tell nobody to go there |
| All day | Answer everybody, in the owner's words | Answer the hard questions first, with detail and without defending |
| Never | Ask for votes. Ask what they think | Ask for votes or for friendly comments. Both are found out and punished |
| When it stays quiet | After a few hours, spend the rest of the day on people you know by name | Let it go. A good post may be tried again later: their rules say how |

Is the launch in a few days and nothing is ready? Then in this order: the product works for a stranger, the first comment, three pictures, the people to tell. Leave the rest. Or move the day, when nobody was told yet.

**The day after:** thank whoever commented, repair what was said twice, and write the numbers into the tracker. After two weeks look which place brought people who stayed. That goes into `brand/learnings.md`, or into `mktg grow measure` when the launch is the move in the plan.

### When It Stays Quiet (Diagnostic & Fallback)

Below ~100 visitors, none of the patterns below is a reliable finding: say so before over-reacting.

| What you see | Most likely cause | Immediate fallback |
|---|---|---|
| Few visitors | Channels did not carry it | Send 20 personal outreach messages by hand before posting again |
| Visitors, no sign-ups | Page unclear or mismatched to audience | Run a 5-second comprehension check with a stranger and rewrite the first screen |
| Sign-ups, no usage | First step is too heavy | Call 3 sign-ups and walk them through step one live |
| Usage, no payment | Free tier is enough or price surprises them | Ask what they would miss if the product vanished tomorrow |

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| Six channels at `<1K` audience | Splits reply time across empty channels | Direct outreach + one borrowed channel into an email list |
| Full launch plan for a small update | Wastes a week and trains buyers to ignore your news | Changelog line + email to those who asked |
| Fixing a launch date before a stranger tries it | First visitors hit friction and never return | Watch one stranger complete the core task first |
| All 56 places | A week of forms for places without buyers, and entries nobody keeps right | Three to five, chosen by who is there |
| Asking for votes | Product Hunt and Hacker News look for it and push the post down | Tell people the day, and ask what they think |
| The same text everywhere | It fits none of them, and people there see it | One brief, a new text for each |
| A deal for one payment because money is short | Each buyer costs money for years after | The sum in `references/platforms/appsumo.md` first |
| Handing in without the owner | The account, the terms and the name are theirs | Everything ready to copy, and they press |

## Related Skills

- **cmo**: one-page launch/executive/rollout briefs (`rules/marketing-brief.md`) and the growth loop.
- **conversion-tracking**: wire the primary launch metric before launch day.
- **off-page-seo**: links and mentions over the months after.
- **social-campaign** and **email-sequences**: posts and emails around the day.
- **page-cro**: the page all of them lead to.
- **seo-content**: week-after comparison and alternatives pages.
- **referral-program**: once first customers are happy, turn them into referrals.
