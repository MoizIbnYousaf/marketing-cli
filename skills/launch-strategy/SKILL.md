---
name: launch-strategy
description: "Plan a product launch, a big new feature or a beta: who hears of it and from whom, what has to be ready, the days before, the day itself and the week after. Answers: is this ready for a big launch or a quiet one, which channels move first, and is it worth announcing at all? For directories and the Product Hunt day, see startup-launcher. For one page that explains the launch to others, see marketing-brief."
category: strategy
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
  - brand/learnings.md
writes:
  - marketing/launch/plan.md
  - marketing/launch/checklist.md
metadata:
  version: 1.3.0
---

# Launch Strategy

A launch is one day that gives people a reason to look now. This skill decides who hears of it, from whom, what has to be ready, and what happens in the week after. It ends in a plan one person can carry out.

## On Activation

1. Read `brand/voice-profile.md`, `brand/positioning.md`, `brand/audience.md` and `brand/learnings.md` if present. No brand files? Go on with what the person told you.
2. In a project with `mktg`, run `mktg grow --json`: the goal, the hours a week, what the owner ruled out, and any launch that is out already.
3. Is it a plan they need? Listings on directories, a Show HN post and the hours of a Product Hunt day belong to startup-launcher. A one-page brief to pass around belongs to marketing-brief.
4. Ask in one message only for what is missing: what is new, by which day, who would hear of it today (people on the list, followers, people they know by name), and the one thing a visitor should do. They do not know? Take the smallest honest number and write it into the plan as an assumption.

## Classify the Launch

| Launch | How you know | Do |
|---|---|---|
| New product, no audience | No list, no following, first launch | Talk to people directly and borrow an audience, with one email list to keep whoever shows up |
| New product, existing audience | A list or a following that answers | Tell them first, then ask them to pass it on |
| Big new feature | Customers can do something they could not do before | Two weeks: customers first, then the places where they found you |
| Small update | A fix, a setting, a nicer screen | One line in the changelog, one email to whoever asked for it. No launch plan |

## Is It Ready?

Look before you set a day. Each "no" moves the day or makes it a quiet release to a few people.

- Somebody who never saw it did the main thing without help. Watch one person do it. The maker cannot see what is unclear.
- Signing up and paying work from start to end on a phone, with a real address.
- The one count that decides is being counted: `conversion-tracking` sets it up.
- There is one true thing to show: a customer who agreed to be quoted, a result, or the product at work. None yet? Say that it is new. Never write "loved by hundreds".

## Channels: Owned, Rented, Borrowed

**Owned** is what you can reach without asking anybody: an email list, your customers, your site. **Rented** is a place with its own rules, such as X, LinkedIn or a marketplace. **Borrowed** is somebody else's audience: a newsletter, a podcast, a community, a partner. Whatever the channel, it should end in an owned one, or the day is over when the day is over.

| Audience Size | Focus | Why |
|---|---|---|
| < 1,000 | Direct conversations + one Borrowed channel (a community, newsletter or partner your buyers already follow), all leading to one email list | Posting to your own empty channels reaches nobody. The email list is where you keep people, not where you find them |
| 1K - 10K | Owned first, then one Rented channel | The list can now answer and share; add reach where it already responds |
| 10K+ | All three | Use what you have, then add partners and press |

To find the borrowed one, ask the last few customers what they read and whom they ask. Then read those pages (`firecrawl_search` and `firecrawl_scrape`, or your own web search) and name three by name, with who runs each and what their readers would get from it. A pitch is one message from the owner to one person. You write it and they send it.

## Five Steps to an Open Launch

**Trigger:** "how should we launch this"

Take them in order, and skip one only when its last column is true already. The days depend on the product. The last column does not.

