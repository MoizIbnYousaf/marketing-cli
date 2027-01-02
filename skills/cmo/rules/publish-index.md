# Publish Index

Distribution routing index. Live output from `mktg schema publish --json` and `mktg publish --list-adapters --json` wins on conflict.

## Refresh Commands
```bash
mktg publish --list-adapters --json
mktg accounts --json        # what this computer can post to by itself
mktg accounts limits --json # sourced caps, verification, scheduling by surface
mktg accounts ready <place> --json  # can I post or schedule this now?
mktg outbox --json          # what waits, what went out, needsYou[], timer
mktg schedule list --json   # the ledger across every platform, and in notInLedger[] what waits in the outbox alone
mktg schedule recheck --json # lint and rights on everything not yet out, in the ledger or only in the outbox
mktg publish --adapter postiz --list-integrations --json
mktg publish --adapter postiz --diagnose --json
mktg catalog info postiz --json --fields configured,missing_envs,resolved_base
```

## Adapters

| Adapter | Role | Credentials | Reality |
|---|---|---|---|
| `direct` | Posts from this computer, no service in between | None to begin with | The first choice for every platform it covers, unless the person posts with Typefully, Postiz or another service already: then that one stays. `metadata.publish_at` is required (`now` or a time with its zone). Goes into the outbox, and leaves when its time comes. |
| `mktg-native` | Local queue | None | Keeps manual profiles (`x`, `tiktok`, `instagram`, `reddit`, `linkedin`, `youtube`) and drafts in `.mktg/native-publish/`. Registration grants no posting access. Check `mktg accounts ways` for delivery. |
| `postiz` | External social catalog (30+ providers) | `POSTIZ_API_KEY`, `POSTIZ_API_BASE` | Drafts over raw HTTP (AGPL firewall); `metadata.publish_at` (`now`, `next-free-slot`, ISO 8601) schedules instead, and `--cancel <remoteId>` takes a scheduled post back. Retries `/api` for self-host roots. |
| `typefully` | X/threads specialist | `TYPEFULLY_API_KEY` (+ `TYPEFULLY_SOCIAL_SET_ID`) | API v2 drafts; `metadata.publish_at` (`now`, `next-free-slot`, ISO 8601) requests schedule/publish; status follows Typefully's response. |
| `resend` | Email send | `RESEND_API_KEY` | One email per item, each with its own key. A second run skips what went out, and after an unclear answer it repeats the same call, which Resend sends once. Run `mktg email qa` first. |
| `file` | Safe local export | None | Writes each text to `.mktg/published/<campaign>-<place>-<number>.txt`, or to `metadata.filename`. `detail` says where, and when a `filename` replaces other words. |

## Per-Item Status Truth

Every item in `adapters[].results[]` carries a `status` from this enum. Never paraphrase into a stronger claim:

| Status | Meaning | Adapters |
|---|---|---|
| `queued-local` | Written to local `.mktg/native-publish/` queue, or a `direct` post waiting for a sign-in. NOT posted externally. | `mktg-native`; `direct` when every place of the item is `posts[].state` `sign-in` |
| `yours` | In the outbox for the person to send themselves. NOT posted. | `direct` when every place of the item is `posts[].state` `yours` |
| `draft-external` | Draft created on external service. NOT scheduled/sent. | `postiz` without `publish_at`; `postiz` or `typefully` when the service kept a draft |
| `sent` | Confirmed sent/scheduled on external network. | `resend`; `direct` when it is out or waits in the outbox (`posts[].state` says which); `typefully` and `postiz` when the service has it scheduled, publishing, or published |
| `written-file` | Exported to `.mktg/published/` on disk. | `file` |
| `failed` | Rejected or unconfirmed. Check provider before re-sending if `mayBeThere` is `true` or detail says "Unconfirmed". | all |
| `skipped` | Dry-run preview or idempotency sent-marker hit. | all |

Counts: `published` counts `sent` items ONLY. Staged work counts separately: `drafts`, `queuedLocal`, `writtenFiles`, plus `failed`. Any `failed` item exits `4` with full JSON on stdout (dry runs included).

