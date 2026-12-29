# The Weekly Message

One short message a week, written beforehand, to somebody who already knows the owner. The page has it ready and addressed. They add a line of their own and press Send, in their own email or as a text message. Five minutes, no followers, no budget.

**Do customers come back at a rhythm** (grooming, hair, cleaning, a yearly service, a refill)? Then begin with whose turn it is, below: it brings the next booking, and the one message a week goes along beside it.

It suits a person who works alone and whose customers come through people. Companies that do not know them are `lead-generation`. A letter to subscribers is `email-sequences` (Recurring Newsletter Mode).

You write the messages. The rest is in `assets/weekly-message/`: a program that picks each week's message and person, the page, and two lists for the owner. Do not write your own program.

## 1. Set It Up

1. **Settle six things:** what they sell and to whom, their country, the language of their customers, whether they can take more customers, who sends them customers today, and whether they write to customers by email or by text. Nobody there to ask? Write what is true in every country, and put what you assumed into your answer.
2. **Copy the four files** of `assets/weekly-message/` to `marketing/weekly-message/`, in a folder that stays where it is.
3. **`people.txt`:** give the headings the words of their trade. For a florist the first is "Wedding venues and planners". Keep the lines at the top. The owner writes the names. Somebody with a mobile number and no email gets a text message.
4. **`my-details.txt`:** fill in what you know. The last line of every message stands here, and a short one for texts, both in the language of the customers. A line you add, such as `Price list: https://...`, can be used in a message as `{price list}`.

An owner who does not read English gets `page.html` in their language too: translate its words and set `lang`.

## 2. Write the Messages

In `messages.md`, next to the program:

```markdown
## Who asks for better coffee
to: people who send you customers
true: You deliver to offices, and you can take on more of them.
subject: Offices with bad coffee

Hi {name},

[something you remember about them]

You fit out offices, so you hear people complain about the coffee. When somebody does, send them to me. I bring a week of beans for nothing, and they decide after that.

Which kind of office are you working on at the moment?

## Before the summer break
to: all customers
use: 2027-06-14 to 2027-07-02
subject: Beans over the summer

Hello,

Closed for part of the summer? Tell me the dates and I stop your delivery, so that nothing goes stale. Staying open? Then there is nothing to do.
```

| Line | Means |
|---|---|
| `## ...` | Its name in the memory. Change the words of a message, never its name |
| `to:` | A heading of `people.txt`: one person at a time. With `all` in front: everybody under it at once. With `due` in front: each one whose turn it is |
| `true:` | What the message says about the owner. The page asks whether it is true |
| `use:` | Only in full weeks between two dates |
| `country:` | Only when `my-details.txt` names one of these, such as `UK, United Kingdom` |
| `topic:` | Two messages with one topic never go to the same person, such as two ways to ask for a review |
| `{name}` | Filled in from the lists. The buttons wait until nothing is missing |
| `[...]` | A line only the owner can write. Left empty, it disappears |

**Fourteen messages fill half a year.** Two for each kind of person and six for all customers:

| To | What moves them to answer |
|---|---|
| People who send you customers | Whom are you glad to get? Whom may I send you? What goes wrong before a customer reaches you? |
| Customers, one at a time | An honest review. An introduction to one kind of person they surely know |
| All customers | Something useful before a date in their year, a check they can do in ten minutes, what you need from them |
| Past customers | How is it going? What has changed since? |
| Asked but did not buy | Did you find somebody? What bothers you most about it? |

