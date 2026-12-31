# Campaign review

## Reuse existing material

Start with the user's current request and approved examples. Look for the brand voice, product guide, audience and earlier launch content in `brand/`, in `mktg brand refs list --json` and in what they give you. A saved plan can be older than the schedule: check dates against the place that sends the posts, and product details against the current build. Resolve a mismatch before a live change. Explain any gap that changes a recommendation. Keep brand assets, accounts, customer lists and approval records separate between projects. A new project can start from the brief alone.

## Improve the whole sequence

1. Inventory the approved scope by account, post ID, state, thread parts, attachment, local date and timezone. Keep the original snapshot. Fetch every page, including published and planned entries.
2. Give each post a job. Show one visible change, teach a repeatable step, explain a tradeoff or ask a question someone with the product could answer. Make the first line and first frame tell the same story.
3. Check each concrete claim against evidence. Remove invented user feedback, founder anecdotes, benchmarks and release promises. Distinguish demonstrations from shipping features and prototypes from live integrations.
4. For videos, return to the source captures. Give a new cut its own opening, action and outcome. Check audio from the exported file. Respect any music, voice or sound-effects constraints.
5. Build a JSON calendar from the actual entries. Use one row per channel, an array for a thread, stable IDs, a connected account, an intended destination, a state and timezone-aware timestamps. Keep headings, totals and exports derived from the same records.
6. Run `mktg lint campaign marketing/calendar.json --json`. Check all issues, read the complete sequence and view the media. The file report cannot verify a remote queue or grant publication permission. Keep the same posts in `mktg schedule list --json`. A row is scheduled only with an external id.
7. Keep work private until the user authorizes the destination and timing. A change to scheduled copy affects what publishes. Scope updates to the approved IDs, preview them and re-read each record. Preserve attachments and schedules unless directed otherwise. Hold a company post when a connection points to an individual.
8. Save a concise review with the actual states, times and secure links. Report failures separately from confirmed changes. When asked to maintain a shared marketing reference, preserve its earlier source and link to the verified material. Never put secrets or signed upload URLs in the handoff.

## Local review example

```json
{
  "timezone": "America/Toronto",
  "expected": {"total": 1, "statuses": {"draft": 1}},
  "posts": [
    {"id": "desk-01", "channel": "x", "account": "@example", "status": "draft", "copy": "Where should the next window go?"}
  ]
}
```

Use `--strict` to reject all warnings. Run a fresh provider read before claiming a draft went live.
