---
name: marketing-psychology
description: "Find out why people read, nod and still do not act, and change the two or three things that hold them back: doubt, effort, fear of a mistake, no reason to do it now. Uses what is known about how people decide, and only where it stays honest. Answers: what stops them here, and what would make it easier? For rewriting the whole text, see direct-response-copy. For how a page is built, see page-cro."
category: knowledge
layer: foundation
tier: nice-to-have
reads:
  - brand/positioning.md
  - brand/audience.md
  - brand/voice-profile.md
writes: []
depends-on: []
allowed-tools: []
---

# Marketing Psychology

Somebody wanted it and did not do it. Between the two stands something small and human: a doubt, too much work, the fear of choosing wrong. You find which one it is on this page, in this email or at this price, and take it away. You do not add tricks on top.

Use it on something that exists: a page, an email, a price list, a sign-up, an offer. Nothing written yet? Then `direct-response-copy` comes first.

## On Activation

`mktg run marketing-psychology --with-context --json` gives who they are, what we say and how we sound. Then get the thing itself: read the page with `firecrawl_scrape` or the app's own page reader, look at a picture of it on a phone, open the file. Ask one question when nobody told you: **what should they do here, and what do they do instead?** Real answers beat every theory, so look for them first: questions people send, reasons they gave for leaving, where they stop in the numbers.

## 1. Find what stops them

**Trigger:** "people like it and still do not buy", "why do they hesitate"

Go through it once as the reader, from the first line to the last step. Name the one place where you would stop, then look at what fits:

| They think | What is going on | What helps |
|---|---|---|
| "Is this for me?" | They cannot see themselves in it | Name who it is for, in their words, with an example like them |
| "Is that true?" | A claim nobody can check | The proof next to the claim: who, how much, when |
| "What if it goes wrong?" | Losing something weighs more than winning the same | Say how to stop or send it back, right at the button |
| "Which one do I take?" | Choosing costs effort, and a mistake is embarrassing | Fewer to choose from, or say which one most people like them take, when that is true |
| "Is that a lot of money?" | They have nothing to compare it with | What it replaces, and what that costs them today |
| "That looks like work" | The next step is too large or unclear | A smaller first step, and say how long it takes |
| "Later" | Nothing gets worse by waiting | The true reason to do it now. When there is none, make coming back easy |
| "We have always done it this way" | Changing is the risk, staying feels safe | What stays the same, and who helps with the move |
| "What do they want from me?" | They feel pushed | Take pressure out. Say what it does not do |

Write it as one sentence: `They stop at the price, because nothing says what is in it.` Say what makes you think so, and whether you saw it or suppose it.

[references/principles-and-biases.md](references/principles-and-biases.md) has the names behind this, what each one is good for and where it turns against you. Read it when they ask by name (Cialdini, anchoring, scarcity), or when you need a second idea.

## 2. Change two or three things

More than three and nobody knows what helped. For each one, give the exact words, ready to put in:

> **At the button.** They fear being tied down.
> Before: `Start your subscription`
> After: `Get the first bag`, and below it: `Stop by email until Friday, no reason needed.`
> **Because:** the second sentence of four emails this month asks how to cancel. `support inbox, March`
> **You need:** is "until Friday" right?

Take the one closest to the decision first. The button, the price and the last form field matter more than a clever headline further up. When what is there works already, say so and leave it.

## 3. Is it honest?

Two questions, for each change:

1. **Is it a fact?** Three places left, 40 customers, "most take this one", an end date: each is true today and somebody can show it. Otherwise it goes out, or stands as `[NEED: ...]`.
2. **Would it still work if they knew why you did it?** "We show the yearly price first so that you compare it" is fine to say aloud. "The clock starts again for each visitor" is not.

What never passes: a clock that starts again, stock that does not run out, made-up customers, costs that appear at the end, a box that is ticked already, a way out that is hard to find, a "no" that insults (`No, I like to waste money`). They bring sales this week, then refunds, complaints and in many countries a fine. When somebody asks for one, say what it costs and offer the honest version of the same idea.

## 4. Did it help?

What works in a study can fail on this page, so each change is a guess until people have seen it. Say what you would watch: the step where they stop now, before and after. `ab-testing` tells whether there are enough visitors to compare. With few, change one thing, wait, and ask the next five customers what nearly kept them from buying. Keep the answer with `mktg brand append-learning --input '{...}'`.

You change no page yourself. Hand over the finding, the changes and the open questions. `direct-response-copy` or `page-cro` puts them in when the person wants that.

## Anti-Patterns

- **A principle looking for a place.** "Add scarcity here" is backwards. Begin with what stops them.
- **Proof everywhere.** Numbers of customers next to every paragraph read like somebody who is worried. One, where the doubt is.
- **Fear as the way in.** It works on people who are already worried, and they remember who worried them.
- **Everything at once.** Badge, clock, pop-up and discount on one screen say one thing: do not trust this.
