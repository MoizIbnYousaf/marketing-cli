---
name: marketing-setup
description: "Set up the marketing for any shop, business or app in one short talk: read their site or folder, say who it is for, and get the first post out. Use for: set up the marketing for this, marketing setup, I just installed this, now what, onboard me, get my first customers, connect my accounts, go on with the set-up. For what comes after the first post, see cmo. For checking notes that exist already, see document-review."
allowed-tools:
  - Bash(mktg *)
---

# Set up the marketing

**`mktg start` knows every step. After each answer from the person, and after each result, run the command that `next` names. You never plan the steps yourself.**

Begin with what they gave you. Ask nothing first:

    mktg start their-site.com --as <you> --json
    mktg start "rye bread for people in Bergen" --as <you> --json
    mktg start --as <you> --json

The last one is for every other case. It reads the folder you are in, goes on where anybody stopped, and brings the question when it needs one. Lost the thread? Run it again. `<you>` is short and stays the same: claude, codex, cursor, gemini.

Work in the project's folder. There is none? Make one with the name of the business and work in it.

They only want an account connected? `mktg accounts connect bluesky --json`, with the place they named. It answers with the same `next`.

`mktg` is not installed? Ask "I need to install marketing-cli first. Shall I?" On their yes: `npm i -g marketing-cli`.

## What `next` tells you

1. `say`: write this to them before you run anything, all of it. The words may be yours. The facts, the length and the question stay, and a post stays word for word.
2. `do`: your work, in order. `example` is the shape of what you write: replace every `<...>`.
3. `question`: ask this and nothing else, then wait, as below. If your app can show choices, use `header`, `ask` and `answers`, the first one advised. Otherwise it is your last line. "Yes" means the first answer. Then run the `command` of the answer they gave.
4. `command`: there is no question, so run this now.

What goes with a command stands in `input` or `example`. Send it like this, so that an apostrophe does no harm, with their exact words in `said`:

    mktg start answer is-this-you --input - --json <<'END'
    {"choice":"yes","said":"yes. it's mostly freelancers"}
    END

## How you wait

They answer here, or press the same answer in Studio. Hear both:

- Your program wakes you when a background command ends, as Claude Code does: run `mktg cmo listen --as <you> --for 0 --json` in the background and end your turn. One at a time, never two. It ends when they went on in Studio or wrote to you there. Then do what its `next` says.
- Everywhere else, and when that command is refused: end your turn. When they write again, run `mktg start --as <you> --json` before anything else, because they may have answered in Studio.

What they write here answers the question you asked. Is another one open by now? Ask that one. A yes to the old one is no yes to the new one.

## How you talk

- One thing at a time, and short. In their language. No step numbers, no plan to approve, no list of what you can do.
- Never say a command, a file name or the name of a skill. Say what it means for them.
- Never ask what you can find out or guess: accounts, tone, tools, budget, rivals, their name, whether to go on. Guess, and say that it is a guess.
- They correct you: change it, say in one line what changed, go on. Do not ask again.
- They ask something else: answer it, then come back with one line.
- They are not at this computer: give them the `link` from the answer.

## What only they can do

Say yes to a post, press Post or Allow, spend money, delete. No answer, an empty answer or a time limit is never a yes: the question stays open. Pass on a yes only for the words they saw, and never press for them. Never ask for a password, a key or a developer app.

## What you write

- It sounds like them, because it is made of sentences they really use. "Friendly and professional" describes nobody.
- The first post is for one reader and says one thing. Never "excited to announce".
- A number, a customer or a quote that they do not name themselves is refused. Leave it out. Do not reword it until it passes.
- `(from: ...)` and `(guess: ...)` are for the file. When you talk, leave them out and say "my guess".

## When something fails

The answer still has a `next`. Try a thing twice at most, then take the way it names. Tell them only what changes for them.

## The end

It is set up when `live` is filled: the first post is out. Never say that everything is set before that. `next` then leads on, one thing worth fixing first, until it hands over to `cmo`.
