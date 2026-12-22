# The growth loop: judgment for each step

`mktg grow` keeps the order, the arithmetic and the record. This page is for the parts that need judgment.

## Finding what holds growth back

Work from the end: a leak near the end wastes everything before it.

| Ask, in this order | If the answer is yes, the focus is |
|---|---|
| Are customers leaving about as fast as they arrive? | `stay` |
| Do people try it or ask about it, then not buy? | `buy` |
| Do the right people arrive and do nothing? | `act` |
| Do too few of the right people know it exists? | `reach` |

- Small counts cannot prove a rate. Six sign-ups from 300 visits could be luck in either direction. When every count is small, the focus is usually `reach`, and the best evidence is a conversation: what did the last few customers do before they bought? Ask that with the first questions, not on its own later.
- "All our customers came through friends" is a `reach` answer. It says the product can sell and strangers have not been asked yet.
- Never quote an industry benchmark as this project's number. If you use one to think with, name the source and call it outside evidence.

## Choosing one move

Write down three, then recommend one. Save why the other two lost in `ruledOut`; it is where the next choice starts. Compare them on four things:

1. **Does it act on the focus?** A new blog does not fix people who leave.
2. **How soon will the number move?** With under about 100 customers, talking to people directly usually shows a result in days. Search takes months.
3. **Does it fit?** The owner's hours this week and their money this month, counting their time to review and answer replies.
4. **What do they already have?** Customers who would vouch for them, a waitlist, a talk they gave, a change that shipped last week.

In a code project, look at what shipped since the last move (`git log --since`). A change customers can see is a reason to write to them. A refactor is not.

Then argue against your own choice: what is the most likely reason it fails? If that reason is stronger than the evidence for it, pick the next one. When the move costs money or takes more than a week of the owner's time, give the goal, the numbers and the move to `mktg-strategy-reviewer`, or a new agent, and ask only for the case against. Show the owner the best objection with your answer to it.

Set the test before the work: what you will count, from what to what, by when, and the result that ends it. "More awareness" cannot be counted, so it is not a test.

## Agreeing the message

Three lines the owner can read in ten seconds:

> **For:** parents who want one quiet hour on a Saturday
> **It says:** children's pottery, 10 to 11, and you can leave them with us
> **Proof:** 25 families come every week

If they change a line, change it and show all three again. With no proof yet, write "none yet": the work can then describe what the product does and may not claim results.

## Handing work to a skill

Load it with `mktg run <skill> --with-context --json`. For the move's own skill, `brief` carries the first three of these and the lessons so far. Where the skill's own folder, tone, length or score says otherwise, the brief wins, and nothing it answers is asked again.

- The move: its name, and the folder `marketing/<move-id>/` for every file.
- The agreed message, word for word, and its proof.
- The limits the owner set, and the claims they may not make.
- What finished means: which files, how long, where it will appear.

The skill returns the files, what it could not check, and any claim it left out for lack of proof. Pass the last two on to the owner with the work.

Before you save `made`, a reader who did not write it goes through it: `mktg-content-reviewer`, or a new agent given only the files, the three agreed lines and the limits. Ask them which claims the proof does not cover and which line breaks a limit. Fix what they find, and save who read it and what they found in `review`. Look at pages and pictures at phone width as well as desktop.

The copy check catches customer counts outside the proof, and banned claims. It cannot tell whether "the best in town" or a quoted customer is true, so `approve` lists those lines. Show them to the owner beside the proof.

## While a move is out

News that comes before the date goes in with `mktg grow progress`: what happened, the count so far, and from how many tries. Tell the owner what it suggests, and that it is early. The result is judged on its date, as soon as the target is reached, or with `endEarly` when the agreed stop has been met.

## When a check fails

Go back to where the fault is. Polishing the last step hides it.

| What went wrong | Go back to |
|---|---|
| The copy check or the reader found faults in the writing | `make`: fix the file |
| The reader cannot say who it is for or why to care | `agree`: the message is unclear |
| The owner says "this isn't us" | `agree`, and save their reason with `mktg brand append-learning` |
| It went out and few people saw it | `move`: the place was wrong. Keep the message |
| Many saw it and nobody acted | `agree`: the message or the offer was wrong. Keep the place |
| They acted and did not buy | `focus`: it has probably moved to `buy` |
| You cannot tell | `numbers`: fix the counting before making anything else |

## Reading a result

- Count the same thing, from the same source, over the same number of days.
- `mktg grow` calls a result clear when it rests on 20 tries or more and the change is bigger than luck would make. Anything else is an early sign. An early sign is worth following once more. It is not worth a rule.
- When a move worked, do it again before inventing a new one, until it stops working.
- Write the lesson as an instruction: "Let people try the clay before you mention the price." "Engagement was lower than expected" teaches nobody anything.
- When something else changed the same week, say so in the lesson.

## Coming back after a break

`mktg grow --json` first, always. Tell the owner in three lines: the goal and today's number, what is out and when its result is due, and the one next step. Offer nothing else until they answer.