The project ledger is `mktg schedule`. Never call a row scheduled without `externalId`, and never call it published without `permalink`. `sent` is out on a place that gave no link. `held` may be out already: read its `reason`. A planned Typefully draft, a blocked upload, or a post the person still has to send stays `planned` or `held`.

## Posting from this computer (`direct`)

**Trigger:** "connect an account", "post to linkedin, x or bluesky", "sign in to an account again"

```json
{"name": "launch", "items": [{"type": "social", "adapter": "direct", "content": "The post itself",
  "metadata": {"platforms": ["bluesky", "linkedin"], "publish_at": "2027-01-05T09:00:00-05:00",
    "mediaPaths": ["marketing/launch/door.png"], "mediaAlt": ["A red door by the harbor"],
    "settings": {"bluesky": {"languages": ["en"]}}}}]}
```

- **Before you write,** read `platforms[]` in `mktg accounts --json`: `takes` says what fits in one post, and `options` names everything `metadata.settings.<platform>` may hold. `--dry-run` checks the whole post and sends nothing.
- **Before you post or schedule,** run `mktg accounts ready <place> --kind <post|reel|short|video> --when <now|schedule> --surface <studio|web|app|api|mktg> --json`. `can` is `yes`, `no`, or `unknown`. On `unknown` read `why`, and ask the page or the person. Name the account with `--account` when several are connected. A number the platform does not publish stays unknown. If Studio or the API says a daily limit was reached, note it: `mktg accounts note <place> --input '{"hit":{"kind":"daily-upload","said":"<the words shown>"}}' --json`. Phone verification on YouTube does not by itself lift the daily upload cap. Instagram web cannot schedule Reels; TikTok Studio can schedule.
- **Connect a place when a post first needs it**, one at a time: `mktg accounts connect <place> --post <id> --json`. Say `next.say`, then run `next.command`. The person presses once, here or in Studio (`place.connect`). Never ask for a password or key in chat, and never send them to a developer page. Only when they say that they have an app of their own there: `mktg accounts add <place> --with-key` in their own terminal.
- **X, Threads, LinkedIn and Instagram** have a personal handoff through `outbox.open`. X and Threads open with the post in the composer, the other two get it copied, and the person presses Post. For a CMO working in Terminal Browser, follow "When a connector fails or the destination needs a browser" in `studio-posts.md` first. Use one handoff per delivery.
- **With an app of their own** X takes money for every post, and for each part of a thread: say so first. Threads and Instagram then fetch pictures from the web: put the picture on the person's own site and give its address in `settings.<platform>.picture_urls`.
- **Several accounts on one platform:** name one in `metadata.account` (its name or id). mktg does not choose. `"account": false` says that the person posts this one themselves.
- **One item goes to all its platforms or to none.** Each becomes a post in the outbox with its own id.
- **This computer does the sending.** It has to be awake at the time, with the timer on (`mktg outbox timer on` on macOS via `launchd`, which asks for their yes; on Linux, schedule `mktg outbox run --timer --json` every minute via `cron` or a `systemd --user` timer) or Studio open. A post up to three hours late still goes. After that it waits as `late` for the person.
- **Watching it:** read `mktg outbox --json` at the start of a session and after a post was due. Tell the person about everything in `needsYou[]`: `failed` did not go out, `late` needs their yes, `unclear` may be out. For `unclear`, they look on the platform first. It is there: `mktg outbox mark-sent <id>`. It is not: `mktg outbox retry <id> --not-out <changedAt>`, with the `changedAt` of the post when they looked. Both ask for their yes. `yours` is one they send themselves, on its day: `mktg outbox open <id> --json`, then ask if it is out. `sign-in` waits for one press: `mktg accounts connect <place> --post <id> --json`. It keeps their yes and goes out after it, so never ask for the yes again.
- **A sign-in that ends** is in what `mktg status` and the brief say, with its command. Say it once, in those words. When a place is in doubt: `mktg accounts check --json`.
- **How it did:** `mktg outbox results <id> --json` gives likes, replies, reposts and views where the platform reports them. Null or missing means not reported, not zero.
- `mktg outbox take-down <id>` deletes a public post, and asks for their yes every time.

