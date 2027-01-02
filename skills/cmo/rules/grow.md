# The growth loop: judgment for each step

`mktg grow` keeps the order, the arithmetic and the record. This page is for the parts that need judgment.

## Finding what holds growth back

**Trigger:** "what is holding us back", "growth bottleneck", "what matters most", "what should I fix first", "only a few signups"

Work from the end: a leak near the end wastes everything before it. Save the answer with `mktg grow focus`.

| Ask, in this order | If the answer is yes, the focus is |
|---|---|
| Are customers leaving about as fast as they arrive? | `stay` |
| Do people try it or ask about it, then not buy? | `buy` |
| Do the right people arrive and do nothing? | `act` |
| Do too few of the right people know it exists? | `reach` |

- Compare the pace with the goal first. When the sums say the last month leads to 12 and the goal is 25, say so in those words, and look for a move big enough to matter.
- Small counts cannot prove a rate. Six sign-ups from 300 visits could be luck in either direction. When every count is small, the focus is usually `reach`, and the best evidence is a conversation: what did the last few customers do before they bought? Ask that with the first questions, not on its own later.
- "All our customers came through friends" is a `reach` answer. It says the product can sell and strangers have not been asked yet.
- Never quote an industry benchmark as this project's number. If you use one to think with, name the source and call it outside evidence.

## Choosing one move

**Trigger:** "marketing ideas", "give me ideas to grow", "what else could we try"

Write down three, then recommend one. Save why the other two lost in `ruledOut`; it is where the next choice starts. Compare them on four things:

1. **Does it act on the focus?** A new blog does not fix people who leave.
2. **How soon will the number move?** With under about 100 customers, talking to people directly usually shows a result in days. Search takes months.
3. **Does it fit?** The owner's hours this week and their money this month, counting their time to review and answer replies.
4. **What do they already have?** Customers who would vouch for them, a waitlist, a talk they gave, a change that shipped last week.

The best clue is usually what the last customers did just before they bought. If they came the week something broke, be where people look when it breaks.

In a code project, look at what shipped since the last move (`git log --since`). A change customers can see is a reason to write to them. A refactor is not.

Then argue against your own choice: what is the most likely reason it fails? If that reason is stronger than the evidence for it, pick the next one. When the move costs money or takes more than a week of the owner's time, give the goal, the numbers and the move to a new agent with the `strategy-reviewer` brief, and ask only for the case against. Show the owner the best objection with your answer to it.

Set the test before the work: what you will count, from what to what, by when, and the result that ends it. "More awareness" cannot be counted, so it is not a test.

Give both halves of a share: 21 free pages `from`, 1,900 visits `outOf`. Without the visits, a busy month looks like a better page. Write null when the count is not a share of anything.

One change at a time on a step everyone passes through, such as a home page or a checkout. Moves that bring people from different places can run side by side when each has its own count.

## The plan

There is one plan for all of marketing, and `mktg grow --json` carries it as `plan`. What a teardown, the search check, the AI answers or your own results call for goes in as a move with `mktg grow propose --input`, with its `source` and its proof. `mktg seo fixes` and `mktg aeo fixes` have theirs ready under `move`. Send the same id again to change a move: its answer is kept while its words stay the same. With an agreed move waiting, `mktg grow move <its id>` comes before any idea of your own.

## Agreeing the message

Three lines the owner can read in ten seconds:

> **For:** parents who want one quiet hour on a Saturday
> **It says:** children's pottery, 10 to 11, and you can leave them with us
> **Proof:** 25 families come every week

The three lines are saved with the move, so the page and the next session show the same words. If they change a line, save it with `mktg grow message` and show all three again. With no proof yet, write "none yet": the work can then describe what the product does and may not claim results.

## Handing work to a skill

Load it with `mktg run <skill> --with-context --json`. For the move's own skill, `brief` carries the first three of these and the lessons so far. Where the skill's own folder, tone, length or score says otherwise, the brief wins, and nothing it answers is asked again.

- The move: its name, and the folder `marketing/<move-id>/` for every file.
- The agreed message, word for word, and its proof.
- The limits the owner set, and the words and names in `neverSay`. The copy check refuses those words. It cannot judge the rest of a limit, so the reader and you must.
- What finished means: which files, how long, where it will appear.

A real example persuades more than a description of one. Ask the owner for a screenshot, an invoice, a real incident, a photo of the class.

The skill returns the files, what it could not check, and any claim it left out for lack of proof. Pass the last two on to the owner with the work.

