# Review a campaign

Use `mktg lint campaign` to check all the posts together before an upload, and again after reading the saved posts back from the scheduler. It reads local files and makes no network requests.

## A calendar with two entries

Save this file as `marketing/calendar.json` under your project. The account fields identify the actual connection and the intended publisher. Keep full profile URLs when the same display name appears on both a company page and a personal profile.

```json
{
  "timezone": "America/Toronto",
  "expected": {
    "total": 2,
    "channels": {"x": 1, "linkedin": 1},
    "statuses": {"scheduled": 1, "draft": 1},
    "messages": 3,
    "firstDate": "2027-01-04",
    "lastDate": "2027-01-04",
    "activeDays": 1
  },
  "posts": [
    {
      "id": "first",
      "channel": "x",
      "account": "https://x.com/example",
      "status": "scheduled",
      "scheduledAt": "2027-01-04T15:00:00Z",
      "copy": ["Which window needs the most room?", "Try placing your editor between the browser and terminal."]
    },
    {
      "id": "second",
      "channel": "linkedin",
      "account": "https://www.linkedin.com/in/example",
      "targetAccount": "https://www.linkedin.com/company/example",
      "status": "draft",
      "copy": "A quick way to choose a layout is to see which two apps you open together."
    }
  ]
}
```

```sh
mktg lint campaign marketing/calendar.json --json
mktg lint campaign marketing/calendar.json --fields channels,statuses,scheduled,issues --json
mktg lint campaign marketing/calendar.json --strict --json
```

The example intentionally produces one account warning. Review the connected LinkedIn identity before scheduling. A mismatch on a scheduled entry is an error. Never change the account label just to pass the check. Read the actual connection again.

## Input and results

- Accepts a nonempty array or an object with `posts`, optional `expected` and optional IANA `timezone` (default UTC). Pass either a project-relative JSON file or `--input`. A single check accepts up to 64 KiB of UTF-8 JSON.
- One row represents one channel on one draft. Use a distinct row ID for each channel on the same provider draft. The `copy` value is a string or a list of thread parts. `messages` counts every part. `total` counts rows.
- Use `x`, `linkedin`, `threads`, `bluesky` or `mastodon`. Each post needs its connected `account` and a status of `draft`, `planned`, `scheduled`, `publishing`, `published` or `error`. Use `targetAccount` to check the exact destination.
- Give `scheduledAt` a timezone offset or Z for planned and scheduled entries. Plain drafts have no date. Only scheduled entries count toward the scheduled date range and active days. A planned draft needs confirmation to publish.
- Optional `media` is a file path or an array of file paths relative to the project root (`--cwd`). Only nonempty, regular files inside the project count. Run `mktg media check` separately to verify a video.
- Findings include row numbers, reused openings and closely matching posts on the same channel, repeated IDs, duplicate time slots, missing media, length estimates and the copy checks from `mktg lint copy`. Review actual lengths in the composer, especially emoji, long links and account-specific limits.
- The standard report returns `ok: false` for errors and reports warnings separately. Use `--strict` to exit 4 on any finding but `stock-phrase`, a phrase people know from AI: it can be a real quote. Omit that flag for the complete list. Compare the readback with the intended text, times, profile and media IDs before calling the campaign verified.

## Replace a soundtrack

```sh
mktg media encode capture.mov social.mp4 --audio-file effects.wav --fps 60 --dry-run --json
mktg media encode capture.mov social.mp4 --audio-file effects.wav --fps 60 --json
mktg media check social.mp4 --require-audio --json
```

To turn one finished film into Instagram Reels, TikTok, YouTube Shorts, LinkedIn and X files, run `mktg media repurpose social.mp4 --dry-run --json`, then the same command without `--dry-run`. It writes under `marketing/video/<name>/`, never over a file that is there, copies the original soundtrack, and adds no music. Nothing is posted.

The replacement becomes the only audio stream. Align its duration with the picture within 50 ms. For a silent video, use `--mute`. Use a fresh MP4 path. Two-pass encoding uses an isolated pass log, and FFmpeg selects the appropriate H.264 level. A required audio check fails the report when the stream is missing, silent or unmeasurable. Check `ok` and listen through the file to verify the actual sounds.

## Update existing Typefully items

Read the current social set and each draft before editing. Keep the recorded IDs. For a scheduled item, get approval for the account, time and revised content. Run the preview first.

```sh
node skills/social-campaign/scripts/typefully.js social-sets:get SET_ID
node skills/social-campaign/scripts/typefully.js drafts:get SET_ID DRAFT_ID
node skills/social-campaign/scripts/typefully.js drafts:update SET_ID DRAFT_ID \
  --file marketing/revision.txt --platform x \
  --expect-profile https://x.com/example --expected-updated-at LAST_REVIEWED_TIMESTAMP --dry-run
```

Then replace `--dry-run` with `--confirm-scheduled` on a scheduled edit. New words in a scheduled item, a time to publish and a share link answer `NEEDS_YES`: show the person all of `error.yes.leaves` and run `error.yes.command` with their name and their words. Omit scheduling flags to keep the original date. Use `--unschedule` only when the user wants to return the item to an undated draft. Use `--plan` for a dated entry that cannot auto-publish. Timing applies to the entire draft, including its other channels. The update reads the saved draft again. A stale timestamp check is a preflight comparison, not a provider transaction lock.

For new posts, the Typefully adapter accepts `metadata.expected_profile_url` for a single platform and either `metadata.plan_at` or `metadata.publish_at`. The adapter checks the profile before uploading files on a confirmed run. A dry run validates local inputs and makes no requests. When a write has an uncertain result, inspect the provider before retrying to avoid duplicate posts.
