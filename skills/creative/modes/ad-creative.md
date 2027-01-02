# Ad Creative Mode

Build high-converting paid ad creative packages for Meta, Google, LinkedIn, and TikTok using the `mktg ad` concept, render, and QA pipeline.

## Workflow (4 Steps)

1. **Direction gate (`mktg ad init`):** Read `brand/creative-kit.md`, `brand/voice-profile.md`, and `brand/positioning.md`. Confirm campaign goal (`awareness | consideration | conversion`), target placements, and a single 1-sentence direction. Pin every real logo, wordmark, product photo, and UI capture in `lockedAssets[]` with SHA-256.
2. **Concept divergence (`mktg ad concept add`):** Draft 2 to 3 genuinely distinct concepts (different visual mechanism and angle: `problem`, `proof`, `contrast`, `outcome`, `identity`, or `mechanism`). Reject synonym tweaks (`Jaccard > 0.65`). Avoid repeating identical phrases across headline, body, and CTA. Keep handoff captions `<= 2` sentences.
3. **Job files, then pictures (`mktg ad render`):** The command writes `concepts/<id>/render-job.json` for each concept. It draws nothing. You make each picture from its job file, one at a time, so one failure never stops the rest:
   - `html`: Playwright composite using real SVG/PNG logos and local fonts at exact native pixel dimensions (best for exact brand fidelity and legible copy).
   - `gemini` / `higgsfield`: AI scene generation attaching locked assets as references (best for lifestyle scenes and backdrops, never for redrawing UI or logos).
   - `figma`: emit structured editable handoff spec when designers need layered files.
4. **Native-size QA & pack (`mktg ad check --strict` -> `mktg ad pack`):** Put the path of each picture as `outputPath` of its concept in `ad-pack.json`; the other sizes go in a list `outputPaths`. A concept without a picture, or without one for each placement, fails the strict check. Check exact pixel dimensions, aspect ratio tolerance (`<= 2%`), unmodified SHA-256 pins, copy/claims/em-dash lints, and manual craft review. Output `legalApproval: "not-claimed"` and list required disclosures.

## Testing Matrix (Pick 3 to 4 Distinct Angles First)

| Angle | Visual Hook | Best Format |
|---|---|---|
| **Pain / Problem** | Show the frustrating "before" workflow plainly | Ugly-ad text card, split comparison |
| **Proof / Result** | Real metric + source timeframe or authentic customer quote | Stat card, screenshot proof |
| **Contrast / Us vs Them** | Side-by-side comparison table or old-way/new-way | Static 4:5 carousel or table graphic |
| **Product Mechanism** | Real UI zoom showing how it actually works | 10 to 20s muted video or annotated still |
| **Identity / Callout** | Direct audience callout ("For SaaS founders shipping solo") | Bold minimal typography |

## Platform Specs and Safe Zones

| Platform | Aspect / Size | Safe Zone & Rules |
|---|---|---|
| Meta Feed | `1080x1080` (1:1), `1080x1350` (4:5) | 4:5 wins vertical mobile real estate. Headline <= 40 chars, primary above fold <= 125 chars |
| Reels / Stories | `1080x1920` (9:16) | Keep top 14%, bottom 35%, and right 15% free of critical text/CTAs. Meta's ads guide for [Reels](https://www.facebook.com/business/ads-guide/update/video/instagram-reels) and [Stories](https://www.facebook.com/business/ads-guide/update/video/instagram-story) asks for the top and the bottom, and for 6% at each side (read 2027-01-01) |
| TikTok | `1080x1920` (9:16) | Keep top 14%, bottom 20%, and right 15% free of critical text/CTAs |
| LinkedIn Single Image | `1200x1200` (1:1), `1200x627` (1.91:1) | High-contrast B2B clarity, intro <= 150 chars above fold |
| Google Display / PMax | `1200x628`, `1200x1200`, `960x1200` | Supply clean text-free images separately from headlines/logos |
| Google Search RSAs | Text only | Defer to the `ads` skill (its RSA output spec) |

## Policy & Craft Guardrails

- **No misleading UI:** Do not draw fake play buttons, fake OS notifications, or fabricated software screens.
- **No prohibited claims:** Verify against `brand/landscape.md` (`## Claims Blacklist`) / `mktg brand claims` and avoid guaranteed earnings, medical/cure promises, or unverified superlatives.
- **Manual review checklist:** For photography check anatomy, hands, reflections, contact shadows, and skin texture. For graphics check hierarchy, font crispness at mobile scale, logo clear space, and WCAG contrast.
- **Handoff:** Show the variants side by side on the review sheet (`../assets/creative-review-template.html`, with `mktg show`), then ship approved bundles into `ads` for campaign launch.
