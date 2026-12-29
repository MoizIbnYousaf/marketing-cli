# Every field, and every answer

Read this when a post needs a setting, a picture, or several items, or when an answer is not in the table of `SKILL.md`.

## Fields of one item

| Field | Needed | What it takes |
|---|---|---|
| `content` | yes | The finished text. The platform's limit counts: Bluesky 300 characters, Mastodon and Threads 500, LinkedIn 3,000 |
| `metadata.platforms` | one of the two | Networks: `"linkedin"`, `"instagram"`, `"youtube"`. Each takes the one connected channel that fits |
| `metadata.providers` | one of the two | The `identifier` of a channel, letter for letter (`"linkedin-page"`, `"reddit"`), or its `id` |
| `metadata.publish_at` | no | `"now"`, `"next-free-slot"` (one channel per item) or an ISO 8601 time with a zone, not in the past. Missing: a draft |
| `metadata.title` | YouTube | What the public sees, 2 to 100 characters. Also for Dribbble, Dev.to, Medium, Hashnode and WordPress |
| `metadata.settings` | some platforms | One entry per platform, handed to Postiz as it is. It overrides what mktg fills in |
| `metadata.mediaPaths` | no | Pictures or an MP4 inside the project. Copy a file from elsewhere into it first |
| `metadata.mediaUrls` | no | Public addresses, which Postiz fetches itself |

`metadata.campaign` is ignored: the campaign is the `name` at the top.

One item with several platforms is one post in Postiz with one answer. When the words differ by platform, make one item for each.

## Settings

Postiz has a page with the fields of each platform: `https://docs.postiz.com/public-api/providers/<identifier>.md`. A post on Reddit, with the name of the subreddit without `r/`:

```json
"settings": { "reddit": { "subreddit": [{ "value": { "subreddit": "espresso", "title": "How we set the grinder each morning", "type": "self", "is_flair_required": false } }] } }
```

**Filled in when you say nothing.** X: everyone may reply. Instagram: a normal post. YouTube: public. TikTok: public, posted directly, comments on, duet and stitch off, no added music, not declared as promotion.

**Refused until somebody chooses.** `subreddit` (Reddit, Lemmy), `board` (Pinterest), `channel` (Discord, Slack), `subtitle` (Medium), `tags` (Hashnode), `type` (WordPress), `subject`, `preview` and `list` (Listmonk). On a platform mktg does not know, `metadata.settings` must say all of it. The refusal names the field.

A draft needs none of this. It is asked for when a time is set.

## Posts from `social-campaign` (Atomize Long-Form Content)

It writes `marketing/social/<source>/linkedin-posts.md`, `reddit-posts.md` and so on. Make one item for each post in them, with the words as they are and the file's platform in `metadata.platforms`. One yes can cover the whole set: the person sees every item of it.

## What comes back

```json
{
  "adapter": "postiz",
  "items": 3, "published": 1, "drafts": 0, "failed": 1,
  "results": [
    { "item": 0, "status": "sent", "detail": "...", "remoteId": "<the id for --cancel>" },
    { "item": 1, "status": "failed", "detail": "Unconnected provider(s): reddit. Connected: bluesky, linkedin. ..." },
    { "item": 2, "status": "skipped", "detail": "already-sent (sent-marker hit)" }
  ]
}
```

- `published` counts what Postiz has scheduled or is publishing. `drafts` counts what it only keeps.
- One bad item does not stop the others. A rate limit does: the rest answers `skipped`, and running the same file later sends only what is missing.
- `--cancel` answers `failed` (exit 4) when the post is already out, goes out within seconds, was not scheduled from this project, or Postiz gave no clear answer. Nothing has changed then.

## What the project remembers

`.mktg/publish/<campaign>-postiz.json` holds each item from just before it is sent. That is how a second run skips what is through, and how it knows about an item whose answer never came. What `--cancel` took back can be sent again. When the file is damaged, or another run of the same campaign is going on, nothing is sent.
