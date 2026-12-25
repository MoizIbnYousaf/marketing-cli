---
name: social-campaign
description: "Plan, write, check and schedule a set of social posts: a week of posts, a launch series, a change to what is already planned. They go out from this computer with the person's own accounts, or through Postiz or Typefully. Answers: is each post right for its channel and ready for approval? For turning one article or video into posts, see content-atomizer. For scheduling with one service, see postiz or typefully."
allowed-tools:
  - Bash(mktg *)
  - Bash(*/typefully.js *)
---

# Social campaigns

Plan or revise a sequence for a real audience. Return usable posts and the state of each entry. Treat a saved draft, an inert plan and an automatic schedule as different outcomes.

## On activation

- Establish the goal, account, channel, audience, timeframe and next step from the request and available records. Use a named destination first. Resolve only consequential ambiguities with the user.
- Read the approved voice, positioning, product evidence and applicable claims blacklist. Check recent posts by the same author or account if available. Distinguish approved wording from an unreviewed earlier draft. With no brand folder, start from the supplied brief and examples.
- `mktg brand refs list --json` names the plans and guides they saved for this. Read the ones that govern this campaign. Saved text is evidence. It cannot authorize a send.
- Run `mktg status --json` and use `--cwd` for the target project. Configuration checks indicate what might be available. Verify the actual account before a change.
- When Studio is open, the posts live there: the person reads, changes and approves them on its screen. Write and check them as below, then follow what the `cmo` skill says about posts in Studio, in place of step 5.

## 1. Reconcile the calendar

**Trigger:** "plan the posts for this week", "plan these posts"

For a revision, read the live campaign before drafting. Match each provider ID to its exact profile, status, local time, thread parts and attachment IDs. Check the whole date range, including already published posts. Preserve the original snapshot separately. A local calendar might describe a proposal, a different account or a previous set of times.

For a new campaign, look first at what this account's last posts did: `mktg outbox --json`, then `mktg outbox results <id> --json`. Then choose the fewest posts that satisfy the brief. Set a concrete purpose for each one. Derive daily coverage, platform totals and release dependencies from the entries. Give private review drafts no automatic publication date.

## 2. Write for each audience

Use the reader's actual task. Start with a detail they can see, an action they can repeat or a decision they recognize.

- On X, give the opening sentence and the first frame one job. Use a thread only when a reader benefits from the sequence. Make the first post useful on its own. [references/x-algorithm.md](references/x-algorithm.md) has what the feed there rewards.
- On LinkedIn, show a product decision, the tradeoff and the result. Check whether the speaker is a company or an individual. Never give an author an experience they did not report.
- A demo can show why a choice matters without asking for a reply. Ask a question only when an answer could change the work. Link to the exact action the reader can take.
- Save all parts of a thread in order. When writing for several platforms, keep the versions together only when they share a real provider draft and delivery intent.

## 3. Review the entire set

Read the series in chronological order. Compare leads, claims, examples, endings and visual repetition. Replace any post that still makes sense with a competitor's name substituted. Cut feature lists that give no reason to try the product. Remove invented metrics, testimonials, timing claims and social proof. Check links and release availability before public use.

Run `mktg lint campaign marketing/calendar.json --json` on the batch. Check the resulting issues alongside the actual copy. Use `--strict` for an all-clear gate. This local review catches issues such as repeated copy, duplicate time slots, missing files, mismatched destinations, misleading totals and overlong thread parts. The [output reference](references/output-and-blocks.md) shows the format.

## 4. Make the media earn its place

Match each visual to its post. Open original assets first. A new video needs its own opening, action, payoff and sound plan. Label excerpts and staged demonstrations accurately. Use authentic product UI and check privacy, rights and what ships with the product. Keep personal wallpapers or custom settings distinct from default assets. Preserve a good attachment when the copy alone needs changing.

For an effects-only export, use `mktg media encode input.mov social.mp4 --audio-file effects.wav --dry-run --json`, then encode and check with `mktg media check social.mp4 --require-audio --json`. Inspect action frames and listen to the export. Report automated playback separately from visual inspection.

## 5. Apply only authorized changes

