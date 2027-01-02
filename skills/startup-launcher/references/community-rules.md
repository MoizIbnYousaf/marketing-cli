# Community rules for a launch

Read on 2026-12-31. These are the seeded rules behind `mktg community list` and `mktg community check`. A live page wins when it disagrees. Nothing here posts.

## How to use it

```bash
mktg community list --for window-manager --json
mktg community check marketing/launch/reddit.md --to r/MacOS --at 2027-01-02T12:00:00Z --json
```

Pass `--karma`, `--account-days`, `--project-days`, `--windows` and `--apps` when those numbers are known. Leave a number out when nobody counted it. The check then warns instead of inventing a pass. It also warns about each rule it cannot see from a draft, such as one post per week, a near-default setup, or whether the thing can be tried: look at those yourself. For The App Pile, pass `--trust app-pile`.

## Seeded communities

| Place | Rule | Source | Verified |
|---|---|---|---|
| r/MacOS | Self-promotion only Saturday 00:00 to 23:59 UTC, one promo per user per week, disclose that you are the developer, no link-only posts | https://www.reddit.com/r/MacOS/comments/1rsxzup/new_policy_introducing_developer_saturday/ | 2026-12-31 |
| r/MacOS | Posts must be related to macOS | https://www.reddit.com/r/MacOS/wiki/rules | 2026-12-31 |
| r/unixporn | Near-default or premade setups are removed. Screenshots need at least two windows from two different applications. Title needs the WM or DE in square brackets | https://www.reddit.com/r/unixporn/wiki/faq | 2026-12-31 |
| r/unixporn | Stricter enforcement of defaults and premade configs | https://www.reddit.com/r/unixporn/comments/1g701zr/update_on_rules_and_quality_control/ | 2026-12-31 |
| r/mac | Promotion of anything you made is banned, free or paid. Pictures of Macs only on Friday UTC. No generative AI content | https://www.reddit.com/r/mac/wiki/rules | 2026-12-31 |
| r/macsetups | Links to your app are a no, unless a moderator agreed beforehand | https://www.reddit.com/r/macsetups/wiki/index/ | 2026-12-31 |
| r/commandline | AI-written post text and titles are banned. Projects under 30 days old are removed. Disclose affiliation with paid things | https://www.reddit.com/r/commandline/wiki/rules | 2026-12-31 |
| r/MacApps | Main feed needs 200+ karma, a 60+ day account, PCP + Trust labels, and a pricing flair. Window managers go to The App Pile unless the app is on the Mac App Store or the account has developer flair | https://www.reddit.com/r/macapps/comments/1xo5ky1/rmacapps_moderation_update_phase_4_clearer_rules/ | 2026-12-31 |
| r/MacApps | Wiki rules repeat the main-feed baseline | https://www.reddit.com/r/macapps/wiki/rules | 2026-12-31 |
| Hacker News | Show HN title begins with "Show HN". The thing must be tryable. No generated text. No uppercase or exclamation in titles. Do not ask for votes | https://news.ycombinator.com/showhn.html and https://news.ycombinator.com/newsguidelines.html | 2026-12-31 |

## A community that is not in the list

`mktg community check` then answers `NOT_FOUND`. Read the place itself: the rules beside its posts, its wiki, and the posts pinned at the top. Reddit refuses many page readers, so use the browser, or ask the owner to copy the rules. Write down, with the link and the day:

- [ ] May you show something you made at all? Only on one day, only in a weekly thread, or after a moderator said yes?
- [ ] How old must the account be, and how much karma does it need?
- [ ] Is a label (flair) or a form of title asked for?
- [ ] May the post have a link? Must it say that you made it?
- [ ] Is AI-written text banned? Then the owner writes it alone.

Nothing found about showing your own work? Ask the moderators in a message, and wait for the answer. Show the owner what you found together with the draft.

## What the check cannot do

It does not open Reddit or Hacker News. It does not know karma or account age unless you pass them. It cannot prove who wrote a sentence. When a community bans AI-written text, the check warns, and fails only if `--ai-written` is set.
