# What is known about AI answers

What others measured. Say who, how many and when, and never as the person's own result.

How sure each row is:

- **Documented:** the maker of the engine says so on its own page. Opened on 31 December 2026. Open it again before you build on it.
- **Measured:** somebody counted, and says how many.
- **Linked:** two things were seen together. Nobody has shown that one brings the other.
- **Believed:** often said. No size, and no maker who says so.

| What is said | What was seen | Size | Kind | What it changes for you | Read on |
|---|---|---|---|---|---|
| A site that closes OAI-SearchBot is not shown in ChatGPT's search answers | OpenAI says so. Its change can take about 24 hours | The maker's page | Documented | Look at `closed` before anything else | [OpenAI](https://developers.openai.com/api/docs/bots) |
| GPTBot is about training, and is another choice | "Each setting is independent" | The maker's page | Documented | Leave it to the person | the same |
| Claude-SearchBot and Claude-User fetch for answers, ClaudeBot for training | Closing the first two may make a site less visible. They follow `robots.txt`, one file for each subdomain | The maker's page | Documented | Look at the docs address too | [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) |
| PerplexityBot is for its search, and Perplexity-User for a question somebody asks | Perplexity asks sites to let the first one in. The second mostly ignores `robots.txt` | The maker's page | Documented | As above | [Perplexity](https://docs.perplexity.ai/guides/bots) |
| To stand in AI Overviews and AI Mode a page is in Google's index, may be shown with a snippet, and the site is not switched off in Search Console | Google says so, and that no special file, no `llms.txt` and no special schema is needed | The maker's page | Documented | Ask the person to look under Settings, Search generative AI | [Google](https://developers.google.com/search/docs/appearance/ai-features) |
| `nosnippet` keeps a page's words out of AI Overviews and AI Mode, and `max-snippet` limits them | Google says so | The maker's page | Documented | Look for it on a page that should be quoted | [Google](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag) |
| Google-Extended is not about Google Search | It is about training and what products such as the Gemini app rest on. Google Search does not rank by it | The maker's page | Documented | Ask, never decide | [Google](https://developers.google.com/search/docs/fundamentals/gen-ai-controls) |
| A Gemini that never cites you can be a closed Google-Extended | One site closed it on its main address and not on its docs. Gemini cited the docs 7 times and the main address 0 times | In Jam's audits: one audit, about 760 answers | Linked | Look there before you write pages for Gemini | openaeo on GitHub, `site-readiness.md` |
| YouTube and Reddit are cited a lot | YouTube in 74 answers, Reddit in 62 | In Jam's audits: 267 answers, 27 November 2026, ChatGPT, Gemini, AI Mode, software companies | Measured | Look whether videos and threads of your category name you | openaeo, `jam-data.md` |
| No single list fixes it | The answers cited 1,269 sites | In Jam's audits: the same 267 answers | Measured | Work from your own `mktg aeo sources`, not from a list of famous sites | the same |
| Engines cite differently | ChatGPT about 18 sources an answer, AI Mode about 8, Gemini about 5 | In Jam's audits: the same 267 answers | Measured | Few sources: more rests on what the model knows, and that changes slowly | the same |
| Buyers' words and the category's words give other answers | One brand was named in 24 of 60 answers in category words, and in 1 of 360 in buyers' words | In Jam's audits: one customer, 420 answers | Measured | Ask the important questions both ways | the same |
| Many answers name nobody | 228 of 360 answers in buyers' words named no vendor | In Jam's audits: one customer | Measured | An open question is worth a page | the same |
| Two checks differ with nothing changed | The leaders' counts moved by 3 to 11 answers of 360 within six days | In Jam's audits: one pair of checks | Measured | "No clear change" is an answer. Wait for more | openaeo, `engines-and-collection.md` |
| Pages that name you go with answers that name you | Seen again and again, and never tested | No count we can show | Linked | Try one page, and ask again | |
| `llms.txt` gets you recommended | Google says it does not use it. No other engine says it picks anybody by it | None | Believed | Not a fix. It can help coding agents find the docs | |
| A fresh date alone helps | No maker says so | None | Believed | Change the date only when the words changed | |

## How to use it

- It says where to look first. What to fix comes from the person's own answers, `mktg aeo fixes`.
- In a sentence to the person, the source comes with it: "In Jam's audits, 74 of 267 answers cited YouTube. In yours it was 3 of 60."
- No percentage without its count. A row that is older than half a year is history: say the day.
- Something new to add? Only with who, how many, when, and a page that was opened.
