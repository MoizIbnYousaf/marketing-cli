# `mktg inventory`

Past posts and media, with the metrics that were actually counted, so a clip can be ranked for reuse.

Unknown stays unknown. A missing impression or bookmark count is never stored as 0.

## Import

```bash
mktg inventory import --file marketing/x-archive/tweets.js --channel x --json
mktg inventory import --file marketing/posts.json --channel x --json
mktg inventory import --from api --channel x --dry-run --json
```

`--file` reads a path inside the project. X accepts an archive `tweets.js`, X API JSON, or the shared list:

```json
{
  "platform": "x",
  "account": "@example",
  "capturedAt": "2026-12-31T12:00:00Z",
  "posts": [
    {
      "id": "1001",
      "url": "https://x.com/example/status/1001",
      "postedAt": "2026-12-01T10:00:00Z",
      "text": "Launch film",
      "media": [{ "id": "m-launch", "filename": "launch.mp4" }],
      "metrics": { "impressions": 10000, "bookmarks": 81 }
    }
  ]
}
```

Instagram, TikTok, YouTube and LinkedIn use that same list. Their APIs are not in this version yet.

`--from api` reads the connected X timeline. `--dry-run` writes nothing and asks nobody.

## Link and rank

```bash
mktg inventory link --media marketing/video --json
mktg inventory --channel x --rank-by bookmarks-per-impression --json
mktg inventory show 1001 --json
```

Linking matches a local file by SHA-256, then filename, then a name that holds the media id or post id. Each post lists `publishedOn`: the platforms where that file or media id already went out.

Default rank is bookmarks per impression. A post missing either count has `rate: null` and sorts last. A counted 0 is kept.
