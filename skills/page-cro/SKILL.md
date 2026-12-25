---
name: page-cro
description: "Find out why people visit a page and leave without buying, booking or calling, and fix it: homepage, pricing page, product page, landing page, a form or a popup. Looks at it on a phone as a stranger would, picks the one fix that matters most, and writes the new words ready to use. For steps in a row such as signup or checkout, see conversion-flow-cro. For proof that a change worked, see ab-testing."
allowed-tools: []
---

# Fix a page that loses visitors

You get one page. You give back what stops people on it, and the first change, finished. Any page has thirty faults. The owner needs the one that costs the most, so most of this job is choosing.

## On Activation

1. Read `brand/audience.md` (who comes, what worries them), `brand/positioning.md` (the promise and its proof) and `brand/voice-profile.md` when they exist. Without them, take it from the page and say so.
2. Came here from `mktg run page-cro --with-context --json`? Its `brief` holds the agreed message and the limits. Those win over this page.
3. Settle one thing first: **what should a visitor do here?** Buy, book, call, write, sign up, come by. One action per page. Read it from the page or the goal in `mktg grow --json`. Ask only when both leave it open.

## Workflow

### Step 1: Capture the Page

Take the first that works:

1. The page is in this project: run it and open it.
2. A public address: `firecrawl_scrape` (no key needed) for the text, or the host's own page reading.
3. Behind a login: ask for screenshots or the HTML.

A description alone is not enough: ask for the page.

**Look at it at phone width before you judge it.** When a browser is available, open it at 390px wide and take a screenshot of the first screen and of the whole page, then do the same at desktop width. Note what a visitor sees before scrolling, and what is cut off, overlaps or scrolls sideways.

When no browser is available, say so at the top: "Not checked at phone width: no browser available. Layout points come from the HTML." Ask for a phone screenshot, and do not judge the layout as if you had seen it.

Then get two facts that the page cannot tell you:

- **Where do they come from?** The words of the advert, search result, post or friend that sent them. When the headline does not answer them, the visitor thinks they clicked wrong. That can be the whole fault, and the page alone does not show it.
- **How many come, and how many act?** `mktg tool plausible` or `mktg tool ga4`, their own counter, or their memory. "2 of 14" is an answer. With hardly any visitors the page is not what holds them back: say so, and hand back to `/cmo`.

### Step 2: Run the Audit

**Trigger:** "visitors leave our page", "people visit but do not buy", "the homepage does not convince anyone", "what should change on this page", "our homepage is boring", "the website brings no calls", "the phone never rings"

Go through the page once as the person who just arrived, in this order, and mark every place where they would leave.

| Ask as the visitor | It fails when |
|---|---|
| Does it work? | A link, button, form or picture is broken, it is slow on a phone, a banner covers it |
| Am I in the right place? | After five seconds a stranger cannot say what this is and whom it is for |
| What do I do? | The action is not on the first screen, there are several of the same weight, or the button does not say what happens next |
| What does it cost me? | Price, time, place or conditions are missing, or found only at the end |
| Why should I believe it? | Claims without a name, number, picture or link. Praise from nobody |
| What about my worry? | The question buyers always ask is not answered. Take it from `brand/audience.md`, reviews and their mail |
| Is the form worth it? | It asks for something they do not need yet, or hides a mistake until the end |

Quote the exact words of the page for each fault. Say what works too, so that nobody "improves" it.

#### Above-the-Fold Checklist

On the first screen of a phone, without scrolling: what it is and for whom, the action, one reason to believe it, and a picture of the real thing. A clear plain headline beats a clever one.

#### Forms and popups

**Trigger:** "nobody fills in the form"

- Ask only for what the next step needs. Everything else can wait until they have answered once.
- Label above the field, the right keyboard on a phone, autofill on, the mistake named beside the field.
- Say what happens after sending, and how soon.
- A popup comes after they have read something, closes with a thumb, and stays closed. On arrival it stands before what they came for.

### Step 3: Choose

Take at most three. A later repair does nothing until the earlier one is made, so this is the order:

broken → wrong people or wrong promise → unclear → no way to act → not believed → worry not answered → slow to use → prettier

Between equals, take what most visitors meet and what can be changed today. The rest is one line: "seen, and left for later".

### Step 4: Write the change

For each of the three:

```markdown
### <what is wrong, in a few plain words>

**Now:** > <the exact words or layout>
**Change to:** > <the finished words or layout, in their voice>
**Why:** <what it does for the visitor>
**Evidence:** [the phone screenshot, their numbers, a buyer's own words, a recording. "None yet" when there is none]
**Measure:** [the one count to watch, what it is today, where to read it, and when to look]
```

- Use only proof they really have. With none, describe what the product does, or tell them which customer to ask and for what.
- Check the words with `mktg lint copy <file> --json`. `node scripts/screen-counts.mjs before.txt after.txt`, in this skill's folder, counts the words of a screen and names empty words and weak button labels.

### Step 5: Put it in, and see

- In this project: make the first change, look at it again at 390px and desktop, click the action through to the end without sending real data, and show both pictures, before and after.
- In a site builder: give the words in the order of the page, ready to paste.
- Nothing goes live before the owner has seen it and said yes.
- Change one thing at a time on a page everybody passes, or nobody knows what helped.
- Not in the plan yet? `mktg grow propose --input` saves it: source `results`, stage `act`, its proof and its sign. Begun as a gap in the Notebook? End with `mktg notebook done page --input '{"what":"<what is there now>"}'`.

## Pages that need something more

| Page | Also look for |
|---|---|
| Homepage | Several kinds of visitor: one clear road for the main one, and a visible second one |
| Pricing | What is in each plan in the buyer's words, which one is for whom, what happens at the end of a trial, the full price |
| Product in a shop | Real photos, size and fit, delivery time and cost, returns, reviews with their bad ones |
| Local business | Phone number that dials, address, hours, area served, prices or "from", photos of the real place |
| Article | The next step fits what they just read. Judge it as an article |

## Anti-Patterns

- **Promising a lift** ("+20% signups"): nobody has measured it on this page, so the number is invented and comes back as a promise. Outside figures and how far they carry are in [references/cro-benchmarks.md](references/cro-benchmarks.md).
- **A score out of 100:** the next reader gives another one, and nobody can act on it.
- **Inventing proof:** made-up customers, counts, badges or a false "only 2 left" break trust and, in many places, the law.
- **A new design as the answer:** it changes everything at once, and the fault is usually in the words.
- **Judging from the HTML or a wide screen alone:** order, cut-off text and a hidden button show only on a phone.

## Related Skills

- **conversion-flow-cro**: the loss is between steps, after this page.
- **positioning-angles**: the page is clear and the promise itself is weak. **direct-response-copy**: a whole page to write.
- **conversion-tracking**: the action is not counted. **ab-testing**: enough visitors for a split test.
- **marketing-psychology**: the page is clear, and people still hesitate. **ads**: more strangers, once the page sells.
