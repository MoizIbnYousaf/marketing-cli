---
name: newsletter
description: "Start, write and grow a newsletter that comes out again and again: what it promises, its fixed parts, the next issue, the page people sign up on, and what to do when few open it. Works with Substack, beehiiv, Kit, Ghost or a list of your own. Answers: what do we write about this week, and why would anybody open it? For automatic emails after a sign-up, see email-sequences. For sending from code with Resend, see send-email."
category: distribution
tier: nice-to-have
reads:
  - brand/voice-profile.md
  - brand/audience.md
writes:
  - marketing/newsletter/strategy.md
  - marketing/newsletter/template.md
  - marketing/newsletter/issues/{date}-{slug}.md
depends-on:
  - brand-voice
allowed-tools: []
---

# Newsletter System

People stay for somebody they know who tells them something useful on a day they can count on. Most small newsletters end after the sixth issue because every issue starts from nothing. So the parts are fixed, the material comes from the work of the week, and an issue takes an hour.

## On Activation

1. `mktg run newsletter --with-context --json` gives the voice and the audience. Read `marketing/newsletter/`: the strategy, the template, and the last three issues with their numbers.
2. No strategy yet: Step 1. There is one: usually Step 3.
3. **Every story, number and experience comes from the owner.** You have not read the book or tried the tool. When it is missing, ask one question, or leave `[NEED: ...]`.

## Step 1: Define the Newsletter

**Trigger:** "start a newsletter"

Ask, in one message, only what you cannot find: who is it for, what do they get that nobody else sends them, and how much time is there each week? Then write one sentence and test it:

> Every Thursday, people who make coffee at home get one thing we learned at the roastery this week, in three minutes.

It names the reader, the day, the use and the length. When a competitor could send the same sentence, look for what only this owner sees. And ask back when it does not pay: with fifty customers and no time, four honest emails a year do more than a newsletter that stops in March.

Pick **one kind**, by what the owner has every week:

| They have | Kind | One issue |
|---|---|---|
| Things that happen at work | Notes from the shop | One story and what came of it |
| Real knowledge | One lesson | One question, answered in full |
| They read a lot in their field | Picked for you | Three to five links, each with their opinion |
| Customers who use a product | What is new | What changed, and what you can do with it |

Save it in `marketing/newsletter/strategy.md`: the sentence, the kind, the day, the parts, where it is sent from, and the number to watch.

**Where to send it from:** what they have already. Otherwise a service that keeps the list, the sign-up and the way out in one place. Substack brings readers of its own and takes a share of paid ones, beehiiv and Kit have more for growing, Ghost runs on your own site. Prices change, so open the page before you name one. In each case the owner can take the list with them. Check that.

## Step 2: Build the Template

Three parts at most, always in the same order, so that readers know their way and the owner knows what is missing: **the one thing**, **something small that comes back** (a number, a question from a reader, a mistake of the week) and **one line on what we sell**, when there is news. [references/issue-example.md](references/issue-example.md) has the template and a whole issue made from it. Save theirs as `marketing/newsletter/template.md`.

## Step 3: Write an Issue

**Trigger:** "what should the next issue be about", "write this week's newsletter"

1. **Collect.** What did customers ask this week, what broke, what did we change our mind about, what did we finish? Look in `marketing/content/`, in what `mktg status --json` shows as done, and in the answers to the last issue. Then ask the owner: "What did you tell somebody this week that made them say, really?"
2. **Choose one.** Three candidates, one sentence each, and which you would take. The rest goes on a list at the end of `strategy.md`, so the next issue does not begin with nothing.
3. **Write.** Begin in the middle of it, without "Welcome to issue 12". One thought. Stop when it is said. In the voice of the owner, by name, with "I".
4. **Subject last.** Say what is in it: `We poured 40 litres down the sink`. Write five, choose the one that is true and that you would open. The preview line adds something and does not repeat it.
5. **Check.** `mktg lint copy <file> --json`, every link opened, read aloud once. Would the owner say it like this to a customer at the counter?

Save as `marketing/newsletter/issues/<date>-<slug>.md`:

```yaml
---
issue: 12
subject: "We poured 40 litres down the sink"
preview: "And what we write on the barrel now."
send: 2026-03-12
status: draft
---
```

**Sending is the owner's yes**, after a test to themselves on the phone. You put it into their service as a draft when it is connected, else give them the text to paste.

## Step 4: How often

**Trigger:** "how often should the newsletter go out"

As often as it can still be good in a bad week. Weekly builds the habit fastest. Every two weeks is right for most people who run a business alone. Monthly works when each issue is worth keeping. Write four issues before the first goes out. When that takes two months, that is the answer. A smaller rhythm that holds beats a larger one that breaks.

## Step 5: Grow the list

**Trigger:** "get more subscribers", "nobody signs up for the newsletter"

In this order, because the first ones cost nothing:

1. **Ask people you know.** Customers, people who wrote to you, one by one and by name. The first fifty come from here.
2. **A page that shows an issue.** The sentence from Step 1, one real issue to read, one field for the address, how often it comes, how to stop. A number of readers only when it is true and helps.
3. **Ask where they already are:** below each article, on the receipt, at the counter, in the signature.
4. **Trade with another newsletter** of about your size and the same readers: you each tell yours about the other. Write to three. The owner sends it.
5. **Something worth having at once** (`lead-magnet`), when the page is seen but few sign up.
6. **Posts from each issue** (`content-atomizer`).

A reward for bringing friends pays off once people pass it on by themselves. Before that nobody uses it.

**Only people who asked for it.** Never import customers or business cards. Each address needs its yes, the day and the place, and each issue needs a way out with one press and the postal address of the sender. That is law in many countries, and it keeps you out of spam.

## Step 6: Engagement Metrics

**Trigger:** "few people read or open the newsletter", "nobody opens our newsletter"

Mail apps open pictures by themselves, so an open rate shows a direction and no more. Clicks, answers and people who leave tell the truth. Compare an issue only with your own last ten.

| What you see | Look at first |
|---|---|
| Opens fell at once, for everybody | Spam. Send one to yourself at Gmail and Outlook. `send-email` has the rest |
| Opens fall slowly | Many who left long ago without saying so. Ask everybody silent for six months once if they want to stay, and take out who does not answer |
| Opened, not read | The subject promised something else, or the best comes too late |
| Read, nobody answers or clicks | No question, or five of them |
| Many leave after one issue | Read that one. More selling than usual, or another subject than promised |

Read two numbers and three answers after each issue and write them at the end of its file. After ten issues you know what these readers want. `mktg brand append-learning --input '{...}'` keeps what holds. With the owner's key, `mktg tool kit broadcasts list` and `mktg tool beehiiv posts list` read what went out.

## Anti-Patterns

- **News about the company.** "We are excited to announce" is opened by the people who work there.
- **Links with a summary.** Anybody can get those. What the owner thinks of them is the reason to read.
- **Five subjects in one issue.** People keep one at most, and next week you have none.
- **Saying sorry for a gap.** Write a good issue. Nobody counted.
- **An invented week.** Readers who know the owner notice first, and they are the ones who bring others.
