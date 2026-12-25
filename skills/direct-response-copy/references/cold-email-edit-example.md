# Direct-Response Copy: Cold-Email Mode, Edit Mode & Worked Example

## Mode: Cold-Email

To one person who has never heard from you. It reads like a note from somebody in the same trade who saw something, and it is over in half a minute.

### Before you write

Take one company at a time. You need:

1. **Something you saw there**, from the last weeks, on a page you can link: a job they advertise, a second shop, a page that no longer works, something they said.
2. **Why that means they have the problem you solve.** When you can take out the first sentence and the rest still makes sense, the first sentence is decoration. "Loved your post" is decoration.
3. **One fact that says you can help.** From the list of proof, never made up.
4. **The smallest thing to ask for.** An answer to a question. A meeting is too much for a first note.

`mktg leads show <id> --json` has all of this when the company is in the table. No reason to write today? Then do not write today.

**May they be written to?** Rules differ from country to country, and in many a private person must have agreed first. Only an address they published themselves or gave you. The message says who writes and how to say no: `mktg leads write` adds both, once the person has said it with `mktg leads sender`.

### The note

- Under 130 words, better under 80. No picture, no attachment, no link they did not ask for.
- What you saw, what it probably means for them, what you do about that, one easy question.
- "You" more than "we". No "I hope this finds you well", no name and job as the first line.
- **Subject:** two to four words that somebody inside the company could have written, such as `second shop` or `monday deliveries`. No promise and no first name. Never `Re:` when there was nothing before.
- To the head of a company shorter still. To somebody technical more exact, with nothing they have to translate.

### Afterwards

**You send nothing.** The person reads it, sends it from their own mail, and says so: `mktg leads sent`.

No answer after seven days: one more note, with something new in it, such as an answer to a question others asked, or an example like them. "Just checking in" gives them nothing. After that, stop. They say no: `mktg leads no <id>`, and nobody writes to them again.

**When nobody answers at all**, look in this order: were they the right companies, did it arrive (`send-email` knows about spam), was there a reason to write that day, and only then the words.

### Example

Harbor Coffee is made up. Saw: a design studio advertises for its tenth and eleventh person, on its jobs page, on 2 March.

> **Subject:** coffee for eleven
>
> Hi Dana,
>
> Your jobs page says you are about to be eleven. That is about where the office jar starts to run out on the wrong day.
>
> We roast on Sunday and bring it to offices downtown on Monday, by bike. 34 dollars a kilo, and you can stop with one email.
>
> Shall I leave a free bag at your door next Monday?
>
> Sam, Harbor Coffee, 12 Pier Street, Halifax
> If you would rather not hear from me, say so and I will not write again.

The first sentence cannot be sent to anybody else, and the problem follows from it. The question can be answered with one word.

## Mode: Edit

Make their text do its job, and leave it theirs.

1. **Find out what it is for:** who reads it, what they should do, and what happened with it so far. "Boring" often means that it says nothing exact.
2. **Read it once as that reader.** Mark where you would stop reading, where you do not believe it, and where you do not know what to do.
3. **Go over it in this order.** A nicer sentence that is cut later was wasted work.

| Pass | Ask of each sentence |
|---|---|
| What it says | Is it needed for the decision? Does the most important thing come first? |
| So what? | A feature stands there. What does it change for them? |
| Prove it | Is there a source? No source: ask, `[NEED: ...]`, or take it out |
| Make it exact | "Fast delivery": how fast, from where? |
| What holds them back | Is the largest worry answered next to the button? |
| How it sounds | Would the owner say this aloud? Is there a plainer word? Verbs over nouns, "use" over "utilize", "help" over "facilitate" |

4. **Show old and new side by side**, with the reason for each large change in one line. Say what you left alone because it was good, and name what you cut, so that they can say no.

Keep facts, prices, names and legal sentences as they are. When one looks wrong, ask.

## Worked Example

**Before:** `Acme is a leading provider of innovative scheduling solutions that empower busy salons to streamline their operations and unlock growth.`

**What is wrong:** it could be any company, nobody knows what they get, and "leading" has no source.

**Asked the owner:** What do customers say when they thank you? "That the phone stopped ringing during haircuts."

**After:**

> **The phone stops ringing during haircuts**
> Your customers book online, also at midnight. You see it in your calendar. 29 dollars a month.
> **[Try it with your own calendar]**

**Left open:** `[NEED: does the first month cost anything? People will ask next to the button.]`
