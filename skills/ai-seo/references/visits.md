# How many visitors AI sends

Always say first: **this number is too low.** Many visits from an AI app carry no source, and clicks from Google's own AI answers arrive as ordinary Google search.

## What counts as a visit from AI

Any of these:

- The medium `ai-assistant`, which GA4 gives by itself.
- A source of `chatgpt.com`, `chat.openai.com`, `perplexity.ai`, `claude.ai`, `gemini.google.com` or `copilot.microsoft.com`.
- The tag `chatgpt.com` or `openai`, which ChatGPT puts on many of its links. A visit can have the tag and no source, or the source and no tag.

## Where to see it

What GA4, PostHog, Plausible and Google call it was read on their own pages on 31 December 2026. Menus move, so look.

| Tool | Where | To know |
|---|---|---|
| GA4 | Reports, Acquisition, Traffic acquisition: the channel "AI Assistant" | It leaves out AI Overviews and AI Mode, which count as Organic Search. Filter the source for `openai` too |
| PostHog | Web analytics, by channel: "AI". Or break down by `$referring_domain` with the list above | A visit tagged as an ad counts as an ad |
| Plausible | Sources, Channels: "AI Assistants" | The tag `openai` alone stands under Referral, so add it |
| Umami | Referrers, filtered by the list above | Add the tags by hand |
| Google Search Console | The report on generative AI performance: clicks and impressions from AI Overviews and AI Mode | Only there when the site has enough of them. Keep it apart from the numbers above |

One of these is enough.

## Ask people too

Add "ChatGPT or another AI" and a free field to "How did you hear about us". It finds those who read the answer, closed the app and typed the address. Keep their own words: they are questions for the next check.

## The start

Write down the last 30 days before anything is changed, in `brand/learnings.md`: visits from AI, all visits, sign-ups from both, the tool and the day. "12 of 900 visits, 1 to 30 November, GA4". Look again with the next check, not every day.

Zero is a number only when the tool was there for the whole time. Otherwise it is not known.

## What it does not say

- Searches for the name and visits with no source often rise when AI names a brand more. They have other causes too. A hint, never proof.
- More visits from AI after a fix do not show that the fix did it.
- What the visitors are worth in sales belongs to `conversion-tracking`.
