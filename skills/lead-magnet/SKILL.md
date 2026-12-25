---
name: lead-magnet
description: "Make something small and free that the right people gladly give their email address for: a checklist, a template, a price guide, a first lesson. Chooses the idea, makes the file itself, the sign-up page, the thank-you page and the first emails. Answers: what would our next customers want today, that others would not? For a calculator or a small tool, see free-tool-strategy. For companies to write to, see lead-generation."
category: copy-content
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/audience.md
  - brand/keyword-plan.md
writes:
  - marketing/lead-magnets/{name}/content.md
  - marketing/lead-magnets/{name}/landing-page.md
  - marketing/lead-magnets/{name}/thank-you.md
  - marketing/lead-magnets/{name}/follow-up-emails.md
depends-on:
  - brand-voice
  - audience-research
allowed-tools: []
---

# Lead Magnet

A free thing works when it helps with the step just before somebody buys from this business. Then the people who want it are the people who buy. It works badly when anybody would like it: a prize draw fills the list with people who like prizes.

## On Activation

`mktg run lead-magnet --with-context --json` gives the voice, the audience, the searches people make, and a `brief` when this is a move the person agreed to. Ask, in one message, only what you cannot find:

- What do you sell, and what do people do or ask in the week before they buy it?
- What do you already show, write or explain to them again and again?
- Which service sends your emails? Without one there is nowhere for an address to go, and that comes first.

**Do you need the address at all?** When nobody visits the site yet, or people buy on the first visit, an open page that everybody can read brings more (`seo-content`). Say so before you build.

## 1. Choose what to give

**Trigger:** "give people something for their email address", "something free for people who sign up", "a freebie so that people join our list"

The best one usually exists already, as something the owner explains three times a week. Look there first.

| The business | What people need just before they buy |
|---|---|
| Trades and services | What it costs and what makes it cost more. Questions to ask any company before you sign |
| Consultant, agency | The sheet they use themselves in the first hour with a customer |
| Software | The template, the list or the file that people fill in by hand today |
| Shop, food, craft | How to choose the right one, or how to get it right at home |
| Course, coach | The first lesson, whole, with a result at the end |
| Events, places | The plan for the day: what to bring, when to be where |

Write three ideas and put each to these four questions:

1. **Who wants this and would never buy?** When you can name many, take another.
2. **Can they use it today, within a quarter of an hour?** A checklist is used. A book of 40 pages is saved.
3. **Could they get the same from a search?** Then it needs something only this owner has: their prices, their form, their mistakes.
4. **What do they need after it?** The answer should be what you sell.

Tell the person which one you would make and why, in a few lines. Go on when they agree. It is their name on it.

## 2. Make the thing itself

An outline is not a thing. Make the file that people open:

- **To print or read on a phone:** one HTML file, styled for paper too, saved as PDF from the browser. One or two pages.
- **To fill in:** a spreadsheet or a document that opens without an account, with one row filled in as an example.
- **To follow over days:** three to five short emails. `email-sequences` writes those.

Say on the first lines what they will have at the end. Number the steps. Leave out what they know. At the end, one sentence on what comes next and where they get it.

**Every price, rule and example comes from the owner** or a page you name. Mark an invented example as one: `Example, not a real order`. What is missing stands as `[NEED: ...]`, and with one of those in it the file does not go out.

Then use it yourself, as somebody who has never done this. Where did you have to guess? Print it, or look at every page as a picture. Open it on a small screen.

## 3. The page

Short, because it asks for little: what it is and what they can do with it, a picture of the real file, three things that are in it, who made it and why they know. One field, for the address. The button says what happens: `Send me the card`.

Below it, in plain words, what they agree to: `We send you the card and four short emails about coffee at home. Stop with one press.` When they also get the newsletter, it says so here, and in many countries they tick that themselves.

No invented number of people who have it already. On the first day it is nobody, and nobody minds.

## 4. After they sign up

- **The thank-you page** says that it is in their mailbox and what to do when it is not there. Then one thing at most: the next step for somebody in a hurry, such as a call or the shop.
- **The first email** comes within minutes and holds the thing itself. One tip to use it today. An answer is welcome.
- **Two or three more**, each on the question that comes up next. The last one says what you sell, for whom, and the price. `email-sequences` has the days and the rule that stops them when somebody buys.

[references/example.md](references/example.md) has all of it for one small business: the idea, the card, the page and the thank-you page.

## 5. Check and hand over

1. `mktg lint copy <file> --json` for each text.
2. Go through it once as a stranger: page, sign-up, mailbox, file, on a phone. The owner tests the real form with their own address.
3. Does the file say who made it and where to find them? It gets passed on without the page.

Save in `marketing/lead-magnets/<name>/`: `content.md` and the finished file next to it, `landing-page.md`, `thank-you.md`, `follow-up-emails.md`. **The page goes out and the emails are switched on after the owner's yes.**

**After four weeks,** or a hundred sign-ups, look at three numbers: how many who saw the page signed up, how many used it (they clicked or answered), how many bought. Many sign up and nobody buys: it was the wrong thing, so go back to question 1. Few sign up: first ask whether the right people saw the page, then change the headline.

Next: `content-atomizer` tells people about it, `newsletter` keeps them, `page-cro` looks at a page that many see and few use.

## Anti-Patterns

- **"The ultimate guide."** Wants to help everybody with everything, and is read by nobody.
- **A discount as the thing.** It brings those who would have bought anyway, for less money.
- **Advertising in disguise.** Who opens a checklist and finds a brochure does not open the next email.
- **Hiding what comes after.** Somebody who did not know about the emails calls them spam.
- **A second one before the first is used.** One that is on every page beats five in a list.
