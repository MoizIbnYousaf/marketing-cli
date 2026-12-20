# Publish Index

Distribution routing index. Live output from `mktg schema publish --json` and `mktg publish --list-adapters --json` wins on conflict.

## Refresh Commands
```bash
mktg publish --list-adapters --json
mktg publish --adapter mktg-native --list-integrations --json
mktg publish --adapter postiz --list-integrations --json
mktg publish --adapter postiz --diagnose --json
mktg catalog info postiz --json --fields configured,missing_envs,resolved_base
```

## Adapters

| Adapter | Role | Credentials | Reality |
|---|---|---|---|
| `mktg-native` | Local agent-first queue | None | Stores account, providers (`x`, `tiktok`, `instagram`, `reddit`, `linkedin`), queue/history in `.mktg/native-publish/`. Does NOT post externally. |
| `postiz` | External social catalog (30+ providers) | `POSTIZ_API_KEY`, `POSTIZ_API_BASE` | Creates Postiz drafts over raw HTTP (AGPL firewall). Retries `/api` for self-host roots. |
| `typefully` | X/threads specialist | `TYPEFULLY_API_KEY` (+ `TYPEFULLY_SOCIAL_SET_ID`) | API v2 drafts; `metadata.publish_at` (`now`, `next-free-slot`, ISO 8601) requests schedule/publish; status follows Typefully's response. |
| `resend` | Email send | `RESEND_API_KEY` | Transactional/email dispatch. Run `mktg email qa` first. |
| `file` | Safe local export | None | Writes publish artifacts to `.mktg/published/`. |

## Per-Item Status Truth

Every item in `adapters[].results[]` carries a `status` from this enum. Never paraphrase into a stronger claim:

| Status | Meaning | Adapters |
|---|---|---|
| `queued-local` | Written to local `.mktg/native-publish/` queue. NOT posted externally. | `mktg-native` |
| `draft-external` | Draft created on external service. NOT scheduled/sent. | `postiz`; `typefully` when answer is `draft` |
| `sent` | Confirmed sent/scheduled on external network. | `resend`; `typefully` when answer is `scheduled`, `publishing`, or `published` |
| `written-file` | Exported to `.mktg/published/` on disk. | `file` |
| `failed` | Rejected or unconfirmed. Check provider before re-sending if detail says "Unconfirmed". | all |
| `skipped` | Dry-run preview or idempotency sent-marker hit. | all |

Counts: `published` counts `sent` items ONLY. Staged work counts separately: `drafts`, `queuedLocal`, `writtenFiles`, plus `failed`. Any `failed` item exits `4` with full JSON on stdout (dry runs included).

## Platform Routing Precedence

- **X / Twitter:** `mktg-native` (local queue); `typefully` (canonical for live threads); Postiz fallback; `file`.
- **Instagram / TikTok / Reddit:** (1) `mktg-native` queue if account exists -> (2) `postiz` if `POSTIZ_API_KEY` -> (3) browser profile from `brand/stack.md` -> (4) `file`.
- **LinkedIn / Threads / Bluesky / Mastodon:** `postiz` if configured -> `typefully` if configured -> `file`.
- **YouTube:** `postiz` if configured -> browser profile -> `file`.
- **Facebook:** browser profile only (not in Postiz/Typefully) -> `file`.
- **Pinterest / Discord / Slack:** `postiz` -> `file`.

## Existing Typefully campaigns

Check the exact linked profile before uploading. For a new single-platform item use `metadata.expected_profile_url` to check it on confirmation. A plan with `metadata.plan_at` stays inert and counts as an external draft. Never combine it with `publish_at`. For revisions use the original provider ID, a fresh timestamp and the Typefully update preview. Keep a scheduled date unchanged unless the user authorizes a timing change.

## Safe Publish Sequence

1. Generate platform-native copy (`content-atomizer` for long-form sources).
2. Inspect adapters/integrations (above). Run `--diagnose` for Postiz before live drafting.
3. Run `--dry-run --input '<manifest-json>' --json` first (writes nothing, exits 4 if unplannable).
4. Show preview and get explicit user approval.
5. Run `--confirm --input '<manifest-json>' --json`.
6. Read every `adapters[].results[].status`; never say "posted" for `queued-local` or `draft-external`.
7. Mirror to Studio if running (`rules/studio-api-index.md`).

## Failures & Native Notes
- Listings (`--list-integrations`, `--native-list-posts`) never write; missing account returns `accountState: "missing"`.
- Postiz 429 (30/hr cap): report exact sent/waiting counts and reset time, fall back to Typefully for covered platforms or `file` for the rest. Re-run same manifest after reset; sent-markers skip accepted items.
- Corrupt sent-marker or unreadable `account.json`: fails closed (exit 4); never auto-wipe.
