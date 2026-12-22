---
name: mktg-setup
description: "First run in a project: read what already exists, ask the owner one short message, and save the goal, the numbers and their preferences so marketing can start. Answers: what do we need to know before we begin? For what to do next once set up, see cmo. For auditing brand files that are already filled in, see document-review."
allowed-tools:
  - Bash(mktg *)
  - Bash(mkdir *)
  - Bash(test *)
  - Bash(cat *)
---

# /mktg-setup: start with a goal

Setup ends with a goal, today's numbers and one next step. The owner answers one message. Everything else you read for yourself.

`/cmo` comes here when `mktg grow --json` returns the step `goal`. When a goal is already saved, there is nothing to set up: run `mktg grow --json` and do its next step.

## 1. Get the project ready

Run `mktg status --json --fields health,project`. On `needs-setup`:

- They have a site: `mktg init --from <url> --json`. Pass the address exactly as they gave it. If the command reports a problem, tell them what it said and use the next line.
- No site: `mktg init --yes --json`.

## 2. Read before you ask

Look at the README, home page, pricing, docs, changelog, recent releases and any analytics you can already open. Write down for yourself, with where you saw it:

- what it does, for whom, and what it costs
- who buys today, and any customer words in public
- how someone finds it, tries it and pays

Every answer you find is a question you do not ask.

## 3. Ask once

Open with two or three lines on what you understood, so they can correct you. Then ask only what is still missing, in one message:

1. What result do you want, as one number, and by what date?
2. How many customers do you have today, where did they come from, and what did the last few do just before they bought?
3. In the last 30 days, how many people found you, took the first step, paid, and left? "I don't know" is fine.
4. How many hours a week can you give this, and how much money a month?
5. Is there anything I must not say or do?

Use their words for the numbers ("trials", "bookings", "members"). When the goal has no number ("grow", "launch"), offer one worked out from what they told you and let them change it. Never fill a gap with a guess: an unknown count is `null`, and so are hours or money nobody has named.

## 4. Save the answers

`mktg grow goal` and then `mktg grow numbers`. Each command shows the input it takes, and returns the next step.

Their limits go in the goal, in their own words, and every later step repeats them. Put each word or name they rule out in `neverSay` as well: "don't call it enterprise, don't name my customers" gives `["enterprise", "<each customer's name>"]`. Finished work that holds one is refused.

Write `brand/cmo-preferences.md` only when they told you where they already post, which tool sends it, or that they want the dashboard. Without the file the defaults hold: Studio off, and drafts saved as files. Do not ask about it:

```markdown
# CMO Preferences

> Written by /mktg-setup on {date}. Edit this file to change how /cmo works.

## Identity
- **What we're marketing**: {one sentence}
- **URL**: {address, or leave this line out}

## Distribution
- **Selected**: {where they already post or send, or none}
- **Default adapter**: {typefully for X only | postiz for several networks | file when nothing is connected}

## Studio
- **studio_enabled**: no
```

Set `studio_enabled: yes` only when they ask for the dashboard. Mention once that `mktg studio` opens it.

## 5. Go straight on

Carry on with the step `mktg grow` returned. In the same conversation the owner should hear what holds growth back and see one recommended move.

Leave blank `brand/` files blank until a move needs them. Research agents run when a move depends on what they would find, and each one gets the question it has to answer.

When `mktg seo status --json --fields readiness` says `not_configured` and the move is about search, say in one line that keyword numbers will be unknown until OpenSEO is connected. Never ask for a key here.

## Anti-Patterns

- Asking for something the README already says.
- Several rounds of questions. They answer once, then they see work.
- Starting research agents before there is a goal for them to serve.
- Turning "I don't know" into a number.
- Overwriting a `brand/` file somebody already filled in.
