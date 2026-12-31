# Community rules

`mktg community` keeps a small, dated knowledge base of Reddit and Hacker News launch rules, and checks one draft against one place. It reads local files. It does not open those sites, and it does not post.

## Commands

```bash
mktg community list --for window-manager --json
mktg community check marketing/launch/reddit.md --to r/MacOS --at 2027-01-02T12:00:00Z --json
```

`list` ranks the seeded communities for a product category. A place that bans the promotion stays on the list, last, with the reason.

`check` flags a wrong UTC window, a missing developer disclosure, a link-only post, banned phrasing, and an account or project that is too new. A number nobody passed stays unknown and becomes a warning. A failed rule returns the full report and exit 4.

`--dry-run` changes nothing, because the command writes nothing.

## Seeded places

r/MacOS, r/unixporn, r/mac, r/macsetups, r/commandline, r/MacApps, and Hacker News.

Every rule in the answer carries `source` and `verified`. The same citations are in `skills/startup-launcher/references/community-rules.md`. Read on 2026-12-31. A live page wins when it disagrees.

## Schema

`mktg schema community --json` has the flags and the shape of the answer.
