# Page types

Read the part you are building. Each says who arrives, what they want first, and what makes the page worth having. The order of the parts is free. Keep the same fields for every page of a type, so that one layout serves them all and a missing fact is seen.

For all of them: the search words in the title and main heading, in normal language. Title about 60 characters, description about 155, and both unlike every other page. One canonical address. Structured data only for what a visitor can see on the page: `BreadcrumbList` everywhere, `Article` for guides, `Product` or `SoftwareApplication` for the thing sold. `FAQPage` no longer brings anything in Google (since May 2026). Questions and answers on the page still help the reader.

## Instead of X: `/alternatives/<competitor>`

**Who:** they use X or nearly bought it, and something bothers them: a price, a limit, a feature that went.

**First:** for whom you are the better choice, and for whom X stays right.

**Fields:** competitor, checked on, their price, our price, what bothers people about X (with a source), rows that compare, where X is better, how to move over, questions.

- Rows only for what decides the choice. Real prices with the link, never "contact sales" where a price is public.
- **Where X is better: three or more real points,** named by feature. This is the reason to believe the rest.
- Moving over: what comes along, what does not, how long it takes. Nearly nobody writes this part, and it is the one they need.
- "Alternatives" in the title means they expect several. Name two or three others, with a line for whom.
- Their name is used to compare, never in the logo or as if it were yours.

**Address:** `/alternatives/<name>`, one page for "alternative" and "alternatives".

## A or B: `/compare/<a>-vs-<b>`

**Who:** they are choosing between two today. Either you are one of them, or neither is you.

**First:** the verdict. "Take A when ..., take B when ...", with a condition somebody can check ("under five people", "you need it on Android").

**Fields:** a, b, verdict, rows, prices of both with date, take A when, take B when, questions, our own note.

- Say at the top who writes this. When neither is yours, your product gets one short paragraph near the end, for the case that neither fits.
- Use both before you judge, or say what you rest on. Mark what you did not try.
- One address per pair, names in alphabetical order. Send the other order there.
- Fewer than a handful of people compare these two? A paragraph on the alternatives page is enough. Recipe D in [web-research-recipes.md](web-research-recipes.md) finds out.

## For whom, or for what: `/for/<audience or job>`

**Who:** they know their problem or their trade, and not the product.

**First:** their situation in their words, and what changes.

**Fields:** audience, the moment it goes wrong, what they do now, how it works for them, a real customer or example, what it costs for them, questions, next step.

- The words come from them: reviews, forums, mail, calls. Recipe 1 in [api-stack-recipes.md](api-stack-recipes.md).
- Show the product as this group would set it up: their template, their numbers, a screenshot with their kind of data.
- No customer in this group? Say how it would work, and do not suggest there is one.
- Two audiences who would read the same page get one page.

## The answer to one question: `/<question, as the site does it>`

**Who:** they typed a whole question, into a search or into an AI app, and want it answered now.

**First:** the answer, in the first lines, and for whom it is true.

**Fields:** the question in the buyer's words (this is the title), the answer, for whom, price, limits, when another choice is better, checked on, next step.

- More headings only for what the page really answers. A row of questions with one line each helps nobody.
- See who is cited for it today: `mktg aeo answers <question> --json`, and the fix in `mktg aeo fixes --json`. Say what they leave out.
- The address follows the pattern the site has already.
- At most three at a time. Then ask the questions again with `ai-seo` before you write more.

## By place or by kind: `/<service>/<town>`, `/<category>`

**Who:** they want it near them, or want to choose from a range.

**First:** yes, here, from this price, by then. For a category: the things themselves.

**Fields for a place:** town, what is done there, by whom, how fast, price or "from", jobs done there with a photo, address or area, how to reach them.

- Only where they truly work. Google wants [no doorway pages](https://developers.google.com/search/docs/essentials/spam-policies): pages for towns that all lead to the same place.
- Without a job, a price or a person of that town, make one page with the whole area on it.
- A category needs three or more things to choose from, and a few lines that help to choose: which one for what.

## A guide: `/guides/<topic>` or `/playbooks/<topic>`

**Who:** they want to do it themselves, or to understand it before they spend.

**First:** the answer, short. Then how.

**Fields:** author with a reason to be believed, date, steps with what "done" looks like, one worked example with real numbers, mistakes seen, when this is the wrong way.

- Takes days, and rests on what they did themselves: ask for the photos, the sheet, the mistake.
- A claim with a number has a source, or it goes.
- As long as the question needs. Writing it is work for **seo-content**. Here it gets its place in the order.

## Making a page better that is nearly there

For a search from `near`, where a page already comes close:

1. Open the results page. What do those above answer that this page does not?
2. Add that, with something of your own. Take out what nobody needs.
3. Search words in the title, when they fit there. The answer in the first lines.
4. Link to it from the pages here that get the most visitors and are on the subject.
5. Change the date only when the content really changed. Look again after four weeks.
