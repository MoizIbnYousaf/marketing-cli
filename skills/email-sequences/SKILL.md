---
name: email-sequences
description: "Design and write automated email sequences (welcome, onboarding, launch, follow-up for people who did not buy yet) and recurring newsletters (cadence, templates, issues, list growth). For sending one now or mail that lands in spam, see send-email. For customers who left, see churn-prevention."
category: distribution
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/audience.md
  - brand/positioning.md
  - brand/learnings.md
writes:
  - marketing/emails/{sequence-name}/
  - marketing/newsletter/
depends-on:
  - brand-voice
  - audience-research
allowed-tools: []
---

# Email Sequences

A series of emails helps somebody through one change: from "I signed up" to "it works", from "I looked" to "I bought". Each email exists because the reader needs that one thing at that moment. When the owner would not send it to a customer by hand, it does not belong in the series.

## On Activation

1. `mktg run email-sequences --with-context --json` gives the voice, the audience, the claim, what was learned here, and a `brief` when the series is a move the person agreed to.
2. **Choose the mode:** automated trigger-based emails follow the Sequence workflow below; recurring editorial issues (Substack, beehiiv, Kit, Ghost, or own list) go straight to [Recurring Newsletter Mode](#recurring-newsletter-mode).
3. **What do people get today?** Look in `marketing/emails/` (or `marketing/newsletter/`), then ask for the emails that go out already, also the ones their shop or app sends by itself. Two series that reach one person on the same day are the usual reason for complaints.
4. Ask, in one message, what you cannot find: what starts it, what the reader should have done at the end, what holds people back, and which service sends their mail.

## Plan it first

Write `marketing/emails/<name>/plan.md` and show it before you write the emails. It is one page:

- **Starts when** something exact happens: `first order is delivered`, never "new customers".
- **Goal:** one thing the reader does, which their system can see.
- **Stops when** they did it, answered, or left the list. Most bad series lack this line: somebody buys on Monday and is asked on Tuesday why they have not bought.
- **Leaves out:** people in another series, people who said no.
- **The emails:** the day, the one job, the one link. One sentence each.
- **The number to watch:** how many of those who start reach the goal, and how many do so today without the emails.

Cut every email whose job you cannot name in one sentence. Three good ones are a series.

## Sequence Types

**Trigger:** "what do new users get by email", "mails for people who just joined", "write the emails people get after they sign up"

| Type | Starts when | Done when | Emails |
|---|---|---|---|
| **Welcome** | Somebody signs up to the list | They know what you do and answered or bought | 3 to 6 |
| **Onboarding** | Somebody starts to use or gets the product | The first real result | 3 to 6, by what they did |
| **Before they buy** | They asked, or left the basket or the trial | Bought, or said no | 2 to 4 |
| **Launch** | A date everybody shares | Bought, or the end date | 4 to 6 |
| **After they bought** | It arrived | Used it, came back, told somebody | 2 to 4 |
| **Long silence** | Nothing opened, clicked or bought for months | Stays by their own choice, or is taken out | 2 |

## Sequence Blueprints

[references/sequence-blueprints.md](references/sequence-blueprints.md) has the days and the job of each email for all six. Read the part you need. [references/sequence-templates.md](references/sequence-templates.md) has a whole welcome series, written out, with its plan. Read it before your first series.

**What they did beats which day it is.** `has not made a first label after 2 days` is a better start than `day 2`. When their service cannot do that, use days and keep it shorter.

## Write each email

One reader, one job, one link. In the voice of the owner, from a name and an address that takes answers.

- **First line:** the reason they get this now. `Your beans should have arrived today.`
- **Then** the one useful thing, short enough to read while standing.
- **Then** what to do, once, in words that say what happens: `Choose your grind`.
- Under 150 words for most. A story may be longer when it is one.
- Proof as everywhere: only customers, quotes and numbers that are real, with their yes. No clock that starts again for each reader. An end date is a real one.
- The first one asks nothing but to use what they came for.

### Subject Lines

Say what is in it, from the reader's side: `Your beans: grind them like this`. Up to about 45 letters show on a phone. The preview line goes on from there. Never "Re:" when there was nothing before, never "Did I do something wrong?". Write one subject you stand behind, and a second only when enough people get it to compare them: under a few thousand, the difference is chance.

Save each as `marketing/emails/<name>/01-<job>.md`:

```yaml
---
email: 1
starts: "first order is delivered"
wait: "0 days"
stops_if: "wrote back"
subject: "Your beans: grind them like this"
preview: "Two minutes, then the first cup."
link: "https://harbor.example/grind"
status: draft
---
```

## Check it

1. `mktg lint copy <file> --json` for each one. It also names `{{first_name}}`, which is right when their service fills it in. Check that it does, and what stands there when the name is missing.
2. **Read the series as three people:** one who does everything on the first day, one who never opens, one who buys in the middle. Does any of them get a silly email?
3. Is the way out in each one, with the postal address? Did each reader ask for this?
4. **When it is designed HTML:** `mktg email new` keeps it as a template, `mktg email preview` shows it, `mktg email snapshot <name> --images-off` shows whether it still works without pictures, and `mktg email qa <name>` checks the reason, the promise and the one next step. The preview is close to a real mail app, and no proof. A plain text email reads as well and breaks less.
5. A test goes to the owner's own address, on their phone.

**Nothing is switched on without the owner's yes.** Put it into their service as a draft, or give them the texts and the plan to paste. `send-email` builds it when their own app sends with Resend. When you switch on a series, say who is in it from the first minute: only new people, or everybody who ever signed up?

## Open Rate Optimization

**Trigger:** "nobody opens our emails"

Mail apps open pictures by themselves, so opens show a direction only. Look at clicks, answers and the goal. When few open:

1. **Do they arrive?** Send one to yourself at Gmail and Outlook. In spam: Deliverability Rules, below.
2. **Do they know who it is from?** A person's name with the business beats `noreply`.
3. **Did they expect it?** The first email comes within minutes. After a week, they have forgotten you.
4. **Was the last one worth it?** People open what helped them before. Read the two before the drop.
5. Only then the subject.

## Deliverability Rules

**Trigger:** "why do our emails go to spam"

In the order in which it is usually the reason:

1. **The domain says who may send.** SPF, DKIM and DMARC are set for the service that sends. It shows that on its page for the domain. `send-email` has the steps.
2. **People who did not ask.** Bought or old lists bring complaints, and a few in a thousand are enough for Gmail to stop you.
3. **No easy way out.** One press, honoured at once. Who cannot leave presses "spam".
4. **A new domain that starts with thousands.** Begin with those who know you best, and send more week by week.
5. **Dead addresses.** Take out who bounced, and who has been silent for half a year and did not answer the question whether to stay.

Single words such as "free" are seldom the reason.

## When it runs

Look after two weeks, or after a hundred people: how many reached the goal, at which email do they leave the list, what do they answer? Change one email at a time, the weakest first. Keep what holds with `mktg brand append-learning --input '{...}'`.

## Recurring Newsletter Mode

**Trigger:** "start a newsletter", "what should the next issue be about", "write this week's newsletter", "how often should the newsletter go out", "get more subscribers", "nobody opens our newsletter"

Most small newsletters die around issue 6 because every issue starts from scratch. Fix the parts once, pull material from the week's real work, and never invent founder stories or numbers (ask or insert `[NEED: ...]`). Read `marketing/newsletter/strategy.md`, `template.md`, and the last 3 issues with their numbers first.

1. **Define (`marketing/newsletter/strategy.md`):** Test one sentence naming the reader, day, value, and length (if a competitor could send the same sentence, sharpen what only this owner sees; push back honestly when 4 good emails a year beat a dead weekly). Pick one kind: **Notes from the shop** (one work story + outcome), **One lesson** (one question answered in full), **Picked for you** (3 to 5 links with real opinions), or **What is new** (product changes + how to use them). For ESP choice (Substack, beehiiv, Kit, Ghost), check live pricing before quoting and confirm the owner can export the list.
2. **Fixed template (`marketing/newsletter/template.md`):** At most 3 recurring parts in fixed order: **the one thing**, **one small recurring slot** (number, reader question, or mistake of the week), and **one line on what we sell** when there is news. See [references/issue-example.md](references/issue-example.md) for a full template and issue.
3. **Write an issue (`marketing/newsletter/issues/<date>-<slug>.md`):** Collect material from customer questions, `marketing/content/`, `mktg status --json`, and replies to the last issue. Pitch 3 candidates (1 sentence each), save the other two in `strategy.md` as backlog, write the chosen one starting in the middle with "I" (no "Welcome to issue 12"), write 5 concrete subject lines last + non-repeating preview, run `mktg lint copy`, verify every link, and send a phone test before asking the owner's yes to send. Include YAML frontmatter (`issue`, `subject`, `preview`, `send`, `status: draft`).
4. **Cadence:** Write 4 issues before launching. Weekly builds habit fastest; biweekly fits most solo owners; monthly works when each issue is worth keeping. A slower rhythm that holds beats a faster one that breaks.
5. **Grow the list (in order):** (a) ask the first 50 known customers/contacts by name, (b) build a signup page showing one real issue + cadence + unsubscribe, (c) ask at articles, receipts, counter, and email signature, (d) swap mentions with 3 peer newsletters (owner sends), (e) offer a `lead-magnet`, (f) atomize issues into posts via `social-campaign`. **Consent guardrail:** never import customers or business cards without explicit opt-in (keep date and source), and include one-click unsubscribe plus the sender's postal address in every issue.
6. **Diagnose engagement:** Open rates are directional only (mail apps auto-load images); judge clicks, replies, and unsubscribes against your own last 10 issues. Sudden drop across everyone -> spam check (`send-email`); slow decay -> prune 6-month silent readers after one confirmation ask; opened not read -> subject mismatch or buried point; read with no replies -> missing or too many questions; unsubscribe spike -> unusual pitch or off-promise topic. With keys configured, `mktg tool kit broadcasts list` and `mktg tool beehiiv posts list` read past sends; log patterns with `mktg brand append-learning`.

## Anti-Patterns

- **Seven emails because a template has seven.** Every one that is not needed costs readers for the next.
- **"Just checking in."** It says that the sender wants something and has nothing to give.
- **A series nobody stops.** The buyer who is still courted feels like a number.
- **Pretended closeness.** `I was just thinking about you, {{first_name}}` is read as what it is.
- **Personal fields without a stand-in.** `Hi ,` goes out to everybody who gave no name.
- **Newsletter traps:** company-news openings ("We are excited to announce"), bare link summaries without opinion, five topics in one issue, apologizing for a missed week, or invented weekly stories.

Next: `direct-response-copy` writes a single email or the page behind the link, `lead-magnet` makes what a welcome series delivers, `social-campaign` turns issues into posts, `startup-launcher` holds the dates of a launch.
