# Asset rights and clearance

`mktg rights` keeps what a project knows about each picture, film and sound in `marketing/assets/rights.json`. The key is the SHA-256 of the file. A later export is a new file.

```bash
mktg rights list --json
mktg rights add marketing/video/launch/final.mp4 --input - --dry-run --json < clearance.json
mktg rights check marketing/video/launch/final.mp4 --platform youtube --caption "Launch film" --json
```

## What a record holds

| Field | Meaning |
|---|---|
| `audio` | `music`, `sfx-only`, `voice`, `none` or `unknown` |
| `thirdParty` | Each outside element: `what`, `license`, and the `credit` line the caption must carry |
| `people` | `none`, `present` or `unknown`, with an optional `peopleNote` |
| `clearedPlatforms` | Places this file may go. `youtube` and `youtube-shorts` are different places |
| `holds` | Each hold has a `reason` and an `owner`. Any hold stops every place |
| `clearedBy` / `clearedAt` | Who cleared it, and when. Required when any place is cleared |

## What publishing does

`mktg publish`, a post put in the outbox, a scheduled send, and opening a post for the person to send, refuse a local file when:

- it is not in the register
- it is on hold
- it is not cleared for that place
- a required credit is missing from the caption

A remote media address cannot be hashed, so Postiz refuses `mediaUrl`. The `file` adapter stays on this computer: it warns and still writes. `instagram-standalone`, `tiktok-business` and `linkedin-page` count as Instagram, TikTok and LinkedIn.

`--dry-run` on `mktg rights add` writes nothing. `mktg rights check` exits 4 when the file may not go.
