# What each level finds

`mktg teardown --json` says which one this computer has. The canvas and the plan say which one they were made with, and a smaller answer never passes for the full one.

| | Signed in to Firecrawl | `--level free` | `--level pasted` |
|---|---|---|---|
| Needs | An account. `firecrawl login` | The web | Nothing |
| Home page, the steps behind the main button, prices | Yes | Yes | What the person copies |
| Headline and prices over the last year, the tools they use, every page by kind | Yes | Yes | No |
| Their own story, emails in public archives | Yes | Yes | One email, as your own finding |
| Ads that run now, and for how long | Facebook, Instagram, Google, TikTok, LinkedIn | Look by hand | Three ads, as your own findings |
| Search: visits, words, best pages, links | Yes, as estimates | No | No |
| What ChatGPT and Google's AI answer a buyer | Yes | Ask them by hand | A pasted answer |
| Best posts and videos | Instagram, TikTok, YouTube, LinkedIn, Reddit | Look by hand | Copied posts, as your own findings |

**Measured on 22 December 2026** with one invented meal planner and three real brands like it. Signed in: about 32 findings and 41 pieces for each brand, 21 of them with a picture, for 17 to 19 credits each and 25 more that all three shared. Free: 7 or 8 findings and about 9 pieces for each, at most two with a picture, for nothing. Three brands took under five minutes. The free level showed what they promise and ask. It could not show what they pay to repeat, and that is where the best plays came from.

## Free, and still good

The gaps list on the canvas has a link for each part that was not read. Three are worth ten minutes of looking by hand, one site after the other:

1. The Facebook ad library. Sort by oldest: what still runs after half a year works.
2. The Google Ads Transparency page.
3. The question a buyer would ask, typed into ChatGPT and into Google.

Save what you saw, so the next agent has it. A page or an AI answer: `mktg teardown save <domain> chatgpt --file answer.txt --json`. Ads, posts and emails: your own `findings` and `pieces` with `build --input`, each with its link. Looked and there was nothing: `mktg teardown save <domain> meta-ads --empty --json`.

## When something is in the way

- **An old Firecrawl.** The answer says so and gives the line that updates it. Ask the person before you run it: it is their computer.
- **A provider wants its terms accepted.** The answer has the link. The person reads and accepts, or you go on without that call.
- **The limit was reached.** What was fetched is kept. Say what is left and what it costs, and ask for a new number.
- **A call failed.** Run the same command again: only the open calls are asked. Failed twice, it stays a named gap.
