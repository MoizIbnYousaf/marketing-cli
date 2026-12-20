# Postiz Usage, Inputs & Output Schemas

## How to Use

This skill runs in one of two modes. Pick by looking at the input.

### Mode A — Single post to one or more platforms

User says: *"Post this to LinkedIn and Bluesky"* + paste text.

1. Run the On Activation steps above. Step 2b resolves any user-said platform names ("LinkedIn") to postiz identifiers (`linkedin` or `linkedin-page` or both).
2. Build a single-item `publish.json`. The manifest's top-level `name` is the campaign identifier (the adapter threads this into sent-marker keys — do NOT also put `campaign` in `metadata`; the adapter ignores it):
   ```json
   {
     "name": "ad-hoc-{timestamp}",
     "items": [{
       "type": "social",
       "adapter": "postiz",
       "content": "<the user's text verbatim>",
       "metadata": { "providers": ["linkedin", "bluesky"] }
     }]
   }
   ```
3. `mktg publish --adapter postiz --dry-run --input '<manifest>' --json` — preview.
4. On user confirm: `mktg publish --adapter postiz --confirm --input '<manifest>' --json`.
5. Report per-provider status from the adapter's response envelope.

### Mode B — Campaign from content-atomizer output

User says: *"Schedule my atomized blog post to LinkedIn, Reddit, and Threads"*.

1. Run On Activation.
2. Read `marketing/social/{source-slug}/linkedin-posts.md`, `reddit-posts.md`, `threads-posts.md`. Each file contains one or more posts with YAML frontmatter matching the atomizer's contract.
3. Build a multi-item `publish.json` with one item per (file × post). Each item's `metadata.providers` is a single-element array matching the file's platform.
4. Same dry-run → confirm → report flow as Mode A.

### Example 1 — LinkedIn-only draft

```bash
mktg publish --adapter postiz --confirm --input '{
  "name": "linkedin-announcement",
  "items": [{
    "type": "social",
    "adapter": "postiz",
    "content": "We shipped v2.0 today. Here is what changed...",
    "metadata": { "providers": ["linkedin"] }
  }]
}' --json
```

### Example 2 — Cross-platform (atomizer output + postiz distribution)

```bash
/content-atomizer marketing/content/blog/v2-announcement.md
# Atomizer writes marketing/social/v2-announcement/{linkedin,reddit,threads}-posts.md

# Build a publish.json with one item per atomized post, then:
mktg publish --adapter postiz --dry-run --json < <tmp_publish_manifest.json>
# Review → confirm:
mktg publish --adapter postiz --confirm --json < <tmp_publish_manifest.json>
```

### Example 3 — Mixed batch (postiz + typefully)

This is the social-campaign Phase 5 path. You do NOT handle this standalone — the orchestrator in social-campaign routes per-post per the Phase 5 routing table.

## Inputs

| Input | Required | Shape | Notes |
|---|---|---|---|
| `content` | yes | string | Platform-tailored post text. Must fit the target platform's character limit (LinkedIn 3000, Reddit no limit, Bluesky 300, Mastodon 500, Threads 500). Failing this → Step 4 tone-check surfaces a warning. |
| `metadata.providers` | yes | string[] | **Postiz identifiers, not platform display names.** Canonical examples: `"linkedin"` (personal), `"linkedin-page"` (company page), `"reddit"`, `"bluesky"`, `"mastodon"`, `"threads"`, `"instagram"`, `"tiktok"`, `"youtube"`, `"pinterest"`, `"discord"`, `"slack"`. Must match `identifier` exactly from `GET /public/v1/integrations`. Unknown identifiers fail fast per-item with the connected list in the error. Alias resolution (user says "LinkedIn" → you pick `linkedin` vs `linkedin-page`) happens in Step 2b, never in the adapter. |
| `metadata.mediaPaths` | no | string[] | v2 stub — **ignored in v1** (draft-only, images hardcoded to `[]` in the adapter). Don't populate this field in v1 manifests; it has no effect. |

**Campaign identifier does NOT live in `metadata`.** The adapter reads it from the publish manifest's top-level `name` field. If you set `metadata.campaign`, the adapter silently ignores it. Never emit `metadata.campaign`.

**Validation performed at publish-time, before the network:**
- Control chars in `content` are rejected via the base pipeline's `rejectControlChars`.
- For each item, any identifier in `providers` that isn't in the cached `/public/v1/integrations` result produces a per-item `failed` result with `detail: "Unconnected provider(s): X. Connected: {list}. Connect in the postiz UI first."`. The adapter does NOT short-circuit the whole batch — items with fully-connected providers still publish.
- Missing `metadata.providers` fails per-item with `detail: "Missing item.metadata.providers[] — add at least one postiz identifier"`.

## Outputs

The adapter returns the standard `AdapterResult` envelope, one `results[]`
entry per manifest item (an item with several providers is one Postiz post
across those integrations, with one status):

```json
{
  "adapter": "postiz",
  "items": 3,
  "published": 0,
  "drafts": 1,
  "queuedLocal": 0,
  "writtenFiles": 0,
  "failed": 1,
  "errors": ["Unconnected provider(s): reddit. Connected: bluesky, linkedin. Connect in the postiz UI first."],
  "results": [
    { "item": 0, "status": "draft-external", "detail": "draft on postiz → linkedin, bluesky" },
    { "item": 1, "status": "failed",         "detail": "Unconnected provider(s): reddit. Connected: bluesky, linkedin. Connect in the postiz UI first." },
    { "item": 2, "status": "skipped",        "detail": "already-sent (sent-marker hit)" }
  ]
}
```

**Statuses and counts:** this adapter creates drafts only, so a created post
is `draft-external` and is counted in `drafts`, never in `published`
(`published` counts `sent` items, which Postiz drafts never are). Other
values: `failed` (see `detail`) and `skipped` (dry-run preview, sent-marker
hit, or after a hard-stop such as a rate limit). The full status table is
`skills/cmo/rules/publish-index.md` ("Per-Item Status Truth").

**Exit code:** `mktg publish` exits **4** when any item failed, with this full
result still on stdout as data, in a dry run as well as a confirmed run; it
exits 0 only when no item failed. Read `results[]` before reporting: items
that did go through are listed there, and re-running is safe for them only
because the sent-marker skips them.

**Sent-marker side-effect:** before each create the item is recorded as
pending in `.mktg/publish/<campaign>-postiz.json`, and once Postiz accepts it
the entry is marked sent. Re-running the same campaign skips sent items. An
item whose answer was never recorded (a crash mid-request, or a 2xx with a
body that is not JSON) fails with "Unconfirmed" / "not confirmed — check
Postiz before re-sending" instead of being sent again: check Postiz, then
remove that entry from the marker only if the draft is not there. A corrupt
marker, an unwritable `.mktg/publish/` or a second confirmed run on the same
campaign fails the items and sends nothing.

**Platform coverage table (UI hint):** after a run, render a small confirmation table showing per-provider status, draft ID, and notes.
