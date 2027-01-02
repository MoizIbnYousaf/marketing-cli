---
name: creative
description: "Turn a goal into production-ready creative briefs, divergent ad concepts, copy variants, image prompts, and video scripts/storyboards. Answers: what exactly should we make? For image gen, see image-gen or higgsfield-generate."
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
3. **Write the job files, then make the pictures:** `mktg ad render` writes `render-job.json` for each concept and draws nothing. Make each picture from it, and put its path as `outputPath` of the concept in `ad-pack.json`, and the same idea in the other sizes as a list in `outputPaths`: one picture for each placement. Keep exact logos, wordmarks, UI captures, and fonts intact (use `html` composite mode or reference-image attachments; never redraw real brand logos or fake UI screenshots with AI):
   ```bash
   mktg ad render <campaign> --backend html|gemini|higgsfield
   ```
4. **Native-size QA and handoff pack:** Names each placement that has no fitting picture (with `--strict` that fails). Verify exact pixel dimensions, aspect ratio tolerance (`<= 2%`), unmodified locked assets, and unresolved disclosure reminders (`legalApproval: "not-claimed"`):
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
**Trigger:** "write down our new look"
Keep the headings `mktg init` wrote and one line for each fact, `- **Primary:** #0B5D4E (buttons and links)`, because `mktg brand kit` and the other skills read them by name:

- **Brand Colors:** Primary, Secondary, Accent, Background, Text, each with hex and what it is for.
- **Typography:** Headings, Body, Code, with the font file or where it comes from.
- **Visual Style:** Mood, Photography, Icons, and the logo: path, smallest size, clear space.
- **Visual Brand Style:** Primary Aesthetic, Lighting, Backgrounds, Composition, Mood, Avoid, and two or three Reference Prompts that gave a good picture. `image-gen` writes this into every picture, so without it each one looks like another company.

Take the values from the website, the logo file and what already went out, and mark what you guessed. Then `mktg brand kit --json` shows whether everything is read. `brand-kit-playground` shows it to the person as a page before it counts.

### Image Prompts & Video Scripts

**Trigger:** "write a video script", "write short video scripts", "ideas for videos", "ideas for tiktoks"
- **Image prompt fields:** Subject, composition (rule of thirds, close-up), lighting (soft natural, golden hour, studio key), color treatment, mood, exact text overlay spec (if any), negative exclusions, aspect ratio. Never use vague fillers like "beautiful" or "professional".
- **Video script table:** `| Time | Visual | Audio/VO | Text Overlay |` (Hook in first 1 to 2s on TikTok/Reels/ads, 3s on LinkedIn, 5 to 10s on long YouTube).

## Save and hand over

A brief without a picture goes to `marketing/creative/{campaign}/brief.md`: the goal, the one sentence of direction, each concept with what it tests, the real assets to use with their paths, sizes, and what must not be claimed. Whoever makes it has to be able to work from this file alone. Then `mktg run creative --complete --writes <paths> --result success --json`, and hand back to `/cmo`.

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
- **video-content**: joining slides or footage, and cutting clips out of a recording.
- **text-to-speech**: the voice that reads the script.
- **Review sheet:** `assets/creative-review-template.html`. Copy it beside the pictures, fill in its data block, and `mktg show <file> --as <you>`: the person sees all concepts in Studio as they will look in the feed. When faults come back, they have not seen it: put those right first.
