# Account limits and health

Before a post or a schedule, ask whether the place can take it now.

```bash
mktg accounts limits --json
mktg accounts limits youtube --json
mktg accounts ready youtube --kind short --when now --surface studio --json
mktg accounts health --json
mktg accounts note youtube --input - --dry-run --json
```

`limits` reads a table inside the program (`blood/core/send/limits.json`). Each fact has a last-verified day and official source URLs. A number the platform does not publish stays `null`.

`ready` answers `can`: `yes`, `no`, or `unknown`. It reads the table and what `note` wrote. It posts nothing.

`note` writes `~/.mktg/send/health.json`, beside the accounts. `--dry-run` writes nothing. Record the words the platform showed, verification (`none`, `phone`, `advanced`, `unknown`), and a missing sign-in.

## What the table holds, checked 2026-12-31

- YouTube limits uploads in a 24-hour period across desktop, mobile, and the API. The number is not published. After the limit, wait 24 hours. [Common uploading errors](https://support.google.com/youtube/answer/10383400). Phone verification unlocks intermediate features. Daily upload limits still apply. Advanced features can raise some daily limits. [Feature access](https://support.google.com/youtube/answer/9890437). The API `videos.insert` bucket defaults to 100 uploads a day per project and resets at midnight Pacific Time. [Quota calculator](https://developers.google.com/youtube/v3/determine_quota_cost).
- Instagram schedules Reels in the app, up to 25 posts a day and 30 days ahead, on a public account. [Scheduled posts and Reels](https://help.instagram.com/439971288310029/). Computer posting steps for a reel end at Share. [Record a reel](https://help.instagram.com/270963803047681). Captions: 2,200 characters, 30 hashtags, 20 @ tags. [IG User Media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media). Official API pages disagree on 50 versus 100 publishes in 24 hours; the live quota is `content_publishing_limit`.
- TikTok Studio can upload, schedule, and edit posts. [Creator tools](https://support.tiktok.com/en/using-tiktok/creating-videos/creator-tools-on-tiktok).
- X `POST /2/tweets`: 100 per 15 minutes per user and 10,000 per 24 hours per app on the rate-limit table. Other X pages disagree. [Rate limits](https://docs.x.com/x-api/fundamentals/rate-limits). Standard posts: 280 characters. [Counting characters](https://docs.x.com/fundamentals/counting-characters).
- Reddit communities can require account age, karma, and a verified email. The numbers are not published. [Poster Eligibility Guide](https://support.reddithelp.com/hc/en-us/articles/33702751586836-Poster-Eligibility-Guide-Post-Check).
