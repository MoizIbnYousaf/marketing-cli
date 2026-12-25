---
name: direct-response-copy
description: "Write or edit the words that get somebody to act: landing pages, homepages, headlines, buttons, sales pages, one-off emails, cold emails, and the sheet for a stall or a visit. Works from proof the owner really has. Answers: why does nobody act on this text, and what should it say? For a series of emails, see email-sequences. For articles that rank, see seo-content. For how a page is built, see page-cro."
category: copy-content
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
  - brand/creative-kit.md
  - brand/landscape.md
writes:
  - marketing/campaigns/{name}/*.md
---

# Direct Response Copy

Text that gets one person to do one thing. It works when it says something true and exact that this person cares about, in words they would use. Most weak copy is weak before the writing starts: nobody knew what the reader does today, or what can be proved.

**Never make up proof.** No invented customer, number, quote, story or deadline, also not "as an example". What is missing stands as `[NEED: <what, from whom, for which time>]`. A false claim can break the law, and the owner answers for it.

## On Activation

`mktg run direct-response-copy --with-context --json` gives the brand files that are filled in and, when this text belongs to a `mktg grow` move, a `brief`. Use the owner's words from `voice-profile.md`, the claim from `positioning.md`, the reader's own words from `audience.md`. What `landscape.md` lists under Claims Blacklist stays out. With no brand files, ask the four things below and write plainly.

Then pick the job:

| They want | Go to |
|---|---|
| A page, a headline, a button, an ad, one email to people who know them | Before you write |
| To write to somebody who does not know them | Cold-Email Mode, Edit Mode & Worked Example |
| Their own text made better | Same place, Edit mode |
| Something for a stall, a visit or a talk | In person |

### When you are given a brief

It settles what the rest of this file would ask, and it wins where the two disagree:

- Write for `for`, say `say`, and claim only what `proof` supports. Keep every one of the `limits` and leave out what is in `neverSay`.
- Save in `folder`. Leave out frontmatter in anything the customer will see.
- Keep the owner's tone, even when it is plainer than you would choose.
- Start from `lessons`, what earlier moves taught.

## Before you write

Four answers. Look in the brand files, on their site, in reviews and in `mktg brand claims --json` first, and ask only for what is not there, in one message:

1. **Who reads this, and what do they do today instead?** "Nothing" and "a spreadsheet" are answers. That is what you compete with.
2. **What changes for them**, in something they could see or count?
3. **What can we prove?** (No answer to "why us" at all? `positioning-angles` comes first.) Make a list: each fact, and where it is from. A photo of the real thing, a price and "you can cancel by email" are proof too.
4. **The one thing they should do**, and what happens right after.

Then see how much they know already. It decides the first line:

| They | Begin with | Length |
|---|---|---|
| know us and want it | the offer, the price, how to get it | short |
| know us, not sure | the answer to what holds them back, with proof | short to middle |
| know such things exist | what we do differently, and why that matters | middle |
| feel the problem only | their problem as they would tell it to a friend | longer |
| have never given it a thought | a scene from their day that they know | longest, and often the wrong thing to spend on |

## Headlines

**Trigger:** "the headline is weak"

Most people read only this. Somebody who sees nothing else should know what it is, for whom, and why it beats what they do now.

Write ten, each from a different fact on your list, and drop every one that a competitor could put on their page unchanged. Show three, say which one you would take, and why. Ways in: what they get, the thing they hate and no longer have, a detail only we have, the price, the question they type.

- Before: `Great coffee for your office`
- After: `Fresh coffee at your office every Monday. No contract.`

Two exact words beat a clever one. A number goes in only when it is on the list.

## The Full Sequence (Landing Pages)

**Trigger:** "write our homepage", "rewrite the homepage text", "the text on our site is boring"

Each part answers what the reader asks next. Leave a part out when you have nothing true to put there.

1. **What is this, and is it for me?** Headline, one sentence below it, the button, a picture of the real thing.
2. **Do they know my problem?** What today looks like, in their words. Two or three sentences.
3. **How does it work?** Three steps, or show it.
4. **What do I get?** For each feature say what it changes for them: ask "so what?" until you reach time, money, or something they no longer worry about.
5. **Is it true?** Proof next to the claim it supports, with name and source.
6. **What does it cost, and what if I do not like it?** The price, what is in it, how to stop.
7. **But what about...?** The three to five things people really ask before they buy, answered honestly, also with "this is not for you when".
8. **What do I do now?** The same button again, and what happens after the click.

[references/landing-page-example.md](references/landing-page-example.md) has a whole page made this way, with the list of facts it came from. Read it before your first page.

**Buttons** finish the sentence "I want to". `Get the price list` beats `Submit`. Below it, the one worry it takes away: `Cancel by email, any time.`

### One email to people who know you

**Trigger:** "write one email to all our customers", "write one email", "an email about our new opening hours"

A price that goes up, something new, a closed day: the news in the first sentence, what it means for them and from when, what they can do, who to write back to. No warm-up. Sending to all of them is a yes from the owner.

## Cold-Email Mode, Edit Mode & Worked Example

**Trigger:** "write to someone who does not know us", "nobody answers my cold emails", "make this text better"

Both are in [references/cold-email-edit-example.md](references/cold-email-edit-example.md). Read it before you do either. Whom to write to, who said no and what went out already: that is in `mktg leads`, which `lead-generation` runs.

## In person

For visits, stalls, talks and calls, make two short files.

**The sheet** (one printed page, HTML that prints cleanly):
1. The one thing it says, in the largest type.
2. What they get, in three short lines or one picture of the real product.
3. The price, and how to start: one address, one code or one phone number.
4. The proof, if there is any. Nothing else.

**What to say** (under a minute, spoken aloud):
1. A question about their day that the product answers.
2. One sentence on what it does, then show it.
3. What to ask for: the smallest next step.
4. What to write down afterwards: what they asked, and what made them say yes or no.

## AI Tells to Avoid

**Trigger:** "it sounds like AI wrote it", "our texts sound like a robot"

Taking out "seamless" and "unlock" is the small part. Text sounds like a machine because nothing in it could only be from this business. So, in this order:

1. **Put in what only they know:** the street, the machine, what a customer said last week, what they refuse to do.
2. **Take out what says nothing:** sentences that stay true for any company, three adjectives in a row, a closing line that repeats the start.
3. **Break the pattern:** every paragraph the same length, everything in threes, "not X but Y", a question answered by itself, long dashes.
4. **Read it aloud.** Where the owner would never say it, write what they would say.

## Check it

1. `mktg lint copy <file> --json`. It stops at long dashes and at a count or a result without a source. In a Markdown draft the source goes in an HTML comment at the end of the line, with the file or address it comes from (`orders.csv, 2 March`), where no reader sees it. With `--strict` it stops at each `[NEED]` that is left, too: run that before anything goes out.
2. Go down the text with your list of facts. A claim that is not on it goes out.
3. Read only the headlines and the buttons. Do they tell the whole story?
4. Put a competitor's name in. When it still works, it is not finished.
5. Give it to somebody who has not seen the list, another agent if you can start one: what is it, who is it for, what does it cost, what would hold you back?

## Hand it over

Save in `marketing/campaigns/<name>/`, one file for each piece, or in the folder of the brief. Give them the text first, then three lines: why this angle, what they must confirm (each `[NEED]`), and the one thing worth trying differently next. A second version is useful when it bets on something else, such as price against ease. Other words for the same idea are not a second version. `ab-testing` says whether there are enough visitors to test.

**It goes on a site, into a mailbox or to print only after their yes.**

Next: `marketing-psychology` when people read it and still hesitate, `page-cro` for how the page is built, `creative` for the pictures, `content-atomizer` for posts from it.

## Anti-Patterns

- **Pressure that is not there.** "Only 3 left" and a clock that starts again teach people that you lie. A real end date with its reason is fine.
- **Starting with ourselves.** "We are a leading" is about nobody who reads it.
- **A joke in the headline.** People do not stop to work it out.
- **Making it longer because the page looks empty.** Say what they need to decide, then stop.
- **Two things to do.** Each further button takes people from the first.
