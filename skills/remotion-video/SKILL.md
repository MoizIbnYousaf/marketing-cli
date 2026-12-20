---
name: remotion-video
description: "Build a new programmatic marketing video in React/Remotion from a brief (launch reels, animated stat cards, SaaS UI demos, captioned clips). Answers: does this video need custom React motion graphics or simple slide stitching? Delegates Remotion API rules to the official Remotion plugin and QA/encode to mktg media. For static PNG slides, see video-content."
category: creative
tier: nice-to-have
reads:
  - brand/voice-profile.md
  - brand/creative-kit.md
  - brand/positioning.md
writes:
  - marketing/video/{slug}/brief.md
  - marketing/video/{slug}/beat-sheet.md
triggers:
  - remotion video
  - programmatic video
  - react video
  - product launch reel
  - animated stat card
  - motion graphics video
  - captioned clip
metadata:
  version: 1.0.0
---

# Remotion Video Workflow

Clean-room 6-stage workflow for turning a marketing brief into a shippable, brand-grounded MP4 using Remotion. This skill owns **marketing narrative, asset discipline, review gates, and delivery QA**. It does **not** vendor Remotion API documentation; delegate React/Remotion syntax, effects, captions, and rendering flags to the user's installed official Remotion plugin (`remotion-best-practices`, `remotion-create`, `remotion-markup`, `remotion-captions`, `remotion-elements`).

## Boundaries

- **Programmatic React video from a brief** -> this skill (`remotion-video`).
- **Stitching existing PNG slides or quick ffmpeg Ken Burns** -> `video-content`.
- **Final encoding, `-14 LUFS` loudness normalization, `bt709` color tagging, privacy/mobile frame sampling, 50 MiB cap** -> `mktg media encode|loudnorm|sample|check`.
- **Runtime licensing:** This skill and `marketing-cli` are MIT licensed. The Remotion runtime software (`remotion`, `@remotion/*`) uses its own license: free for individuals and teams up to 3 people, paid license required for organizations of 4+ people. Never add `remotion` packages as dependencies of `marketing-cli`.

## Stage 1: Brief

Read `brand/positioning.md`, `brand/voice-profile.md`, and `brand/creative-kit.md` first. Write `marketing/video/{slug}/brief.md` with:

- **Goal:** awareness, launch announcement, landing hero, or paid social test.
- **Audience:** one specific buyer segment and the friction they feel.
- **One-sentence takeaway:** what the viewer should remember 10 seconds after watching.
- **Runtime and aspect:** e.g. `15s` / `30s` / `60s` and `16:9` (`1920x1080`), `9:16` (`1080x1920`), or `1:1` (`1080x1080`).
- **Frame rate:** `30` or `60` fps (prefer `60` for crisp UI motion).
- **Sound assumption:** designed to read cleanly muted on mobile, with optional voiceover and music bed.

Confirm the brief before scaffolding code.

## Stage 2: Beat Sheet

Write `marketing/video/{slug}/beat-sheet.md` before touching React components. Use one row per scene:

| # | Duration | Voiceover / Audio | On-screen text | Visual / UI | Motion |
|---|---|---|---|---|---|

Rules:
- Lead with a hook in the first 2 seconds.
- Keep on-screen text scannable: max 6 to 8 words per card; read the whole beat sheet aloud as a pacing gut check.
- Use one primary idea per scene. Avoid cramming multiple floating UI cards onto one dark canvas.
- Show real product UI or concrete proof wherever possible.

## Stage 3: Scaffold

Scaffold an isolated video project inside the user's workspace (never inside the `marketing-cli` repo or plugin folder):

```bash
mkdir -p marketing/video/{slug}
cd marketing/video/{slug}
npx create-video@latest --yes --blank --no-tailwind project
```

Check `mktg doctor` if Node, `npx`, `ffmpeg`, or the official Remotion plugin look missing.

## Stage 4: Assets

Place all verified assets under `marketing/video/{slug}/project/public/`:

- Copy real brand logos, wordmarks, product screenshots, and licensed fonts directly from the project. Never recreate a logo with AI generation or approximate fonts.
- Record SHA-256 hashes if reusing locked brand assets (`mktg ad init` tracks locked assets for companion ad stills).
- Generate supporting backgrounds or illustrations only via `image-gen` or `higgsfield-generate` when real product photography or UI cannot cover the scene.
- Verify aspect ratios match the target composition before writing animations.

## Stage 5: Compose (Delegate to Official Remotion Plugin)

Implement compositions inside `project/src/` by delegating framework and API rules to the official Remotion plugin installed in the user's host:

- Use `remotion-best-practices` as the API router.
- Use `remotion-create` for blank project layout and composition registration.
- Use `remotion-markup` for frame-driven animation timing, fonts, audio, transitions, and multi-scene sequencing.
- Use `remotion-captions` for transcript timing, SRT import, and mobile-safe caption placement.
- Use `remotion-elements` for reusable prebuilt components when installed (`4.0.543+`).

If no official Remotion plugin is installed, run `mktg doctor` for the install hint (`https://remotion.dev/plugins`) and consult `https://www.remotion.dev/docs` for current API signatures. Do not guess stale flags from memory.

See [references/recipes.md](references/recipes.md) for composition archetypes, pacing budgets, and runtime licensing details.

## Stage 6: Preview, Render, and Post-QA

1. **Midpoint still check:** Render representative frames first (`npx remotion still <id> out/frame-mid.png --frame=<n>` or a narrow `--frames` range) and inspect for clipped text, contrast, logo crispness, safe margins, and mobile readability.
2. **Explicit approval gate:** Show the beat sheet, runtime, and preview frames. Wait for user confirmation before running a full production render.
3. **Render:** Export the source master from the project folder:
   ```bash
   npx remotion render <id> out/raw.mp4
   ```
   Pass `--is-production=false` for internal test renders when required by Remotion's license check.
4. **Post-QA via `mktg media`:** Always hand the rendered MP4 to `mktg media` before publishing:
   ```bash
   mktg media probe out/raw.mp4 --json
   mktg media encode out/raw.mp4 out/delivery.mp4 --max-mb 50
   mktg media loudnorm out/delivery.mp4 out/final.mp4
   mktg media sample out/final.mp4 --out out/qa
   mktg media check out/final.mp4 --json
   ```
5. **Honest verification report:** State clearly which checks were automated (`probe`/`check`), which frames were inspected (`sample` sheets), and note that sampled frames do not substitute for watching full playback with audio.

## Quality Checklist

- [ ] Brief grounded in `brand/` files with one-sentence takeaway confirmed.
- [ ] Beat sheet read aloud; hook lands within 2 seconds; muted-readable text.
- [ ] Real brand logos and fonts preserved untouched in `public/`.
- [ ] Midpoint still frame inspected before full render.
- [ ] Rendered MP4 passes `mktg media encode` (`yuv420p`, `bt709`, `+faststart`, `<= 50 MiB`), `loudnorm` (`-14 LUFS`), and `sample` visual check.
- [ ] Remotion runtime license requirement noted for organizations of 4+ people.

## Anti-Patterns

- Adding `remotion` packages as dependencies of `marketing-cli` or vendoring Remotion API docs.
- Running a full production render before inspecting midpoint stills and getting user approval.
- Recreating real brand logos or fonts with AI generation instead of copying locked assets into `public/`.
- Skipping `mktg media encode|loudnorm|sample|check` or claiming sampled frames prove full-playback QA.
