# `mktg inventory`

Past posts and media, with the metrics that were actually counted, so a clip can be ranked for reuse.

Unknown stays unknown. A missing impression or bookmark count is never stored as 0.

## Import

```bash
mktg inventory import --file marketing/x-archive/tweets.js --channel x --json
mktg inventory import --file marketing/posts.json --channel x --json
mktg inventory import --from api --channel x --dry-run --json
```

`--file` reads a path inside the project, up to 100 MB. X accepts an archive `tweets.js`, X API JSON, or the shared list:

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

The file says which `platform` it is from. `--channel` is for a file that does not, and one that differs is refused. Without either it is X. `capturedAt` is when the counts were read (`--captured-at` goes before it, and without both it is now). Counts of an older day are kept, and never replace newer ones.

Instagram, TikTok, YouTube and LinkedIn use that same list. Their APIs are not in this version yet. Reposts of other people in an X archive or X API JSON are left out. Importing a post again keeps the files that were linked to it.

`--from api` reads the connected X timeline, at most 500 posts. X charges for each post it reads ([X API pricing](https://docs.x.com/x-api/getting-started/pricing)), so it needs the person's yes: without one it answers `NEEDS_YES`, and the command in `error.yes.command` passes it on with their name and words. An export with `--file` costs nothing. `--dry-run` says the maximum as `mostPostsRead`, writes nothing and asks X nothing.

## Link and rank

```bash
mktg inventory link --media marketing/video --json
mktg inventory --channel x --rank-by bookmarks-per-impression --json
mktg inventory show 1001 --json
```

Linking matches a local file by SHA-256, then `<post id>-<filename>` as an X archive names it, then filename, then a name that holds the media id, or the post id when the post has one media. Two different files that fit equally are a guess, so none is linked and `ambiguous` counts it. Each post lists `publishedOn`: the platforms where that file or media id already went out. A filename counts there only while a hash is missing and no two different files have it, so link before you trust it.

Default rank is bookmarks per impression, and `rate` is that number under every ranking. A post missing either count has `rate: null`. One without the count it is ranked by sorts last. A counted 0 is kept.
