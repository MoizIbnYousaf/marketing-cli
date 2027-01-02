# Typefully CLI Commands & Examples

## Commands Reference

### User & Social Sets

| Command | Description |
|---------|-------------|
| `me:get` | Get authenticated user info |
| `social-sets:list` | List all social sets you can access |
| `social-sets:get <id>` | Get social set details including connected platforms |

### Drafts

All drafts commands support an optional `[social_set_id]` - if omitted, the configured default is used.
**Safety note**: For commands that take `[social_set_id] <draft_id>`, if you pass only a single argument (the draft_id) while a default social set is configured, you must add `--use-default` to confirm intent.

| Command | Description |
|---------|-------------|
| `drafts:list [social_set_id]` | List drafts (add `--status scheduled` to filter, `--sort` to order) |
| `drafts:get [social_set_id] <draft_id>` | Get a specific draft with full content (single-arg requires `--use-default` if a default is configured) |
| `drafts:create [social_set_id] --text "..."` | Create a new draft (auto-selects platform) |
| `drafts:create [social_set_id] --platform x --text "..."` | Create a draft for specific platform(s) |
| `drafts:create [social_set_id] --all --text "..."` | Create a draft for all connected platforms |
| `drafts:create [social_set_id] --file <path>` | Create draft from file content |
| `drafts:create ... --media <media_ids>` | Create draft with attached media |
| `drafts:create ... --reply-to <url>` | Reply to an existing X post |
| `drafts:create ... --community <id>` | Post to an X community |
| `drafts:create ... --share` | Generate a public share URL for the draft |
| `drafts:create ... --scratchpad "..."` | Add internal notes/scratchpad to the draft |
| `drafts:update [social_set_id] <draft_id> --text "..."` | Update an existing draft (single-arg requires `--use-default` if a default is configured) |
| `drafts:update [social_set_id] <draft_id> --tags "tag1,tag2"` | Update tags on an existing draft (content unchanged) |
| `drafts:update ... --share` | Generate a public share URL for the draft |
| `drafts:update ... --scratchpad "..."` | Update internal notes/scratchpad |
| `drafts:update [social_set_id] <draft_id> --append --text "..."` | Append to existing thread |

### Editing a live queue

| Option | Behavior |
|---|---|
| `drafts:list SET --limit 50 --offset 50` | Read the next page. Filter scheduled, planned, draft and published separately. |
| `--dry-run` | Preview create, update, schedule, publish or media upload without changing the service. Updates read the existing draft. |
| `--expected-updated-at VALUE` | On update, compare against the precise timestamp from drafts:get. |
| `--expect-profile URL` | Require an exact connected HTTPS profile for a single platform before changing it. |
| `--confirm-scheduled` | Allow a previously approved change to an automatically publishing item. |
| `--unschedule` | Clear its date. The item returns to drafts. This affects every channel in the item. |
| `--plan TIME` | Put a draft on the calendar without automatic publication. Use next-free-slot or an ISO datetime with timezone. |
| `--clear-media` | Remove attachments explicitly. A normal text edit preserves each post’s attachments. |

If you change only one account’s text in a multi-platform draft, pass `--platform` explicitly. A timing change always affects the whole draft. Read back the status, date, media and each thread part. Re-fetch after an uncertain response before doing anything else.

### Scheduling & Publishing

**The person's yes:** `drafts:publish`, `drafts:schedule`, `--schedule`, `--share` and new words in a scheduled post answer `NEEDS_YES` (exit 2) and send nothing. Show the person all of `error.yes.leaves` and ask `error.yes.say`. After their yes run `error.yes.command` from the project's folder, with their name in `--yes-by` and their own words in `--said`, and leave its `--yes-to` as it is. The yes covers exactly what was shown, once, and stands in `marketing/yes.json`. Ask about one post at a time.

**Safety note**: These commands require `--use-default` when using the default social set with a single argument (to prevent accidental operations from ambiguous syntax).

| Command | Description |
|---------|-------------|
| `drafts:delete <social_set_id> <draft_id>` | Delete a draft (explicit IDs) |
| `drafts:delete <draft_id> --use-default` | Delete using default social set |
| `drafts:schedule <social_set_id> <draft_id> --time next-free-slot` | Schedule to next available slot |
| `drafts:schedule <draft_id> --time next-free-slot --use-default` | Schedule using default social set |
| `drafts:publish <social_set_id> <draft_id>` | Publish immediately |
| `drafts:publish <draft_id> --use-default` | Publish using default social set |

### Tags

| Command | Description |
|---------|-------------|
| `tags:list [social_set_id]` | List all tags |
| `tags:create [social_set_id] --name "Tag Name"` | Create a new tag |

### Media

| Command | Description |
|---------|-------------|
| `media:upload [social_set_id] <file_path>` | Upload media, wait for processing, return ready media_id |
| `media:upload ... --no-wait` | Upload and return immediately (use media:status to poll) |
| `media:upload ... --timeout <seconds>` | Set custom timeout (default: 60) |
| `media:status [social_set_id] <media_id>` | Check media upload status |

### Setup & Configuration

| Command | Description |
|---------|-------------|
| `setup` | Interactive setup - prompts for API key, storage location, and default social set |
| `setup --key <key> --location <global\|local>` | Non-interactive setup for scripts/CI (auto-selects default if only one social set) |
| `setup --key <key> --default-social-set <id>` | Non-interactive setup with explicit default social set |
| `setup --key <key> --no-default` | Non-interactive setup, skip default social set selection |
| `config:show` | Show current config, API key source, and default social set |
| `config:set-default [social_set_id]` | Set default social set (interactive if ID omitted) |

## Examples

See `references/typefully-examples.md` for the full example library (drafts, media, setup, scheduling). Quick essentials:

```bash
# Create a tweet
./scripts/typefully.js drafts:create --text "Hello, world!"

# Cross-platform post
./scripts/typefully.js drafts:create --platform x,linkedin --text "Big announcement!"

# Schedule for next slot (answers NEEDS_YES first)
./scripts/typefully.js drafts:create --text "Scheduled post" --schedule next-free-slot

# Upload media and attach to post
./scripts/typefully.js media:upload ./image.jpg  # Returns media_id
./scripts/typefully.js drafts:create --text "Check this out!" --media <media_id>
```