| Step | What happens | Go on when |
|---|---|---|
| 1. Friends | Five to ten people with the problem use it while you watch | The main thing works without your help |
| 2. First strangers | A page with one field for the email address. You invite people one at a time and ask each what they expected | One of them comes back without being asked |
| 3. Early access | Invitations in small groups. Charging begins. You ask whether you may quote them | Somebody paid, and the same complaint stopped coming |
| 4. The day | Everything opens at once, to everybody in the channels above | The day is over |
| 5. The week after | Answers, fixes, a second message, and the count against what you hoped for | The next move is chosen from what you saw |

[references/launch-timeline.md](references/launch-timeline.md) has this as dates for one week, three weeks and eight weeks. Read it when you put days into the plan.

## Product Hunt Launch Strategy

Its visitors make and collect new software. Worth a day when your buyers are like that. A program for dentists finds no dentists there, and one newsletter for dentists does more.

- **Before:** the owner's account is used and older than the launch, the pictures show the product at work, and people who know it have been told the day.
- **On the day:** the owner is there from the first hour and answers every comment. Ask for opinions, never for votes: that breaks the rules there and can sink the listing.
- **After:** write to everybody who left a question. Many only look on that day, so the page has to offer them the email list.

The listing, the first comment and the hour plan are the work of startup-launcher.

## What to Announce

**Trigger:** "is this worth announcing"

Ask what a customer can do tomorrow that they could not do yesterday.

| The answer | Tell |
|---|---|
| Something people left or did not buy for | Everybody, and first the ones who asked for it, by name |
| Something that saves some of them time | Those, by email and inside the product |
| Nothing they would notice | The changelog |

Several small things in one month make one honest announcement. Five in one week teach people to look away.

## Write the Plan

Write `marketing/launch/plan.md`:

```markdown
# Launch: [name], [day]

- **For:** [who, in one line]
- **It says:** [the one thing]
- **Proof:** [what shows it is true, or "none yet"]
- **What counts:** [the one count, from what to what, by which day]
- **We assume:** [what nobody confirmed]

## Channels
| Channel | Who it reaches, and how many | What goes out | Day | Who sends it |

## Days
[from the timeline: day, what, who, how long it takes the owner]

## If it stays quiet
[by which hour or day, which count, and what you do then]
```

And `marketing/launch/checklist.md`: only the lines of [references/launch-checklist.md](references/launch-checklist.md) that apply to this launch, each with who does it.

Check it before you show it:
- The owner's hours in the plan fit into the hours they have. Count writing back to people. It is the biggest part.
- Each channel has a name, a number of people and a day. "Social media" is none.
- Every number and quote in the texts has a source.

Then show the owner the four lines at the top, the channels and what you need from them. With their yes it goes into the one plan of the project: `mktg grow --json` says which step is next, and `mktg grow move` saves the count, the day and the result that ends it. Posts, emails and listings each need their own yes when they are ready to go out.

## When It Stays Quiet

| What you see | Most likely | Do |
|---|---|---|
| Few visitors | The channels did not carry it | Write to twenty people by hand before you post again |
| Visitors, no sign-ups | The page does not say what it is, or not to them | Show it to somebody for five seconds and ask what it does. Rewrite the first screen |
| Sign-ups, no use | The first step is too big | Call three of them. Do the first step for them |
| Use, no payment | The free part is enough, or the price comes as a surprise | Ask what they would miss if it was gone tomorrow |

Below about a hundred visitors none of these is a finding. Say so.

## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|---|---|---|
| Six channels at <1K people | Each needs answers on the same day, so none gets them | Write to people directly and borrow one audience |
| A plan for a small update | It costs a week and teaches people that your news is not news | A line in the changelog |
| A day set before a stranger tried it | The first visitors meet the bug, and they do not come back | Watch one person first |
| Counting likes | They do not pay and they do not return | The one count from the plan |

## Related Skills

- **startup-launcher**: directories, Show HN and the Product Hunt day.
- **email-sequences** and **social-campaign**: the emails and the posts.
- **page-cro**: the page they land on.
- **referral-program**: when the first customers are happy, let them bring others.
- **competitor-alternatives**: comparison pages for the week after.