Before you save `made`, a reader who did not write it goes through it: a new agent with the `content-reviewer` brief, given only the files, the three agreed lines and the limits. `rules/sub-agents.md` says how to start one, and what to do where you cannot. Ask them which claims the proof does not cover and which line breaks a limit. Fix what they find, and save who read it and what they found in `review`. Look at pages and pictures at phone width as well as desktop. While Studio is open, `mktg show <page> --as <you> --dry-run` finds what is cut off, covered or missing on a page at both.

The copy check catches customer counts outside the proof, and words the owner ruled out. It cannot tell whether "the best in town" or a quoted customer is true, so `approve` lists those lines. Show them to the owner beside the proof.

When the owner dislikes a word ("I'm sick of seamless"), save it with `mktg grow avoid`. From then on `mktg lint copy`, `grow made` and `start week` refuse it. A post or a campaign that says it all the same always waits for their yes, with the word beside the question.

## Putting it out

Saying it is out is a claim too. Open the page, the post or your own copy of the email, read it there, and save what you saw. A queue, a draft or a commit that has not deployed is not out.

## While a move is out

News that comes before the date goes in with `mktg grow progress`: what happened, the count so far, and from how many tries. Tell the owner what it suggests, and that it is early. The result is judged on its date, as soon as the target is reached, or with `endEarly` when the agreed stop has been met.

## When a check fails

Go back to where the fault is. Polishing the last step hides it.

| What went wrong | Go back to |
|---|---|
| The copy check or the reader found faults in the writing | `make`: fix the file |
| The reader cannot say who it is for or why to care | `message`: the words are unclear |
| The owner says "this isn't us" | `message`, and save their reason with `mktg brand append-learning` |
| It went out and few people saw it | `move`: the place was wrong. Keep the message |
| Many saw it and nobody acted | `message` in the next move: the words or the offer were wrong. Keep the place |
| They acted and did not buy | `focus`: it has probably moved to `buy` |
| You cannot tell | `numbers`: fix the counting before making anything else |

## Reading a result

**Trigger:** "did it work", "did last week's posts do anything", "was it worth it", "how did the campaign do last week", "what did we learn", "our posts get no likes"

- Read the numbers first: `mktg outbox results <id>` for a post, `mktg grow measure` for a move. In Studio, `result.add` keeps a number you read elsewhere, `result.learned` what it taught.
- Count the same thing, from the same source, over the same number of days. Give the tries it came from, so the share can be compared.
- Ask where the new ones came from, and how many went on to pay. More sign-ups that never pay is a new leak, not a win.
- `mktg grow` calls a result clear when it rests on 20 tries or more and the change is bigger than luck would make. Anything else is an early sign. An early sign is worth following once more. It is not worth a rule.
- When a move worked, do it again before inventing a new one, until it stops working.
- Write the lesson as an instruction: "Let people try the clay before you mention the price." "Engagement was lower than expected" teaches nobody anything.
- When something else changed the same week, such as a holiday or a price, say so in the lesson.

### Why one post did well or badly

**Trigger:** "why did this post do badly", "why did this post flop", "which of our posts did best"

Compare it with this owner's own usual, never with a number from outside.

1. `mktg outbox --json` lists what went out (`state: "sent"`, with `sendAt`), and `mktg outbox results <id> --json` reads one post. Their usual is the middle value of at least three earlier posts of the same kind on the same platform. All of them, this one too, have been out for a week or more.
2. With fewer than three, or in its first week, say "too early to tell" and give the numbers. No verdict, and no reason why.
3. With enough, say where to look. These are places to look, not causes:

   | Against their usual | Look at |
   |---|---|
   | Seen much less, liked as often per view | The topic, and the day and hour it went out |
   | Seen as usual, fewer reactions | The words |
   | Better in both | What this one did that the others did not. Try that once more |

4. Views come from X, Threads, Instagram and YouTube only. Elsewhere, compare the reactions. A number that is missing is unknown, not zero. `NO_RESULTS` often means the person posted it by hand: ask them what they see on the platform.
5. For short-form and X, judge the format, not one post: `mktg scorecard --json`. Prefer watch time, completion and saves over likes. Keep a rotation. A format with fewer than three counted posts has no verdict. Do not retire it on one or two posts.
6. To reuse a past clip, rank the inventory: `mktg inventory --rank-by bookmarks-per-impression --json`. A missing count stays unknown.

### When a lesson becomes a rule

It needs three different posts behind it, each named in the lesson, and the owner's yes. Until then write it down as something to try next. Three newer posts that say the opposite end the rule: tell the owner, and add a lesson that says it no longer holds (`mktg brand append-learning`).

## Coming back after a break

**Trigger:** "where were we", "where did we leave off", "catch me up"

`mktg cmo brief --json` first, always. Tell the owner in three lines: the goal and today's number, what is out and when its result is due, and the first thing in `today`. Offer nothing else until they answer.