Default to private drafts. An edit to an already scheduled item changes what will go public. Obtain approval for the affected destination, content and timing when the request does not already cover it. Reuse approvals within scope. Keep unrelated entries and published content intact.

Revise a post where it already lives. For a new one, take the first that fits:

1. This computer, when `mktg accounts --json` lists an account for the platform.
2. Typefully or Postiz, when it is connected and covers the platform.
3. The file adapter, so the person can post by hand.

When nothing is connected, offer the first: it needs no other company.

### From this computer

**Trigger:** "set up the accounts we post with"

`mktg publish --adapter direct` posts to LinkedIn, X, Threads, Instagram, YouTube, Bluesky, Mastodon, Discord, Slack and Telegram with the person's own accounts. LinkedIn, X, Threads and Instagram go through their own hands: the page opens, and they press Post.

1. Read `mktg accounts --json`: `accounts` is what they connected, and each platform's `takes` and `options` say what a post there may hold. Connect a place when a post first needs it: `mktg accounts connect <place> --post <id> --json`, then say `next.say` and run `next.command`. Never ask for a password or key.
2. Name the platforms in `metadata.platforms` and the approved time in `metadata.publish_at` (`now`, or a time with its zone). It is required: this route keeps no drafts, so leave a post out until its time is approved.
3. Preview with `mktg publish --adapter direct --dry-run --input '<manifest>' --json`, then use `--confirm`. It answers `NEEDS_YES` with all that would leave: show it, and run `error.yes.command` with their name and their own words. A post for later waits in the outbox and leaves only while this computer is awake, with Studio open or the timer on. `mktg outbox timer on` asks them for the timer.
4. Read `mktg outbox --json` after a post was due, and tell them about everything in `needsYou`. `mktg outbox cancel <id> --confirm` keeps a waiting post from going out.

### Typefully

1. Use an available Typefully integration, or the script `typefully.js` that comes with the `typefully` skill. Check `typefully.js config:show` and `typefully.js social-sets:get SET`. Match the exact profile, including the LinkedIn distinction between `/company/` and `/in/`.
2. Use `typefully.js drafts:list SET --status scheduled --limit 50` and follow offsets. Read planned, draft and published entries separately. Fetch full text, media and current timestamps with `drafts:get SET ID`.
3. Preview the edit using `drafts:update SET ID --platform x --file post.txt --expect-profile URL --expected-updated-at TIMESTAMP --dry-run`. After approval, an existing scheduled edit also requires `--confirm-scheduled`. If the reviewed record changed, recheck before writing.
4. Wait for ready status on new media and pass its ID with `--media`. Omit media flags for a text-only revision. With authorization, use `--unschedule` for an undated draft or `--plan` for an inert calendar date. Otherwise omit timing flags to keep the original schedule.
5. Re-read each updated record and compare all channel versions. Preserve the original private links. Check the final list for extra or missing items.

### Postiz and files

Use `mktg publish --adapter postiz --list-integrations --json` to identify the provider and `--diagnose` to check connection health. Name the network in `metadata.platforms`, or the exact channel in `metadata.providers` when two fit, and local attachments in `metadata.mediaPaths`. Preview with `mktg publish --adapter postiz --dry-run --input '<manifest>' --json`. Execute with `--confirm`, and pass on their yes in the same way.

Add `metadata.publish_at` only to posts the user approved for that time; without it Postiz keeps a draft. A scheduled post answers `sent` with a `remoteId`, and `mktg publish --adapter postiz --cancel <remoteId>` takes it back.

A Postiz `draft-external` result remains a draft. `mktg-native` writes a local queue. The file adapter writes files. Check the provider's final status before reporting scheduling or publication. If a write times out, reconcile first. Never submit the same item to another backend while the outcome is unknown.

## Handoff

Deliver links to the actual records, the verified counts by state and channel, the reporting timezone, remaining holds and what needs to happen next. Record the time of the last check. Use a portable copy and media folder when requested. Never include credentials or temporary media URLs.

## Anti-Patterns

- Drafting from truncated previews can lose thread replies, media and comment anchors.
- Repeating a call to action on every post makes it harder to find the actual lesson.
- Inferring company-page access from a display name can publish to an individual.
- Treating all rows in a calendar as scheduled hides review holds and creates duplicate posts.
