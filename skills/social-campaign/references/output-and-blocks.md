# Social Campaign: Output Structure, Integrations & Reusable Blocks

## Output

```
marketing/campaigns/{campaign-name}/
  calendar.md              # Content calendar with themes + timing
  posts/
    post-01.md             # Each post with text, platform, schedule
    post-02.md
    ...
  images/
    post-03-comparison.png # Exported from Paper
    post-06-flow.png
    ...
  campaign-log.md          # What was scheduled, draft IDs, media IDs
```

### Post File Format

Each `post-XX.md` file uses this structure:

```yaml
---
post_number: 1
platform: x,linkedin
type: single | thread | carousel
scheduled_date: "2026-03-25T09:00:00Z"
draft_id: ""          # Populated after Typefully draft creation
media_id: ""          # Populated after media upload
has_image: false
status: draft | approved | scheduled | published
---
```

```
[Post text goes here]

[For threads, separate tweets with ---]
```

## Integration Requirements

| Integration | Required? | Check |
|-------------|-----------|-------|
| Typefully API key | Yes | `typefully.js config:show` |
| Visual generation | Only if images needed | `image-gen` or `creative` |
| Brand files | Recommended | `mktg status --json` |

If Typefully is not configured, guide setup before Phase 5.
If image generation is not configured, skip Phase 4 (text-only campaign).

## Reusable Blocks

| Block | Standalone Use |
|-------|---------------|
| Phase 1 (Strategy) | Content calendar for any channel |
| Phase 2 (Write) | Draft posts for manual publishing |
| Phase 3 (Review) | Audit any written content for AI slop |
| Phase 4 (Design) | Create visuals for any social content |
| Phase 5 (Schedule) | Schedule any drafts via Typefully |

## Human-in-the-Loop Gates

```
[Phase 1] → User approves content calendar
[Phase 2] → User approves post drafts
[Phase 3] → User approves after AI slop + voice audit
[Phase 4] → User approves image plan, exports PNGs from Paper
[Phase 5] → User verifies in Typefully UI
```

Each gate is an AskUserQuestion. The user can go back to any phase.

## Output, Integrations & Reusable Blocks

