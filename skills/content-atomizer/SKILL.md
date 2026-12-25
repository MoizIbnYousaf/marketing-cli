---
name: content-atomizer
description: "Turn one long piece (an article, podcast, talk, video or newsletter) into a few posts that each stand on their own, in the form of LinkedIn, X, Instagram, Reddit, TikTok, YouTube Shorts, Threads or Bluesky. Answers: which parts of this are worth a post, and where? For sending the posts, or a whole campaign, see social-campaign. For Typefully or Postiz alone, see typefully or postiz."
category: distribution
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/audience.md
writes:
  - marketing/social/{source-slug}/
depends-on:
  - brand-voice
allowed-tools: []
---

# Content Atomizer

One good talk holds three to eight things worth saying again. Find those, and give each one to the place where the right people would stop for it. A post counts when somebody who never opens the original still gets something. A teaser that only says "read our article" is not one of them.

## On Activation

1. `mktg run content-atomizer --with-context --json` gives the voice, the audience and a `brief` when the posts belong to a move. Without a voice, write the way the source sounds.
2. **Get the source.** A file, a link (`firecrawl_scrape`, or the app's own page reader), or a recording: `mktg transcribe <file or link> --json` writes the text with times and runs on this computer. Nobody named one? Take the newest in `marketing/content/` and say which.
3. **Choose the places.** Two is plenty for one person. Take them from the request, then from where `audience.md` says these people are, then from `mktg accounts --json`, which lists what is connected and how many letters each place takes. Ask only when all of that is empty.

## The Atomization Process

### Step 1: Extract Raw Material

**Trigger:** "make posts out of this article, podcast or talk", "turn one video into many posts"

Read all of it, then list what somebody would repeat at lunch. For each piece write down the claim in one sentence, the words from the source, and where it stands (paragraph, or minute and second):

- an answer to a question people really ask
- a number or a result, with where it is from
- something that went wrong, and what they did
- an opinion that others in the trade would argue with
- a way to do something, in steps
- a thing you can show: a picture, a table, a before and after

**Then test each one.** Is it true and in the source? Does it help without the rest? Has it been posted already? Drop what fails. Ten thin posts cost the account more than three good ones bring. An article of 400 words often holds two.

### Step 2: Choose the place and the form

| The piece | Fits best |
|---|---|
| One surprising fact | X, Bluesky or Threads, one post |
| An opinion with its reason | LinkedIn, X |
| A story of something that went wrong | LinkedIn, Reddit |
| Steps that need each other | A thread on X, slides on Instagram or LinkedIn |
| Something you must see | Instagram, TikTok, YouTube Shorts |
| A long and honest answer, with the numbers | Reddit |
| Somebody saying it well on camera | A clip, cut at the minutes you wrote down (`video-content`) |

The same piece may go to two places, told twice. Copying it does not work: another length, another first line, often another reason to care.

### Step 3: Write them

Write the first line last, and make it the most useful sentence of the post. Keep the facts exactly as they are in the source, and never give an author an experience they did not tell. [references/platform-specs.md](references/platform-specs.md) has what each place takes and what people there expect. Read the part for the places you chose, and the example at its end.

## LinkedIn

The first two lines show before "more", so the point goes there. Then what happened, in short paragraphs, by a person who was there: a company page has no "I". Close when it is said. A question at the end only when you want to know the answer.

**Few likes on LinkedIn?** Look at the last ten posts before you write the next. Usually the first line says what the post is about where it should say the point, or nobody but the author could care. Take the one that did best, and ask what it had.

## Twitter/X

One thought, in the words you would say it. A thread only when each part needs the one before, and the first part is worth reading alone. No "a thread", no numbers like 1/9, no hashtags. The link goes into the last part or the answer below.

## Hooks and CTAs

A first line that works is exact and true: `We threw away 40 litres of cold brew in our first week.` It fails when it could open any post: "Most people get this wrong", "I learned a hard lesson", "Unpopular opinion". Never start two posts of one batch the same way, or somebody scrolling down the page sees the pattern.

Ask for one thing at the end, or for nothing. "Tag a friend", "Agree?" and "Save this" sound like begging, and Reddit removes them.

## Check and hand over

1. Every number and quote is in the source, word for word, with its place noted.
2. Count the letters.
3. Read all the posts one after the other. Two that say the same: keep the better one.
4. `mktg lint copy <file> --json` on each file. A count or a result needs its source on the same line: an HTML comment at the end of it that names the file (`cold-brew-ratio.md, paragraph 6`) does it. Take the comment out of the text that goes out.

Save in `marketing/social/<source-slug>/`, one file for each place: `linkedin-posts.md`, `x-posts.md` and so on, each post below its own head. `postiz` and `social-campaign` read them there.

```yaml
---
platform: linkedin
type: post
source: "marketing/content/cold-brew-ratio.md"
from: "paragraph 6, the lost batch"
picture: "photo of the two jars, needed from the owner"
letters: 612
status: draft
---
```

Show the person all of them in the order you would post them, the strongest first, with a line on what you left out. Suggest days that leave room: one or two a week from one source, and the best again in a few months in new words. **Nothing is posted or planned here.** `social-campaign` gets their yes and sends.

## Anti-Patterns

- **Eight places because they exist.** An account nobody answers on looks closed. Two that somebody looks after win.
- **A number made rounder or bigger than the source.** It is the part people repeat.
- **Marketing on Reddit.** Say who you are, answer in full, and give the link only when somebody asks. Otherwise it is taken down, and the account with it.
- **Everything on one day.** People who follow you see the same thing five times and stop following.
- **Rules about "the algorithm".** They change and most are guesses. Look at what this account's own posts did.
