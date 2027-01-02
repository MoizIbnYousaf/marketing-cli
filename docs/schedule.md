# Schedule ledger

`mktg schedule` keeps one list of posts across every platform in `marketing/schedule.json`. A planned time is not a schedule. An entry is `scheduled` only with an external id. It is `published` only with a permalink. The first entry says in which timezone the days of the ledger are.

## States

| State | Meaning |
|---|---|
| `planned` | Written down, with a time and timezone. Nothing on a platform has confirmed it. |
| `scheduled` | A platform or service holds it, and `externalId` is that id. |
| `sent` | It is out, and the place gave no link, as Slack does. `externalId` says which post it is. Add the `permalink` to make it `published`. |
| `published` | It is out, and `permalink` is the public link. |
| `failed` | It did not go out. `reason` says why. |
| `held` | It must not go out yet, or it may be out already and nobody could confirm it. `reason` says which. |

YouTube uploads that were blocked stay `planned` or `held`. They are never `scheduled` without an id from the place that holds them.

## Commands

```bash
mktg schedule list --json
mktg schedule list --day 2027-01-04 --platform youtube --json
mktg schedule add --platform tiktok --account RiceApple --caption marketing/captions/short.md --asset marketing/media/short.mp4 --planned-at 2027-01-04T15:00:00-05:00 --timezone America/Toronto --dry-run --json
mktg schedule update short-1 --state scheduled --external-id yt-123 --json
mktg schedule verify --json
mktg schedule recheck --json
```

`--dry-run` writes nothing. `list` can filter by day, platform or state. Posts that wait in the outbox and have no entry, as those of Marketing Studio, stand in `notInLedger`. `verify` checks honest states, files and SHA-256 hashes, and names outbox posts of this project that are missing from the ledger. `recheck` re-runs `mktg lint copy` and the rights checks on every entry that is not out yet and on the posts that wait in the outbox alone, and lists what needs fixing. Once the project has `marketing/assets/rights.json`, that is the check of [rights.md](rights.md) for the place and caption of the entry. Neither command calls a platform.

A time is written with `Z`, or with the offset that the timezone has on that day: `2027-07-04T15:00:00-05:00` is refused for America/Toronto, which is at `-04:00` in July. `update` takes a new hash only of a file that you give it, so another change does not hide that a file is no longer the recorded one.

When `marketing/schedule.json` already exists, a confirmed `mktg publish` to Typefully, Postiz or this computer's outbox updates matching rows. A row matches by its outbox id or external id. Without one it must be the only row for that place with the same caption, for the outbox also the same account, that is not out and that no other post holds. When several rows could be it, none is changed: `verify` then names the outbox post, and `update --outbox-id` ties it to its row. An answer that leaves open whether the post is there makes the row `held`, not `failed`. A Typefully or Postiz draft stays `planned`. A scheduled item becomes `scheduled` only when the service returned an id. The outbox does the same when a post of this project changes. Taking a scheduled Typefully or Postiz item back marks the matching row `held`.
