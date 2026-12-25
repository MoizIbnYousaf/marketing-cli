---
name: positioning-angles
description: "Find the one thing to say that makes a buyer pick us over the others, or over doing nothing. Gives three to five different angles with proof and a first headline, recommends one, and writes brand/positioning.md. Use for: what makes us different, why should anyone pick us, why is this not selling, find our angle, our pitch in one line, value proposition. For who the buyer is, see audience-research. For price and offer, see pricing-strategy. For the finished page, see direct-response-copy."
---

# Positioning and angles

The same thing sells or does not sell depending on what it is held against. Coffee beside coffee is a matter of price. Coffee beside "tomorrow morning there is none left" is not. You find what to hold it against, and the sentence that follows from it.

They get options that are really different, one recommendation, and `brand/positioning.md`, which every page, post and ad reads.

## Start

Read `brand/positioning.md`, `audience.md`, `competitors.md`, `voice-profile.md` and `learnings.md`, whichever are there. None is needed. Missing the buyer or the rivals, ask in one message: who bought last and why, and what they would have done without you.

- **Claims.** Read `## Claims Blacklist` in `brand/landscape.md` (`mktg brand claims --json`). A blocked claim is no angle, whoever likes it. Older than 14 days or missing: say that market claims are not checked.
- **Blank form.** `mktg init` writes `brand/positioning.md` as a blank form, so a file that is there may still be empty. `mktg brand freshness --json` says `template` for it: that is a first run. Without the CLI, it is blank when every value is still a hint in an HTML comment.
- **Filled in?** Begin with what is there: what has changed since, in the market, the product or the results? Set your new options beside the old one, and keep the old one when it is still the strongest. It is replaced only on their yes.

## 1. What would they do without us?

Name the thing the buyer does today, as it really is: nothing, a spreadsheet, the supermarket, a cousin who is good with computers, a rival. One of these is the default, and the message has to beat that one. For most small businesses it is no company at all.

`brand/competitors.md` holds this when `competitive-intel` was there. Without it, read the front pages of three rivals yourself, with Firecrawl (`firecrawl_scrape`) or your own page reading, and write down each headline. What three of them say is worth nothing to us.

## 2. What do we have that this does not?

List facts: how it is made, what is left out, who does it, how fast, what is guaranteed. Then ask "so what?" of each until it is something the buyer would tell a friend.

> We roast on order. So what? It was roasted yesterday. So what? **The first cup tastes like the one in the shop.**

The best ones look ordinary to the owner. Ask what they do that others in the trade find too much trouble.

## 3. What can we prove?

A line we cannot keep costs more than a dull one. For each fact, find what stands behind it: how the work is done, data only we have, a place only we reach, customers who said so, a number with a date.

Nothing behind it? Then it is an idea to test. You may show it as one, and it never becomes a claim.

## 4. Write the angles

**Trigger:** "why should anyone pick us", "what makes us different", "why should anyone buy from us", "why us and not the big shop"

Three to five, each from another starting point. Five wordings of one idea are one angle. [Nine ways in, and when each works](references/angle-lenses.md): read it before you write.

Then try to break each one, and drop or repair what fails:

| Test | It fails when |
|---|---|
| Swap | You can put a rival's name in it and it is still true |
| Opposite | Nobody would ever claim the opposite. "We care about quality" says nothing |
| Proof | You cannot name what shows it, from step 3 |
| Mouth | A customer would never say it to a friend in these words |
| Next line | You cannot write the first two sentences of the page |
| Buyer | It pleases the owner or the trade, and the buyer never asked |

## 5. Show them

For each angle: a name of two or three words, the sentence, the headline it would become, why this buyer moves on it, what proves it, and when it would be wrong. Keep each to five lines. The recommended one is first, with the reason in one sentence.

> **1. The empty tin** (I would take this one)
> For people who drink coffee every morning and only think of it when it is gone: beans that arrive two days before you run out.
> Headline: "You will not run out again."
> Why: every review we read tells of the morning without coffee. No rival speaks of it.
> Proof: the delivery is worked out from how much they drink. Wrong when: they buy for the taste, and like to choose each time.

Ask one question: which one, or what from which? If nobody can answer, save your recommendation as a guess and say so.

## 6. Write `brand/positioning.md`

```markdown
# Positioning & Angles

## Core Positioning
- **Name:** <Harbor Coffee> (from: <where>)
- **One line:** <what it is and for whom, as you would say it to a neighbour> (from: <where>)
- **Category:** <what a buyer calls this kind of thing> (from: <where>)
- **For:** <the buyer, on the day they need it> (from: <where>)
- **Unlike:** <what they do today, from step 1> (from: <where>)
- **We:** <the chosen angle, in one sentence> (from: <who agreed, and when>)

## Proof Points
- <one fact> (from: <page, file or person>, <day>)

## Angles
1. **<The empty tin>:** "<headline>" Chosen <YYYY-MM-DD>
2. **<Name>:** "<headline>" Not now: <why>

## Anti-Positioning
- Not for <whom>: <why they are better served elsewhere>

## Concrete Differentiators
- <something a stranger could check, with a measure> (from: <where>, <day>)

## Brand Values
| Value | Behavior / Standard | Cost We Pay (What We Give Up) | Proof / Evidence |
|---|---|---|---|
```

- **Keep the labels as they are.** `Name`, `One line` and `For` stand on the Brand page in Studio, with the source behind them.
- **`Proof Points` is what copy may say.** Only facts, one on each line. The set-up checks the numbers in a post against this list, and a line marked `(guess: ...)` does not count. Nothing proven yet? Write that, and no number.
- Three to seven lines under `Anti-Positioning`, three to five under `Concrete Differentiators`.
- A value belongs there when it costs something: what they turn down for it. None like that? Leave the table empty.

## Check

```bash
mktg lint copy brand/positioning.md --json
```

It finds blocked claims, numbers without a source and empty words. Then read `One line` to yourself as a stranger: do you know what it is, for whom, and why not the other thing?

Hand back to `/cmo` with the chosen line, for whom it is and what proves it. That is what the plan asks for before anything is made. Next comes the page or the first post: `direct-response-copy`, `social-campaign` or `creative` for ads. Save what you learned with `mktg brand append-learning`, above all when they chose another one than you did, and why.

## When it does not sell

The angle is one of three possible reasons. Look first: do enough of the right people see it? Do they understand it and find it too dear? Few visitors is no question of positioning, and a price nobody pays belongs to `pricing-strategy`. Say which one it is before you rewrite their message.

## Anti-Patterns

- **Say "the only one" because you know no other.** Look for one first. `landscape-scan` does this properly.
- **Give an ordinary step a grand name.** Explain the step. That is what people believe.
- **Mix three angles into one line.** Each one gets weaker. Keep the others for later tests.
- **Choose for them in silence.** It is their name on it. They choose, you say what you would take.
