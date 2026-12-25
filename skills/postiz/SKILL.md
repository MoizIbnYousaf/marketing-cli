---
name: postiz
description: "Schedule finished posts through Postiz, hosted or self-hosted, on 30+ channels: LinkedIn pages, Reddit, TikTok, Pinterest, Instagram, YouTube, Discord. Use when they name Postiz, or want a channel nothing else here reaches. Answers: is this post complete for its channel and safe to schedule? For X threads, see typefully. For planning a campaign, or posting without a service, see social-campaign."
category: distribution
tier: must-have
layer: distribution
reads:
  - brand/voice-profile.md
depends-on:
  - content-atomizer
env_vars:
  - POSTIZ_API_KEY
  - POSTIZ_API_BASE
allowed-tools:
  - Bash(mktg publish *)
  - Bash(mktg catalog *)
  - Bash(mktg doctor *)
---

# Schedule through Postiz

Postiz posts to the accounts the person connected there. You bring finished words, the right account and a time they approved. Two things cannot be taken back: a post in the wrong account, and the same post twice. The steps below exist for these two.

**Is Postiz the way?** When they did not name it and `mktg accounts --json` lists an account for the platform, use `mktg publish --adapter direct` instead: it needs no service, and `social-campaign` has the steps. X threads belong to `typefully`.

**Are the words finished?** Post them as they are. A long text that still has to become posts goes to `content-atomizer` first. When `brand/voice-profile.md` is there and a post clearly breaks it, or it is too long for the platform, say so and let them decide. Do not rewrite it here: the words they approved are the words that go out.

## 1. See what is connected

```bash
mktg catalog info postiz --json --fields configured,missing_envs,resolved_base
mktg publish --adapter postiz --list-integrations --json
```

- `configured: false`: say which keys `missing_envs` names. The person sets `POSTIZ_API_KEY`, and `POSTIZ_API_BASE` for a Postiz of their own (without it: `https://api.postiz.com`). Never ask for the key in the chat. Until then the posts can wait as files, or go out by `direct`.
- `mktg publish --adapter postiz --diagnose --json` says what is wrong when the key is set and the list still fails.
- Read the list fresh each time. A channel's `id` changes when they connect it again.

## 2. Settle which account

`metadata.platforms` names the network: `["linkedin"]`. It works when exactly one channel fits. When several do, the adapter refuses and names them. Ask which one, then put its `id` or `identifier` in `metadata.providers` instead. Use one of the two fields, never both.

The one to watch is LinkedIn: `linkedin` is the person, `linkedin-page` the company. When both are connected, always ask. Instagram has two kinds as well, `instagram` and `instagram-standalone`.

## 3. Ask for what only they can choose

| Platform | Needs |
|---|---|
| Reddit, Lemmy | The subreddit or community, and the title there |
| Pinterest | The board, and a picture or a video |
| Discord, Slack | The channel |
| TikTok | A picture or a video, and whether the post promotes their own brand or a paid partner. That must be declared, and the default says it does not |
| YouTube | One MP4 and `metadata.title` |
| Instagram | A picture or a video |

These go into `metadata.settings` under the platform's name. [references/usage-and-schemas.md](references/usage-and-schemas.md) has every field, and what is filled in when you say nothing.

## 4. Preview, ask, send

One item for each post. `name` is the campaign: the same name keeps a second run from posting again.

```json
{
  "name": "winter-hours",
  "items": [{
    "type": "social",
    "adapter": "postiz",
    "content": "We open at 7 from Monday.",
    "metadata": {
      "platforms": ["instagram"],
      "publish_at": "2027-01-11T09:00:00-05:00",
      "mediaPaths": ["marketing/social/winter-hours/bar.png"]
    }
  }]
}
```

`publish_at` is `"now"`, `"next-free-slot"` or a time with its zone. Without it Postiz keeps a draft, nothing goes out, and later only the person can give that draft its time, in Postiz: mktg does not make a second post of the same words. So put the time in first. A date in a plan is not a yes: step 2 asks them for words and time together.

1. `mktg publish --adapter postiz --dry-run --input - --json < publish.json`. It creates nothing. Show them when and where each post goes, and what it "Filled in".
2. The same with `--confirm` instead of `--dry-run`. It answers `NEEDS_YES`: show all of `error.yes.leaves`, and on their yes run `error.yes.command` with their name and their own words.
3. Read `results[]` for each item before you report. Exit code 4 means at least one failed, and the others may be through.

| Status | Say |
|---|---|
| `sent` | "Scheduled for ...". Postiz has it. It is not out yet, unless the time was `now` |
| `draft-external` | "A draft in Postiz." Nobody will see it until someone schedules it |
| `skipped` | This was a dry run. With `wentBefore: true` it was sent before under this name, and nobody has to say yes again |
| `failed` | What `detail` says, and what they can do about it |

## 5. Change or take back

Cancel first, then schedule the new one. A changed post sent again does not replace the old one: both go out.

```bash
mktg publish --adapter postiz --cancel <remoteId> --json             # looks, changes nothing
mktg publish --adapter postiz --cancel <remoteId> --confirm --json   # asks for their yes, then takes it back
```

Only `status: "cancelled"` means that it will not go out.

## When an answer never came

Postiz cannot tell a second try from a new post. After a timeout the item says "Unconfirmed" and is not sent again. Ask the person to look in Postiz. Only when the post is not there, remove its entry from `.mktg/publish/<campaign>-postiz.json` and run again. Do not send it through another service meanwhile.

## Anti-Patterns

| Mistake | What happens |
|---|---|
| Calling the Postiz API with `curl` | Nothing remembers the post, so the next run sends it again, and nobody was asked |
| A new campaign `name` to get past "skipped" | The same post a second time |
| Guessing the subreddit, board or company page | It is public in the wrong place |
| "Posted" for a post that is scheduled | They look for it and it is not there |
