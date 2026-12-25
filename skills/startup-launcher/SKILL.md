---
name: startup-launcher
description: "Get a product listed and launched: Product Hunt, Show HN, BetaList, AppSumo, G2 and other directories. Picks the few of 56 places that suit it, writes what each form asks for, tracks what was handed in, and runs the launch day. The owner presses submit. Answers: where should we launch, and what do we write there? For who hears of it and when, see launch-strategy. For links over the months after, see off-page-seo."
category: growth
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
  - brand/competitors.md
writes:
  - marketing/launch/product-brief.md
  - marketing/launch/launch-tracker.md
  - brand/learnings.md
metadata:
  version: 1.1.0
---

# Startup Launcher

Choose the few places where the buyers of this product look, write what each one asks for, and get it to the point where the owner only presses submit. Three places done well bring more than fifty filled in the same way.

## On Activation

1. Read `marketing/launch/product-brief.md` and `marketing/launch/launch-tracker.md` if present. They hold what was done before.
2. Read `brand/voice-profile.md`, `brand/positioning.md`, `brand/audience.md` and `brand/competitors.md` if present, and the product's own site. Most of the brief is there already.
3. No plan yet for who hears of it and when? That is launch-strategy. For one Show HN post or one listing no plan is needed: go to step 3 with that place.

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

Links alone are no reason. A row of the same text on small directories does little for search, and each entry has to be kept right. Links worth having are the work of off-page-seo.

## Step 3: Look at the Live Form

The guides in `references/platforms/` cover twelve places and are from March 2026. Before you write, open the place's own page for handing in and its rules, with `firecrawl_scrape` or your own page reader. Write down which fields it has, the limits, the price and the waiting time. Where the guide says something else, the page is right. Is the page behind a sign-in? Ask the owner for a picture of the form.

## Step 4: Write for Each Place

- From the brief, and new for each place. The same paragraph everywhere reads like an advertisement on all of them.
- Count the characters. A line that is one too long is cut in the middle of a word.
- Hacker News: what it is and how it is built, in plain words, with what does not work yet. No "fastest", no "best".
- Every number and quote comes from the table in the brief. Nothing there? Say what the product does.
- A comment in the owner's name is a draft. They change it until it sounds like them.

`mktg lint copy <file> --json` finds counts and claims without a source, when `mktg` is there.

## Step 5: Execution Flow

For each place, in the order the owner agreed to:

1. Put everything into one message: the address of the form, then each field with the text for it, ready to copy, and which file goes where.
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

**Before the day.** Sign up and pay once as a stranger, on a phone. The first comment is written and the owner has changed it. They have the day free. Look at [references/platforms/producthunt.md](references/platforms/producthunt.md) or [references/platforms/hackernews.md](references/platforms/hackernews.md) for the place itself.

| | Product Hunt | Hacker News |
|---|---|---|
| Starts | 12:01 am Pacific time, planned ahead | When the owner has four free hours. No appointment |
| First | The maker's comment: why it exists, what it does, one real question | The first comment: how it works and what is missing |
| Then | People who know the product, one by one | Nothing. Tell nobody to go there |
| All day | Answer everybody, in the owner's words | Answer the hard questions first, with detail and without defending |
| Never | Ask for votes. Ask what they think | Ask for votes or for friendly comments. Both are found out and punished |
| When it stays quiet | After a few hours, spend the rest of the day on people you know by name | Let it go. A good post may be tried again later: their rules say how |

Is the launch in a few days and nothing is ready? Then in this order: the product works for a stranger, the first comment, three pictures, the people to tell. Leave the rest. Or move the day, when nobody was told yet.

**The day after:** thank whoever commented, repair what was said twice, and write the numbers into the tracker. After two weeks look which place brought people who stayed. That goes into `brand/learnings.md`, or into `mktg grow measure` when the launch is the move in the plan.

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| All 56 places | A week of forms for places without buyers, and entries nobody keeps right | Three to five, chosen by who is there |
| Asking for votes | Product Hunt and Hacker News look for it and push the post down | Tell people the day, and ask what they think |
| The same text everywhere | It fits none of them, and people there see it | One brief, a new text for each |
| A deal for one payment because money is short | Each buyer costs money for years after | The sum in `references/platforms/appsumo.md` first |
| Handing in without the owner | The account, the terms and the name are theirs | Everything ready to copy, and they press |

## Related Skills

- **launch-strategy**: who hears of it, when, and whether it is ready.
- **off-page-seo**: links and mentions over the months after.
- **social-campaign** and **email-sequences**: posts and emails around the day.
- **page-cro**: the page all of them lead to.
