# Social campaign files

Keep a readable calendar, the working copy, approved assets and the provider readback together. The user’s existing project structure takes precedence. A practical default is `marketing/campaigns/<name>/`.

## Calendar

Use one record per channel and draft. Give each row a unique ID and keep the provider ID separately when several rows share one external draft. Store the thread as an array. Set `scheduledAt` to null for an undated draft. An inert plan uses `planned` plus a timestamp. The timezone controls the reported calendar dates.

```json
{
  "timezone": "America/Toronto",
  "expected": {
    "total": 2,
    "messages": 3,
    "channels": {"x": 1, "linkedin": 1},
    "statuses": {"draft": 1, "scheduled": 1}
  },
  "posts": [
    {
      "id": "clip-x",
      "channel": "x",
      "account": "https://x.com/example",
      "status": "scheduled",
      "scheduledAt": "2027-01-04T15:00:00Z",
      "copy": ["A new window opens to the right.", "Scroll back to find your editor where you left it."]
    },
    {
      "id": "clip-linkedin",
      "channel": "linkedin",
      "account": "https://www.linkedin.com/in/example",
      "targetAccount": "https://www.linkedin.com/company/example",
      "status": "draft",
      "copy": "When you open a third window, which of the first two should get smaller?"
    }
  ]
}
```

Run `mktg lint campaign marketing/campaigns/<name>/calendar.json --json`. The example intentionally warns about LinkedIn. Resolve the real company connection before scheduling. Optional `media` paths resolve from the CLI project root. A provider media ID belongs in the delivery log.

## Review record

Record each private URL, status, account, date, time zone and attachment ID. Preserve the original version for a revision. Store the approved scope separately from the current provider state. Inspect actual provider responses after each change. For an uncertain send, check the provider before any retry.

## Approval decisions

Use the brief to make routine writing and layout decisions. Ask for missing authorization before sending, changing an automatic schedule, switching destinations or incurring charges. Keep separate work moving while waiting. The person reviewing the draft should see the complete text, intended media and publication state together.
