# How to do each fix

One fix, one page, one question. Open the page yourself first, and do not repeat what a fix says without having seen it.

## closed: a reader of AI cannot open the site

`mktg aeo look` asks for one page in the name of each reader and reads `robots.txt`.

- **Closed** by `robots.txt`: show the exact lines to change. When the site is made from code you have, change them there.
- **Refused** by the firewall or the hosting: the person changes that. Say which reader, and where the setting is.
- **Not sure:** that is `maybe`, below.

Three groups, and only the first is needed to be read for answers:

| Group | Readers | Who decides |
|---|---|---|
| Fetch pages for answers | OAI-SearchBot, Claude-SearchBot, Claude-User, PerplexityBot, Googlebot, Bingbot | Open them, or those answers cannot cite you |
| Collect text to learn from | GPTBot, ClaudeBot and others | The person. Ask, never open it for them |
| Google-Extended | Training, and what the Gemini app rests on. Not Google Search | The person. Ask, never decide |

Ask whether somebody switched off generative AI for the site in Search Console, under Settings. Only the person can see that, and it takes the site out of AI Overviews and AI Mode.

A docs or blog address has its own `robots.txt`. Look at it too.

A page that is empty without JavaScript cannot be read by most of them. `mktg seo health` names those pages.

## maybe: a reader may be turned away

The site refused a request that only used the reader's name. The firewall may still let the real one in, because that one comes from known addresses. Look in the log of the firewall or the hosting for the reader's name, or ask the person to. Change nothing before the log shows that it was refused.

## wrong: AI says something false about you

**Trigger:** "AI says something wrong about us"

Most wrong facts come from your own old pages.

1. Search your own site, docs and profiles for the wrong version. Correct or remove every one.
2. Say the fact in one plain sentence, with a date, on the page where a buyer looks for it. Use the same words everywhere. Prices and limits are text, not a picture or a slider.
3. When the cited page belongs to somebody else, write a request for a correction: what is wrong, what is true, a link that proves it, and why their readers care. Under 100 words. The person sends it.
4. A profile you can edit yourself (a directory, GitHub, a package registry, a map entry): correct it, do not write to anybody.
5. When another company has the same name, say on the About page who you are not.

If you are only near the wrong fact in the text, it may be about the brand next to you. Read the sentence again.

## page: a page the answers rest on leaves you out

Answers that cite a page naming you name you far more often. Nobody has shown which comes first, so try one page and ask again.

| Where | What works |
|---|---|
| A list or comparison | Write to whoever keeps it: one sentence about what it is and for whom, one fact they can check, a link. Ready to paste, under 100 words |
| A directory or review site | Claim the free place, fill it in, ask real customers for a review |
| A thread | Answer as yourself, say who you are, help first |
| A video | Offer the maker something to show |

Who wrote the page decides. A competitor or a seller of theirs is never asked for a mention: ask them to correct a fact, or write your own comparison.

Never ask anybody to remove a competitor. Never pay without saying so. `off-page-seo` finds who to write to. The person sends every message.

## low: you stand after a competitor on such a page

The fix says "Stands after Roast Lane on this page" and no more, because that is all the command knows. The order on a page is not always a ranking: some lists are by letter or by date.

1. Open the page and look at the order. By letter, by date, or no list at all? Then leave it, and say so to the person.
2. Is it a ranking? Find what the page says about you that is old or missing: a price, a feature, for whom you are the better choice.
3. Give whoever keeps the page that one fact, with a link that proves it. Under 100 words, and the person sends it.

## yours: your page is read, and they are picked

Three things bring a page here. The name of the fix says which.

- **The page is gone.** An answer cites an address that answers nothing. Put the page back, or lead the address to the nearest page that does answer.
- **It does not name you.** Say who you are and what you sell in its first lines.
- **They are picked all the same.** Read your page and the page that is cited most for the same questions side by side. The fix names both. Fill in the table that `seo-content` keeps in `references/serp-analysis-format.md`, with one column for each of the two, and name the one thing that is missing on yours. Say "their page states a price and yours does not", never "that is why".

The answer's own words say what it holds against you (`passed` in `mktg aeo --json`). Answer that on the page if it is not true, or say for whom it does not matter.

Then the page itself:

- The first two sentences answer the question and say for whom.
- Then price, limits, how it differs, and one thing the reader can check.
- Say who should pick something else. A page that only praises gets quoted for the others.
- Fair and checkable facts about a competitor, with where they come from and the day.
- Change the date only when the words changed.

## missing: no page of yours answers it

The fix names one lead question. Make one page that answers it, in its first lines, for that kind of buyer. Their other questions become headings only where the page really answers them. Never more than three such pages before you ask again.

`references/page-types.md` of `seo-content` has the form: "The answer to one question". `seo-content` writes both pages that explain or help to choose and fair competitor comparison pages. Best of all is a number nobody else has: a test you ran, prices you compared. Never make one up.

## Before it goes out

- Every fact is true today. Every claim about somebody else has a page behind it.
- No made-up numbers, customers or quotes.
- People and engines get the same page.
- Schema repeats what the page shows and adds nothing. Google stopped showing FAQ and how-to results, so do not promise them.
