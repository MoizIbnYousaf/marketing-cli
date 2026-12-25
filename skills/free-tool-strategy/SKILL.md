---
name: free-tool-strategy
description: "Choose and plan a free tool people search for or pass on: a calculator, checker, generator, converter or template that leads visitors to the product. Finds out whether it is worth building before anyone builds it, then writes the plan, the page and the way to the product. Answers: which small tool should we build, is it worth the days, and how do we get leads from it? For a PDF or checklist in exchange for an email, see lead-magnet. For many pages from one pattern, see seo-machine."
allowed-tools: []
---

# Free Tool Strategy (Engineering as Marketing)

A free tool works when a future customer has a small question, types it into a search box or asks a colleague, and your page answers it in a minute. Most free tools fail before the first line of code: nobody asks the question, or those who ask never buy. So the choice gets most of the time here, and the first version a day or two.

## On Activation

1. Read `marketing/free-tool-strategy/plan.md` if present, and go on from there.
2. Read `brand/audience.md`, `brand/positioning.md`, `brand/keyword-plan.md` and `brand/creative-kit.md` if present: who it is for, what the product does, what they search for, how it should look.
3. Without them, ask in one message: who buys, what the product does for them, and which sum, check or text they do by hand again and again. Then start.

## Step 1: Collect the Questions

Look for small things the buyer does right before they need your product. Sources, best first:

1. What customers ask in support and in first talks: "how many do I need", "what would that cost", "is mine right".
2. The table or text file they send around. A spreadsheet people pass on is a tool that nobody has built yet.
3. Forums and groups where they meet. Search with `firecrawl_search`, or your own web search, for "[their task] spreadsheet", "how do I calculate [thing]", "[thing] template".

Write ten down, in their words.

## Step 2: Match to Buildable Tools

**Trigger:** "build a calculator people will share", "a small free app that brings visitors"

| They want to | Tool | How long to a first version |
|---|---|---|
| Know a number before they decide | Calculator | Hours |
| Turn one thing into another | Converter | Hours |
| Start from something half done | Template, or a generator that fills it in | A day |
| Know if theirs is right | Checker, with what to repair | Days. It needs rules that are right |
| See how the product feels | A small part of it, open to all | Days. Only when that part can stand alone |

Then strike out, in this order. What remains is a short list:

1. **Would somebody who needs this ever buy from you?** A word counter brings many people and no customers. This question comes first, because nothing later repairs it.
2. **Can it be right without upkeep?** Tax rates, prices and rules change. A wrong answer with your name on it is worse than none.
3. **Is it safe to answer?** Health, law and money: say what it can and cannot tell, and leave out what needs a professional.
4. **Can you be better than what is there?** See the next step.

## Step 3: Is Anybody Looking?

**How many search for it.** `mktg seo ideas "<the words they type>" --dry-run --json` says what the lookup costs. After the owner's yes, without `--dry-run`, it gives the searches a month. No key, no account: look at what the search box completes and at the questions people ask on the results page. Write "not measured" where you have no number.

**What they find today.** Search for it and open the first five results with `firecrawl_scrape`, or your own page reader. Use the tools as a customer would. Note: does it want an email first, how many fields, is the answer clear, is it for your sort of customer?

How few searches are too few depends on what a customer is worth:

```
Customers a month = searches × share that comes to you × share that tries the product × share that pays
300 × 10% × 5% × 20%  = 0.3 a month, about 4 a year
```

Four customers a year at $9 a month hardly pay for two days of work. At $300 a month they do. These shares are guesses: write them down as guesses, and count the real ones later.

**Is it something people pass on?** Then searches matter less. Ask five customers "would you use this, and who would you send it to?" A name is a yes.

**Go or stop:** go when somebody who could buy needs it, you can be clearly better in one thing, and the sum or five names speak for it. Otherwise say plainly that a guide does the job, and which one. That goes to seo-content.

