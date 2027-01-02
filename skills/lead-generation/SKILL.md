---
name: lead-generation
description: "Find and qualify ICP companies from public pages, Firecrawl, or treg, draft targeted outreach messages, and plan reply follow-ups. Answers: who to write to and why now? For opt-in freebies, see lead-magnet."
allowed-tools:
  - Bash
  - Read
  - Write
  - Skill
  - WebFetch
  - WebSearch
license: MIT
metadata:
  version: "0.4.0"
  user-invocable: true
  openclaw:
    emoji: 🎯
---

# Lead Generation

Five companies with a reason to hear from you this week beat a list of five hundred. The person says who they sell to and says yes. You do the rest.

Everything lives in one table, `marketing/leads/`, which stays out of Git. `mktg leads` and the page Leads in Studio show the same one.

## On Activation

1. Run `mktg leads --json`. Is `states.answered` above 0? Begin with [Somebody Answered](#somebody-answered): neither `today` nor `next` shows those companies. After that, `today` is who to write to and the first of `next` is the one thing to do now. Do that, then run it again. A second one belongs to another part, such as the set-up, and can wait.
2. Read `brand/audience.md`, `brand/positioning.md` and `brand/competitors.md` if present. All optional.
3. An older list in `marketing/leads/*.csv`? `mktg leads bring <file> --json`, then `mktg leads keep --json`.
4. `agree`, `sender`, `sent` and `delete` are the person's. Each answers `NEEDS_YES` first: show them `error.yes.leaves`, and when they said yes, run `error.yes.command` with their name and exact words.
5. Every step takes `--dry-run`. `mktg leads <step> --help` shows what goes in. No source connected? Make the [short list](#short-list-by-hand). Never stop at "no key".

## Somebody Answered

**Trigger:** "they replied, what now", "somebody answered my email", "someone wrote back", "what do I say to this reply"

One person who answers is worth more than ten new names, so this comes before any new message.

1. A new answer: ask for the words they wrote, then `mktg leads mark` with `answered` and a `note` of what they want.
2. The ones from before: `mktg leads list --state answered --json`, then `mktg leads show <id> --json` for each. Only `show` has the note.
3. First whoever waits for something the owner promised, then whoever asked something, then the rest.
4. Take the one step below. Write the reply in the chat, ready to copy, and the person sends it. Not with `mktg leads write`: it is made for first messages and refuses another one within 7 days of the last one sent.
5. Then mark again. A new note replaces the old one, so carry over what still holds.

| They | The one next step |
|---|---|
| Want it | The one question that is still open, or two times to talk |
| Ask for something | Put what exactly and by which day into the note. Make that thing first, then the reply |
| Know somebody | Ask them to introduce you. Never write to the third person unasked |
| Are friendly, no more | One question about a real problem they have. It is an answer, and no customer yet |
| Say later | `not now`, with the day they named in `until`. Without one they come back after 90 days |
| Are the wrong person | Ask who is right. No guessed address |
| Say no | `mktg leads no <id>`, and no reply that argues |

What the reply says about price, dates or features comes from `brand/` or from the owner. If neither says it, ask the owner before you draft. Silence is not a no: see [Follow](#follow).

## Who Fits

One sentence: what they are, where, how big, what makes them need this now. Then up to 8 checks that a table can answer, and who to leave out (competitors, customers they have). A check's `column` can be a question in plain words: the table gets a column for it.

`mktg leads who --input '{"who":"Small roasters in Ontario that sell online","checks":[{"say":"Under 50 people","when":{"column":"people","is":"less than","than":50},"worth":"must"}]}' --json`

Use `must` for one or two at most: whoever fails it is left out. Read the sentence and the checks to the person, and correct what they correct. Their yes comes after [ten real companies](#ten-first), even when `next` asks for it now.

## Find

`mktg leads find "20 roasters in Ontario that sell online" --dry-run --json` shows how the sentence was read and what it costs. Correct a word with `--input`, then run it without `--dry-run`. It stops with `NEEDS_YES`: show the person what it names and the price, and after their yes run the command it suggests as it stands, with their name and their words in it. Nothing is saved before `mktg leads keep`.

- Other ways to begin, with `way`: `similar` (companies like their best customer), `news` (a topic), `people` (a role).
- Search for the page that lists them, not for the thought behind it. "Indie developer tools" finds lists, "tools by founders without marketing" does not. The checks sort out the rest.
- Ten first, and [test them](#ten-first) before you look for more.
- For a longer list, search again with another town, trade or word. Doubles are left out.

## Ten First

A sentence sounds right until it meets real companies. So before money is spent on filling the table, find out whether the checks sort the way the person would.

1. Keep ten to twelve: clear fits, clear misses and doubtful ones. Only fits came back? Add a chain, a competitor or one that is too big. A test without misses shows nothing.
2. Open each one's own site and write down for yourself what each check says: yes, no, or not on the page.
3. Show the names, each with one line of what its page shows, and keep your own verdict back until they answered. They say yes or no to each and one word why, going by the page: a check cannot see what only they know.
4. Show only the ones where the checks say something else, and which check did it. Repair that check or the sentence with `mktg leads who`. Never talk the person out of an answer so that the result looks better.
5. Now their yes: `mktg leads agree`. Then the price, then [Fill In](#fill-in). Any later change to who fits needs their yes again.
6. Mark each one they threw out with `mktg leads mark`, `out`, and their reason as the note. It stays in the table, costs nothing when that is filled, and does not come back as new in a later search. `leaveOut` in `mktg leads keep` keeps no reason. The same reason three times becomes one question: "Shall I leave agencies out from now on?"

## Short List by Hand

**Trigger:** "find agencies we can pitch", "who could we sell to", "make a list of companies to contact"

Works with no key and no account.

1. **Ask for the owner's own contacts first.** Past customers, people who asked about it, former colleagues. Someone who knows them is likelier to answer.
2. **Then pages that already list such companies:** a trade association's members, an event's exhibitors, a local directory, a competitor's customer page. Read them with `firecrawl_search` and `firecrawl_scrape`, or the app's own web search and page reader.
3. **Open each company's own site.** It exists, still trades, and fits the sentence, or you leave it out.
4. **Add 10 to 25** with `mktg leads add`: the name, the site, `url` (the page you found it on), and a `signal` when something happened there, with the page that says so.

Without the command, write `marketing/leads/{company}_leads_{YYYY-MM-DD}.csv` with `company_name`, `website`, `why_fit`, `icp_fit_score` (1 to 10), `contact` (a name), `email`, `source_url`, `how_known`, `checked_on`. `mktg leads bring` reads it later.

Could not open any page? Say so. Leave the table empty and do not fill it from memory.

## Fill In

Each column is a question: `mktg leads column "Do they ship to the US?" --json`. Ask only what a check or a message needs.

1. `mktg leads fill --dry-run --json` says the price, and `mktg leads fill --json` answers `NEEDS_YES` with it. Tell the person, and after their yes run `error.yes.command` with their name and words. It stops at the limit they set for each source, and only they raise it.
2. Firecrawl reads the company's own site. treg answers what is not on it: size, open roles, tools, news. Both are asked at once.
3. A cell marked `open` waits for you: `mktg leads show <id> --json` has the text of the pages. Answer with `mktg leads answer`, the page and the sentence that shows it. A `quote` that is not on the page is refused. When nobody can open the page, the answer is kept as a guess, and `why` says so. Nobody knows? Answer `null`.
4. A cell marked `differs` has two answers. Open both pages and say which is right. Never pick one silently.

A company is checked when its own site says the same. "Its own site does not agree" means look before anybody writes.

## Write

Only for the companies in `today`. Use `direct-response-copy` when a draft is flat.

- Begin with what you saw at their company, then the one thing that helps them, then one easy question. Under 130 words. No attachment, no link they did not ask for.
- `why` is why now, in one line. The person reads it first.
- An address comes from a page they published, or from the person: `mktg leads contact` checks that page. No address there? Use the form on their site.
- `mktg leads write` adds who writes and how to say no. The person says that once: `mktg leads sender`.

**You send nothing.** The person reads the message, sends it from their own mail, and says so: `mktg leads sent`.

## Follow

- No answer after 7 days: one more message with something new in it. Never a third.
- They answered: [Somebody Answered](#somebody-answered). They bought: `mktg leads mark` with `customer`.
- They ask to be forgotten: `mktg leads forget <address> --confirm`. They never come back into the table, and neither does a company that said no. When the answer names something under `look`, show it to the person: it may still speak of them, and mktg left it as it was.
- After ten messages, read `learned` in `mktg leads --json`. What the answers have in common goes into who fits, and into `brand/learnings.md`.
- Rows that nobody touched for a year are offered for deletion.

## People

- Companies first. A person only when a message needs one: name, role, the work address they or their company published, and the page.
- **Never guess an email.** No `first.last@company.com`. A wrong guess bounces or reaches the wrong person.
- No private phone numbers, home addresses or private accounts. Nothing about health, faith, politics, family or money.
- Open only pages anyone can read. Do not sign in to scrape a list.
- The rules on writing to strangers are the person's to know. In Canada that is CASL: consent first, or an address the business published without a "no" beside it for something that fits their work, always with who writes, a postal address and a way to say no. The EU, the UK and the US have their own. Say this once, and do not call it legal advice.

## Sources

| Source | Without it | How the person connects it |
|---|---|---|
| Firecrawl | A daily limit of pages, or your app's own web tools | `mktg doctor --json` says how |
| treg | What the companies' own sites say | A token in Studio, on the page Sources. Or in an app with connectors: `https://treg.to/mcp/` |

They type a key into Studio, never into the chat. Signing in, paying and setting a limit are theirs.

## Anti-Patterns

| Anti-pattern | Instead |
|---|---|
| New messages while an answer waits | The answer first. They already gave you their time |
| Twelve columns because they are possible | The three that decide |
| A guess written as a fact | `guess: true`, or `null` |
| The same letter with another name in it | One thing you saw there, or no message |
