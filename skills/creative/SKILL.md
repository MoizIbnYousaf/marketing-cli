---
name: creative
description: "Generate creative briefs, ad copy variants, AI image prompts, video scripts, and storyboards across 5 modes (product photos, video, social graphics, talking heads, ad creative). Answers: what creative concepts test distinct hypotheses? For rendering images, see image-gen or higgsfield-generate. For live ad spend, see ads."
category: creative
tier: nice-to-have
reads:
  - brand/voice-profile.md
  - brand/creative-kit.md
  - brand/positioning.md
writes:
  - brand/creative-kit.md
  - marketing/creative/{campaign}/
  - marketing/ads/{campaign}/
depends-on:
  - brand-voice
triggers:
  - creative brief
  - ad creative
  - image prompt
  - video script
  - storyboard
  - visual assets
  - banner
  - thumbnail
  - ad copy
  - social graphics
  - brand visuals
  - video ad
  - product photography
  - marketing visuals
  - product video
  - talking head
allowed-tools: []
---

# Creative Assets

Produce visual briefs, divergent ad concepts, copy variants, AI image prompts, video scripts, and storyboards precise enough for any designer, backend, or video pipeline to execute without guesswork.

## On Activation

1. Read `brand/creative-kit.md` (colors, fonts, logos, photography rules), `brand/voice-profile.md` (tone), and `brand/positioning.md` (angle). If `creative-kit.md` is missing, generate with clean defaults and offer to create it.
2. Read [references/VISUAL_INTELLIGENCE.md](references/VISUAL_INTELLIGENCE.md) for visual psychology, anti-AI-slop rules, and platform strategy.
3. Route to the matching mode:

| Mode | Use When | File |
|---|---|---|
| **Ad Creative** | Paid ads for Meta, Google, LinkedIn, TikTok with `mktg ad` concept/QA flow | [modes/ad-creative.md](modes/ad-creative.md) |
| **Product Photos** | Product photography, hero shots, lifestyle scenes, e-commerce images | [modes/product-photo.md](modes/product-photo.md) |
| **Product Video** | Product reveals, showcases, cinematic motion clips, short video ads | [modes/product-video.md](modes/product-video.md) |
| **Social Graphics** | Platform-native quote cards, carousels, announcements, templates | [modes/social-graphics.md](modes/social-graphics.md) |
| **Talking Head** | AI presenters, UGC-style scripts, lip-synced explainers | [modes/talking-head.md](modes/talking-head.md) |
| **Brief Only** | Copy variants, image prompts, scripts, thumbnails without generation | Continue below |

## Flow: `mktg ad` (Visual Ad Concepts and QA)

For visual ad campaigns, drive the deterministic CLI pipeline instead of jumping straight into image generation:

1. **Init + direction gate:** Lock exact brand assets (SHA-256) and confirm one sentence of creative direction before generating pixels:
   ```bash
   mktg ad init <campaign> --direction "<1-sentence direction>" --backend html|gemini|higgsfield|figma --placement 1080x1080,1080x1350 --brand-assets path/to/logo.svg --confirm-direction
   ```
2. **Add 2 to 3 divergent concepts:** Each concept must test a distinct angle (`problem|proof|contrast|outcome|identity|mechanism`), not a synonym tweak (CLI warns when Jaccard overlap exceeds `0.65`, enforces `<= 2` sentence captions, and runs claims/em-dash lints):
   ```bash
   mktg ad concept add <campaign> --id c1 --title "..." --angle-type proof --premise "..." --visual-idea "..." --headline "..." --body "..." --cta "..." --caption "..."
   ```
3. **Render sequentially:** Keep exact logos, wordmarks, UI captures, and fonts intact (use `html` composite mode or reference-image attachments; never redraw real brand logos or fake UI screenshots with AI):
   ```bash
   mktg ad render <campaign> --backend html|gemini|higgsfield --sequential
   ```
4. **Native-size QA and handoff pack:** Verify exact pixel dimensions, aspect ratio tolerance (`<= 2%`), unmodified locked assets, and unresolved disclosure reminders (`legalApproval: "not-claimed"`):
   ```bash
   mktg ad check <campaign> --strict --json
   mktg ad pack <campaign> --out marketing/ads/<campaign>/handoff
   ```

## Core Brief Specs

### Platform Dimensions

| Asset | Dimensions | Format |
|---|---|---|
| Meta feed (square / portrait) | `1080x1080` / `1080x1350` | PNG/JPG |
| Meta link / FB ad | `1200x628` | PNG/JPG |
| Reels / Stories / TikTok / Shorts | `1080x1920` | PNG/MP4 |
| X / Twitter post | `1200x675` | PNG/JPG |
| LinkedIn post | `1200x627` / `1200x1200` | PNG/JPG |
| YouTube thumbnail | `1280x720` | JPG |
| Blog hero / OG image | `1200x630` | PNG/JPG/WebP |
| Email header | `600x200` | PNG/JPG |

### Ad Copy Limits

| Platform | Headline | Primary Text | Description |
|---|---|---|---|
| Meta (FB/IG) | 40 chars | 125 chars above fold | 30 chars |
| Google Search | 30 chars (x3-15) | 90 chars (x2-4) | n/a |
| LinkedIn | 70 chars | 150 chars above fold | n/a |
| X / Twitter | n/a | 280 chars total | n/a |

### Creative Kit Skeleton (`brand/creative-kit.md`)
Include: Color Palette (`Primary`, `Secondary`, `Neutral`, `Accent` with hex + usage), Typography (headlines, body, mono), Logo variants/minimum sizes/clear space, Photography Style (style, mood, lighting, subjects), Illustration/Graphics Style, and Brand Don'ts.

### Image Prompts & Video Scripts
- **Image prompt fields:** Subject, composition (rule of thirds, close-up), lighting (soft natural, golden hour, studio key), color treatment, mood, exact text overlay spec (if any), negative exclusions, aspect ratio. Never use vague fillers like "beautiful" or "professional".
- **Video script table:** `| Time | Visual | Audio/VO | Text Overlay |` (Hook in first 1 to 2s on TikTok/Reels/ads, 3s on LinkedIn, 5 to 10s on long YouTube).
- **Gemini model rule:** When calling Gemini image generation directly, use the current Nano Banana model (`image-gen` skill) and attach locked brand assets rather than describing logos from memory.

## Anti-Patterns and Edge Cases

- **No synonym variants:** 3 concepts must test distinct buyer motivations or visual formats.
- **No AI slop:** Avoid hyper-symmetric layouts, plastic skin, glowing neon soup, and fake UI screenshots. See [references/VISUAL_INTELLIGENCE.md](references/VISUAL_INTELLIGENCE.md).
- **No unconfirmed generation:** Confirm creative direction and goal (`awareness`, `consideration`, or `conversion`) before spending generation calls.
- **No fake legal sign-off:** Flag disclosures/rights reminders clearly; never claim legal approval.
- **No brand-kit conflicts ignored:** If `creative-kit.md` and `voice-profile.md` disagree, ask which wins.

## Related Skills and Assets

- **brand-voice**: voice consistency across creative copy.
- **direct-response-copy**: persuasive headlines and landing copy.
- **image-gen** / **higgsfield-generate**: direct image/video generation backends.
- **ads**: paid campaign structure, budgets, audits, and RSA specs.
- **remotion-video**: programmatic React/Remotion video from a brief.
- **video-content**: stitching static PNG slides into video.
- **Review sheet:** `assets/creative-review-template.html` (inert-JSON self-contained HTML review template).
