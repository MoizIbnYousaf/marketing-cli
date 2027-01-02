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
| `clearedPlatforms` | Places this file may go. `youtube` and `youtube-shorts` are different places. A name mktg does not know is refused. For a Postiz channel that is not in the list, write `postiz:` and its id, such as `postiz:skool` |
| `holds` | Each hold has a `reason` and an `owner`. Any hold stops every place |
| `clearedBy` / `clearedAt` | Who cleared it, and when. Required when any place is cleared |

## What publishing does

A project without `marketing/assets/rights.json` has not begun to keep a register. `mktg publish` then goes on, and names the files that nobody cleared in `warnings`. A post that already waits in the outbox still leaves.

The first `mktg rights add` creates the register. From then on `mktg publish`, a scheduled send, and opening a post for the person to send refuse a file when:

- it is not in the register
- it is on hold
- it is not cleared for that place
- a required credit is missing from the caption

This also holds for posts that were put in the outbox before the register existed, so record their files too. `mktg rights add` names them in `heldUp`, each with the file that is missing, and `mktg status` and the brief say it until they can leave. One that was refused at its time waits as `failed`: record the file, then run `mktg outbox retry <id>`.

An item that is already with Postiz or Typefully is reported as already sent, whatever the register says by now.

## Pictures and films on the web

`mediaUrl` for Postiz, `picture_urls`, `video_url` and `cover_url` in `metadata.settings.<platform>`, a picture in the Postiz settings, and Typefully `media_ids` and `part_media_ids` have no bytes here to hash. With a register they are refused until the address itself, or `typefully:<id>`, is recorded:

```bash
mktg rights add https://harbor.example/tea.jpg --input '{"audio":"none","people":"none","clearedPlatforms":["instagram"],"clearedBy":"<who cleared it>"}' --json
```

Such a record is about the address. What lies there may change, so attach the file itself where the place takes one. An address with a signature or a key in it is refused.

## Shorts

`youtube` and `youtube-shorts` are two places. A post to YouTube is checked as `youtube`. When it is a Short, set `metadata.settings.youtube.short` to `true`, with `direct` or Postiz: then it is checked as `youtube-shorts`. mktg looks at the film first and refuses one that is wider than high, longer than three minutes, or that does not say so.

## Holds

A hold stops every place. `mktg rights add` for a file on hold is refused when the new record does not mention `holds`. `"holds": []` lifts it.

## The rest

The `file` adapter stays on this computer: it warns and still writes. `instagram-standalone`, `tiktok-business` and `linkedin-page` count as Instagram, TikTok and LinkedIn. `--dry-run` on `mktg rights add` writes nothing. `mktg rights check` exits 4 when the file is not cleared, also when there is no register yet. `enforced` says whether publishing would refuse it.