## Platform Routing Precedence

1. `typefully` or `postiz`, when they post with it already.
2. `direct` for everything else it covers. It knows which posts it can send, and which the person sends.
3. A browser profile from `brand/stack.md`, for TikTok, Reddit and Facebook.
4. `file`, so the person can post it by hand.

`mktg-native` only keeps a copy on this computer. Nothing sends it, so it is never the answer to "post this". When the brief names posts in that old queue, ask the person, then run `mktg studio do queue.take-over`: they become posts to finish, each with its own yes. `{"only": []}` when they want none of them.

## Existing Typefully campaigns

Check the exact linked profile before uploading. For a new single-platform item use `metadata.expected_profile_url` to check it on confirmation. A plan with `metadata.plan_at` stays inert and counts as an external draft. Never combine it with `publish_at`. For revisions use the original provider ID, a fresh timestamp and the Typefully update preview. Keep a scheduled date unchanged unless the user authorizes a timing change.

## Safe Publish Sequence

1. Generate platform-native copy (`social-campaign` Atomize Long-Form Content for long-form sources).
2. Inspect adapters/integrations (above). Run `--diagnose` for Postiz before live drafting.
3. For every local picture or video, `mktg rights check <file> --platform <place> --caption "<the caption>" --json`. Record a missing clearance with `mktg rights add` first. Check a picture on the web by its address. A hold, a place it is not cleared for, or a credit missing from the caption stops the post. Without `marketing/assets/rights.json` publishing only warns. For a YouTube Short set `metadata.settings.youtube.short` to `true` and check `--platform youtube-shorts`.
4. Run `--dry-run --input '<manifest-json>' --json` first (writes nothing, exits 4 if unplannable).
5. Run `--confirm --input '<manifest-json>' --json`. What stays on this computer is done now. Anything else answers `NEEDS_YES` and sends nothing.
6. Pass on their yes, as below.
7. Read every `adapters[].results[].status`; never say "posted" for `queued-local`, `yours` or `draft-external`.
8. Mirror to Studio if running (`rules/studio-api-index.md`). A social post the person approves in Studio goes through `rules/studio-posts.md` instead: Studio sends it, so do not publish it again here.

## Their yes

`mktg` sends, changes or spends nothing for the person without a yes that covers exactly that. This holds for `publish`, `outbox`, `tool`, `teardown run`, `leads`, `studio do` and every other command. The answer is exit 2 with `NEEDS_YES`:

- `error.yes.leaves`: all that would leave. Show the person all of it, word for word, with pictures, accounts, time and price.
- `error.yes.say`: the question to ask them.
- `error.yes.command`: what to run when they say yes. Fill in their name and their own words, for example `--yes-by "Ana" --said "Yes, send it"`, and leave the code after `--yes-to` as it is: it says what they saw.

A yes is good for one go and for exactly this. It counts only for what a command has shown, so run the command once without a yes first. When a word, a picture, an account or the time changed, the answer says what, and you ask again. Running a refused command again never helps. Never write a yes they did not give: their words stand in `marketing/yes.json`, which they can read. What they approved in Studio, or with `mktg grow approve` on this computer, is a yes already.

On a Grok Bot, show that exact copy in the chat and wait for the person's own words. An Auto Review card is not this yes. Follow `grok-bot.md`.

## Failures & Native Notes
- The listing `mktg publish --adapter <name> --list-integrations --json` never writes. Without a key it says which one is missing (exit 3).
- Postiz 429 (hourly cap on creates): report exact sent/waiting counts and reset time, send the waiting items with `direct` where the account is connected, then Typefully, or `file` for the rest. Re-run same manifest after reset, without the items you sent another way: sent-markers only skip what Postiz accepted.
- Corrupt sent-marker or unreadable `account.json`: fails closed (exit 4); never auto-wipe.
