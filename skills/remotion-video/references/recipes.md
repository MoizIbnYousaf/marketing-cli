# Remotion Video Recipes and Licensing

Original clean-room marketing composition recipes to pair with the user's installed official Remotion plugin. Keep API calls grounded in the installed plugin or current Remotion docs rather than copying stale snippets here.

## Runtime Licensing Note

`marketing-cli` and this skill are MIT licensed. The Remotion **runtime** (`remotion`, `@remotion/*`, renderer, Studio) is governed by the separate Remotion License:

- Free for individuals and organizations with up to **3 people**.
- Organizations with **4+ people** require a paid Remotion license (`https://www.remotion.dev/docs/license.md`).
- With a license key, renders count as tests unless you pass `--is-production`. The key stays in the person's own video project and out of a shared repository.

## Archetype 1: Product Launch Reel (15s to 30s)

Best for X, LinkedIn, Product Hunt, and hero embeds.

| Beat | Window | Purpose | Visual guidance |
|---|---|---|---|
| Hook | 0 to 2s | Name the painful status quo or bold result | High-contrast headline, single focal point |
| Reveal | 2 to 6s | Show the product UI acting on the problem | Real capture or crisp mock UI, gentle zoom or pan |
| Proof | 6 to 18s | 2 to 3 concrete workflows or outcomes | One feature per cut, max 6 to 8 words onscreen |
| Close | 18 to 25s | Logo, URL, and one clear CTA | Calm end frame, hold at least 2.5s |

Delivery target: `1920x1080` (`16:9`) for web/X/PH, plus optional `1080x1350` (`4:5`) or `1080x1920` (`9:16`) crop designed natively instead of letterboxing.

## Archetype 2: Animated Stat / Proof Card (6s to 12s)

Best for paid social retargeting, founder updates, and newsletter embeds.

- **Beat 1 (0 to 1.5s):** Lead with the exact metric label and timeframe (never bare unattributed numbers).
- **Beat 2 (1.5 to 5s):** Count-up or simple bar/line reveal with spring settling before hold.
- **Beat 3 (5 to 8s):** Single takeaway line explaining why the metric matters to the buyer.
- **Beat 4 (8 to 10s):** Source footnote in readable size plus brand mark.

Check contrast and safe margins on `1080x1920` mobile feeds (keep text out of the right 15% action rail and the caption zone at the bottom: 35% on Reels, as [Meta's guide for Reels ads](https://www.facebook.com/gms_hub/share/reels_ads_guide_0823.pdf) says, and 20% on TikTok and Stories. One file for all of them keeps to 35%).

## Archetype 3: Captioned Founder Clip (20s to 60s)

Best for Reels, Shorts, TikTok, and LinkedIn native video.

- Start from real recorded footage. `video-content` cuts the clip out of a longer recording and gives the `.srt` with it.
- Put names and numbers right in the `.srt`, then let `remotion-captions` draw it.
- Keep captions to 1 to 2 lines, max 4 to 6 words per phrase, high-contrast pill or subtle stroke.
- Remove dead air and filler words during editing; leave natural breath pauses.
- Always run `mktg media loudnorm` after rendering so spoken audio targets `-14 LUFS` / `-1.0 dBTP`.

## Archetype 4: SaaS UI Demo Loop (10s to 20s)

Best for landing page sections and docs previews.

- Keep the viewport full-frame on the real UI rather than shrinking the app inside a decorative bento card.
- Use a real cursor path or crisp highlight focus rings only when guiding the eye across dense menus; avoid noisy synthetic click bursts.
- Hold each completed UI state for at least 1.5s so viewers can read the outcome.
- Export muted with `+faststart` and aim well under 10 MiB for fast landing page autoplay (hard cap 50 MiB via `mktg media encode`).

## Pre-Render Frame Checkpoints

Before running a full render, render stills at:
- Frame `0` or `15` (first impression and font loading check)
- `25%` and `50%` (mid-transition spacing, chart/UI readability, caption clearance)
- Final minus `15` frames (end card alignment, URL spelling, logo clear space)
