# The questions

Everything after this rests on them. Two ways to get them wrong: asking about your own name, which only shows that AI knows it, and asking in your words instead of the buyer's.

## Where the words come from

In this order. Stop when you have enough.

1. What buyers told the person: sales calls, support mail, "how did you hear about us", reviews.
2. `brand/audience.md` and `brand/keyword-plan.md`.
3. Threads where people ask for a recommendation. Search for the category with `recommend` or `alternative` on Reddit and forums, and copy how they put it.
4. Review sites: what people tried to do before they bought.

## Which questions

| `stage` | What the buyer does | Example, for an invented roaster | About |
|---|---|---|---|
| `learn` | Has a problem and no product in mind | "how do i keep coffee beans fresh" | 20% |
| `find` | Looks for the best one for them | "best coffee subscription for two people" | 40% |
| `compare` | Weighs alternatives and price | "alternatives to Bigroaster", "is a subscription cheaper than the store" | 25% |
| `check` | Asks about you by name. The first one is always "what is <name>, and who is it for" | "how much is a Harbor Coffee subscription" | 4 or 5 |

- Ask the important ones twice: once in the category's words, once in the words of somebody who does not know the category. "Best email API" and "my password mails keep going to spam". When you are named in one and not in the other, that is the finding.
- One question at a time, short, with the detail a buyer gives: how many people, which country, what it may cost.
- `buyer` says who asks. Use the same few names all through, because fixes are grouped by them.
- `top` marks up to ten that are closest to buying.
- `check` questions are asked for wrong facts only: price, plans, limits, where you are, what you work with.

| Not this | Why | This |
|---|---|---|
| "is Harbor Coffee good" as a `find` | It says the name | "where can i order fresh beans online" |
| "coffee subscription" | A search word, not a question | "is a coffee subscription worth it for one person" |
| "best small roaster that ships in two days and shows the farm" | Only you fit, so it hints | "which small roasters ship within two days" |

## Who you are compared with

Name the ones buyers really weigh, not the ones the person watches: from the calls, `brand/competitors.md` and the first answers. When an answer recommends somebody nobody follows, `untracked` says so, and `mktg aeo track` adds them, in old answers too.

- `aliases`: every other way a name is written, such as a short form or a name without its accent. "&" and "and", apostrophes, quotes, hyphens and spaces need no alias, as long as the name has its capitals: "Crumb and Co" is Crumb & Co, "crumb and co" is not. A name that is one word needs its capital too: "sing with gusto" does not name Gusto. When buyers type it small, add that spelling. For H&M add "H and M".
- `notConfusedWith`: words that show the name is somebody else, such as a town with the same name.

## Which engines

Where the buyers are. ChatGPT and Google's AI Overviews reach the most people. Add Perplexity, Gemini, Copilot Search in Bing or Claude when these buyers use them. Three engines and thirty questions say more than seven engines and ten.

## After the first check

`mktg aeo fanout --json` shows what the engines searched for while they answered. Take at most three of those that show a question nobody wrote down, put it in a buyer's words, and propose it with `mktg aeo questions --input` for the person's yes.

What buyers ask goes in. What only an engine types, such as "harbor coffee pricing 2026 official site", does not.
