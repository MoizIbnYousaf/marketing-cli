---
name: brand-voice
description: "Write down how the brand sounds, so that every text sounds like the same person: tone, words, sentences, and what it never says, in brand/voice-profile.md. Learns it from their own texts, from their website, or from a few questions. Use for: write the way I talk, this sounds like AI, our copy sounds generic, our texts do not sound like us, tone of voice, brand voice guide. For how the brand looks, see brand-kit-playground. For a voice that speaks, see text-to-speech."
category: foundation
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
  - brand/learnings.md
writes:
  - brand/voice-profile.md
  - brand/learnings.md
---

# Brand voice

A good profile lets somebody who never met the owner write a text that a regular customer takes for the real thing. "Friendly but professional" does not do that. "Never says sorry twice, signs with her first name, one joke in each email at most" does.

You find the habits, prove them with their own words, try them out, and write `brand/voice-profile.md`. Every writing skill reads it before the first line.

## Start

- Read `brand/positioning.md`, `brand/audience.md` and `brand/learnings.md` if they are there. None is needed.
- **Blank form.** `mktg init` writes `brand/voice-profile.md` as a blank form, so a file that is there may still be empty. `mktg brand freshness --json` says `template` for it: that is a first run. Without the CLI, it is blank when every value is still a hint in an HTML comment.
- **Filled in?** Somebody may have corrected it by hand. Show what you would change, line by line, and write it after their yes.
- **Whose voice is it?** The company's, or the owner's own? For one person working alone it is nearly always theirs, and it says "I". If both write in public, the company has the profile and the person gets a line under `By channel`.

## Three Modes

**Trigger:** "write the way I talk", "our texts do not sound like us"

| Mode | Take it when | What you need |
|---|---|---|
| **Extract** from their texts | They have written things themselves | Three to five texts, about 500 words together |
| **Scrape** their website | You have an address and nothing else | The site, read with Firecrawl (`firecrawl_scrape`) or your own page reading |
| **Build** from questions | There is nothing yet, or they dislike what is there | Ten minutes of their time |

Mix them freely. Most often you scrape the site, see that it says little, and ask for two emails.

**Which text counts.** Best is what they wrote when they were not selling: an answer to a customer, a message to a friend about the shop, a reply to a bad review. Next is what they posted themselves. Last is the website, because an agency, a template or an AI may have written it. When all of it sounds like that, say so and ask for a sent email. A copied voice nobody has is worse than none.

**Build: the questions.** In one message, and they may answer by voice note or in half sentences:

1. How would you tell a friend what you sell? Write it as you would type it to them.
2. A customer is angry because the order came late. What do you write back?
3. Which words can you not stand in advertising?
4. Whose texts do you like to read, and what about them?

The first two are the voice. The answers to 3 and 4 are opinions about it, so where they disagree, the first two win.

## Voice DNA Framework

Look for these, and count where you can. A habit is one that shows in at least two texts.

| Look at | Write down |
|---|---|
| **Sentences** | How long on average, how long the longest, whether fragments occur |
| **First and last lines** | How a text opens, how it closes, how it is signed |
| **Words** | The ones that come back. Trade words, and whether they are explained |
| **Person** | "I" or "we". How the reader is addressed |
| **Feeling** | Jokes, and about whom. How praise, bad news and prices are told |
| **What is missing** | No exclamation marks, no emoji, no big promises. Often the strongest sign of all |

Turn each finding into a rule that somebody could break. "Warm" cannot be broken. "Thanks people by name for one exact thing" can. Beside each rule stands a sentence of theirs that shows it.

## Voice Test Loop (Required)

A profile that reads well can still sound wrong, and every later text copies the mistake.

1. **Hold one text back** that you did not use. Write the same message from the profile alone, then lay the two side by side. Where yours is longer, smoother or louder, a rule is missing. Add it and write again. With fewer than three texts, skip this step.
2. **Write three short samples** about something real of this week: the opening of an email, a post, a headline. Nothing in them is made up.
3. **Ask one question:** "Which sentence would you never say?" People find the wrong one faster than they can describe the right one. Change the rule behind it, not only the sentence.

Two rounds are usually enough. When it still does not fit after three, the texts were wrong: ask for others.

Nobody there to answer? Save it, mark what you could not check as `(guess: ...)`, and say which lines those are.

## Write `brand/voice-profile.md`

```markdown
# Brand Voice Profile

## Voice DNA
- **Tone:** <plain and dry, a joke now and then, never about the customer> (from: <text>, <day>)
- **Personality:** <the neighbour who knows about coffee and does not make a thing of it> (from: <text>, <day>)
- **Vocabulary:** <everyday words. Says "beans", never "product". Explains "washed" when it comes up> (from: <text>, <day>)
- **Sentence patterns:** <9 words on average, rarely over 18. Opens with a fact. No questions as a hook> (from: <text>, <day>)
- **Person:** <"I" for the shop, "you" for the reader, signs "Mara"> (from: <text>, <day>)

## Never say
- <handcrafted, passion, elevate>

## Do / Don't
| Do | Don't |
|----|-------|
| <Say the bad news first: "Your order is late."> | <"We regret to inform you"> |

## Examples
- **Good:** "<a real sentence of theirs>" (from: <text>, <day>)
- **Bad:** "<the same thing as anyone would write it>"

## By channel
- **<Email>:** <only what is really different there>
```

- `Tone`, and the good and bad examples, stand on the Brand page in Studio with the source behind them.
- `Never say` holds single words and short phrases with commas between them, because the set-up reads them one by one. Only what they ruled out or never use. Your own dislikes do not belong there.
- Five to ten rows under `Do / Don't`, three or more of each example. Writers learn more from these than from the rules above.
- Under `By channel`, only channels they use.
- Quote customers and other private people without their names.

## Check

- `mktg brand freshness --json` no longer says `template` for `voice-profile.md`.
- With a goal set (`mktg grow --json`), hand the ruled-out words over as well. From then on, finished work that holds one is refused, and `mktg lint copy` finds it:

```bash
mktg grow avoid --input '{"words":["handcrafted"]}' --json
```

Hand back to `/cmo` with the tone in one sentence, the words that are out, and what is still a guess. If they still need their message, that is `positioning-angles`. If they need a page, `direct-response-copy`.

## Later

The best source comes after this: what they change in your texts. One word crossed out goes to `Never say`. The same change twice is a new rule. Note it with `mktg brand append-learning`, and look at the profile again after thirty days. `document-review` finds where it no longer matches what goes out.

## Anti-Patterns

- **Write adjectives without a sentence that shows them.** Everybody hears something else in "bold".
- **Tidy them up.** The odd word, the sentence that starts with "And", the dry remark: that is the voice. Take out what is wrong and leave what is theirs.
- **Copy a brand they admire.** Ask what they like about it and find that in their own texts.
- **Turn one text into a rule.** An angry email shows a bad day.