## Step 4: Design It

- **The answer comes without an email.** The email is for something more: the table to keep, the long version, a reminder. Say what they get, and what mail follows. Asking first sends them back to the results page.
- **As few fields as it can do with**, with sensible values already in them, so there is an answer on the screen from the start.
- **The answer is a sentence**, then the number: "You need 3 people on Saturdays." Then what it means and what to do.
- **Show how it calculates.** People check, and it is what others link to.
- **Something to pass on:** a link that opens with their numbers. Nothing personal in that link.
- **It works on a phone**, by keyboard, and without a sign-in.
- **What they type stays with them**, when it can be worked out in the browser. Say so on the page, only if it is true.

One HTML page is enough for most of these. It is quick, costs next to nothing, and still works in three years. Take the framework of the site when the site has one.

## Step 5: The Way to the Product

One link, right under the answer, about what comes next for this person:

| After the answer they have to | The link says |
|---|---|
| Do it again next week | "Harbor Notes does this for you every Monday" |
| Do something about it | "Here is how to repair the three red ones" |
| Show it to others | "Share it with your team" |

It has to be true and to follow from the answer. No window that covers the result.

## Step 6: The Page

```markdown
Title:  Staff calculator for cafés: how many people per shift
Says:   Type in your guests per hour and see how many people you need. Free, no sign-up.
Address: /tools/staff-calculator

# How many people do you need per shift?
[the tool, with an answer already in it]
[the link to what comes next]

## How it is worked out
[the sum, in words, where the numbers come from, and the day you checked them]

## When it is wrong
[what it does not take into account]

## Questions
[the ones people really ask, two to five]
```

"Used by 10,000 cafés" belongs there on the day it is true. Until then, leave it out. Link to it from your pages on the same subject, and from the front page or the footer.

## Step 7: Get It Out, Then Count

Build it, then try it with three people who do not know it, without helping. Repair where they stop. Then tell those who asked the question: the five customers, the forum thread where it fits and the rules allow it, whoever keeps a list of such tools. Each post and message needs the owner's yes. off-page-seo and social-campaign have the rest.

Count: opened, got an answer, went on to the product, became a customer. conversion-tracking sets that up. Put it into the plan with `mktg grow move`, with the number that means it worked, the day, and what ends it. Searches take months. What people pass on shows in two weeks.

| What you see | Do |
|---|---|
| Opened, no answer | Fewer fields |
| Answers, nobody goes on | Another link, or the wrong tool for your buyers |
| Nobody comes | The title and the words they search for, then links from others |
| Customers come | A second one for the same people |

## Output

`marketing/free-tool-strategy/plan.md`, one page:

```markdown
# Free tool: [name]
**Build it?** [yes, no, or a guide instead, and the reason in one sentence]
**For:** [who, and the question in their words]
**Found:** [searches a month or "not measured", what the first five offer, what is missing there, day]
**The sum:** [customers a month, with each guess marked]
**First version:** [fields, the answer, how it calculates, what it leaves out, days of work]
**Then:** [the link, and why it follows]
**The page:** [title, text, questions]
**Counts as a success:** [number, day] **Ends when:** [ ]
**Looked at and left out:** [tool, why]
```

Asked to build it as well? Build the first version from this plan, check three answers by hand, and show it before it goes online.

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| The tool with the most searches | The visitors want the tool, and nothing you sell | Start with who buys |
| An email before the answer | They go back and take the next result | The answer first |
| A small product | Weeks of work, and then upkeep | One question, one or two days |
| The same as the first result | There is no reason to rank it or pass it on | Better in one thing that matters to your buyers |
| Invented numbers of users | It is untrue, and it is found out | How it calculates, shown openly |

## Related Skills

- **lead-magnet**: something to download for an email.
- **keyword-research**: what they search for, all of it.
- **page-cro**: when visitors do not go on.
- **seo-content**: when a guide does the job.