- **Each says something of its own**, in under 100 words, and ends with one question that a single line can answer.
- **Only what the owner told you.** No invented prices, years or results.
- **A date, a law or a limit** comes from an official page you opened today, with `country:` and `use:` on the message. Otherwise write it without.
- **Reviews:** ask in the order of the list. Google forbids asking only the happy ones, and any reward ([its rules](https://support.google.com/contributionpolicy/answer/7400114)).
- **Advertising mail has other rules in each country.** Look up theirs. The limits in the headings, two years after a purchase and six months after a question, are [Canada's](https://ised-isde.canada.ca/site/canada-anti-spam-legislation/en/getting-consent-send-email). Where mail needs a consent they do not have, the same words serve for a call.
- Full up? Leave out what asks for customers, and keep reviews and useful notes.

### Whose Turn It Is

The heading says the rhythm, and each line has the day of the last visit, or of the next one when it is booked:

```
Customers, every 6 weeks:
Ben, 555 010 0142, 2026-11-23
Mia, mia@home.example, 2026-12-08, every 8 weeks
```

Write two or three short wordings, so that nobody reads the same one twice in a row. No line in square brackets here, because each goes out with one press:

```markdown
## Six weeks are over
to: due customers
subject: Time for the next groom?

Hi {name}, it has been about six weeks. I have room on Tuesday and Thursday mornings. Which suits you?
```

- **In the week of their turn** the page lists them by name, the longest waiting first, twelve a week at most, and once for every visit. A booking needs notice? Write a week less into the heading.
- **It lives on the days.** Each Monday the owner names who came or booked, a photo of their diary is enough, and you write the new days and run the program. Without new days the list is empty after one round. The program names everybody who was told and still has the old day. Say this before they rely on it, and take the second way in part 4.
- **Whoever has not come for a long time** belongs under "Past customers", or the first weeks go to them.
- **How a text goes out:** the button opens it, addressed, where the computer can send texts, such as a Mac with Messages. Elsewhere they copy it by hand. Ask which one it is. A text carries the name, the business and the address in one line. A minus sign leaves the address out, where their law allows that.

## 3. See How Long It Lasts

```bash
node weekly.mjs --try 3,4,2,1
```

As many names under each heading as you will ask the owner for. It writes nothing and shows every week: who, which message, and where nobody is due. Mend empty weeks with another message or by asking for more names. **Promise the owner that number of weeks, for that number of names, and no other.** A person gets a personal message every 90 days at most, and all customers together one every four weeks, so ten names carry about 26 weeks and five names have empty weeks, whatever you write. Turns are not in these weeks: for them it says how many a usual week brings.

Then `node weekly.mjs`. It writes `this-week.html` and `reminder.ics`, and prints this week's message. Open the page once and read it as the owner will.

## 4. Switch It On

The page holds all planned weeks and turns to the right one by the date, in any browser, on any computer. It needs no program and no internet. So only one thing is missing: somebody has to open it on Monday. The owner chooses.

| Way | What they do | What it needs |
|---|---|---|
| Their calendar | Open `reminder.ics` once | Nothing. Ends when the messages end |
| You, each Monday | Say "switch it on" | A scheduled task on this computer (one in the cloud does not see the folder), the computer on, your app open, and Node: check `node --version` yourself |

The words for the task:

```
In <folder>, run: node weekly.mjs
Show me the message it prints, whole, and whom it is for. Then the way to this-week.html.
Last week has no answer yet? Ask in one line whether it went out, and record what I say with the command it prints.
It names people who were told and still have the old day? Ask me who came or booked, write those days into people.txt and run it again.
Four weeks or fewer left? Say so.
Send, post and change nothing else. After an error, show it and stop.
```

Names, details or messages changed? `node weekly.mjs` again. `plan.json` is its memory: the past stays as it was, and the coming weeks are planned anew.

## 5. While It Runs

- **A message without an answer counts as sent**, so nobody is asked twice. It did not go out: `later`, and it can come back. Never for this person: `skip`. Example: `node weekly.mjs later 2027-03-01`.
- **Somebody wants no more:** the word `stop` in their line, then `node weekly.mjs`, the same day. The page holds the old list until then.
- **Four weeks before the end,** ask which messages brought an answer and who came through whom. Drop the kinds that brought nothing, write new ones under new names, and show them first. What held goes into `brand/learnings.md`.
- **Most of them never went out?** Write no more. Ask what would suit the owner better.

## What the Owner Hears

The first message in full, before anything else. Then: what they write down and how many names, the one step that switches it on, how many weeks that gives, what you assumed, and how it stops (delete the reminder, or say so). Everything it needs from them stands there, not only in a file.
