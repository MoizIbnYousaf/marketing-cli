---
name: remotion-video
description: "Make a new marketing video in code with React and Remotion from a brief: launch films, animated numbers, product demos, captions drawn into a clip. Answers: which opening should this video have, and is it ready for the full render? The official Remotion plugin has the API rules, mktg media the encoding. For joining slides or cutting clips from a recording, see video-content."
category: creative
tier: nice-to-have
reads:
  - brand/voice-profile.md
  - brand/creative-kit.md
  - brand/positioning.md
writes:
  - marketing/video/{slug}/brief.md
  - marketing/video/{slug}/beat-sheet.md
  - brand/assets.md
metadata:
  version: 1.1.0
---

# Remotion Video Workflow

Six stages from a brief to a finished MP4. This skill owns what the video says, the real assets in it, the moments where the person decides, and the check at the end. How Remotion is written comes from its official plugin.

## Boundaries

- **Programmatic React video from a brief** -> this skill (`remotion-video`).
- **Joining slides or screenshots, or editing footage** -> `video-content`.
- **Cutting short clips out of a talk or podcast recording** -> `video-content`. It gives an `.mp4` and an `.srt` for each clip. Captions inside the picture are then made here.
- **Slides somebody presents** -> `frontend-slides`.
- **Which voice speaks, and how the script reads aloud** -> `text-to-speech`.
- **Final encoding, `-14 LUFS` loudness normalization, `bt709` color tagging, privacy/mobile frame sampling, 50 MiB cap** -> `mktg media encode|loudnorm|sample|check`.
- **License:** Remotion is free for one person and for companies of up to 3 people. A company of 4 or more needs a paid license. Say so before you start, because it is the person's cost.

## Stage 1: Brief

**Trigger:** "an animated video for the launch", "a short video that shows the product"

Read `brand/positioning.md`, `brand/voice-profile.md`, and `brand/creative-kit.md` first. Write `marketing/video/{slug}/brief.md` with:

- **Goal:** awareness, launch announcement, landing hero, or paid social test.
- **Audience:** one specific buyer segment and the friction they feel.
- **One-sentence takeaway:** what the viewer should remember 10 seconds after watching.
- **Runtime and aspect:** e.g. `15s` / `30s` / `60s` and `16:9` (`1920x1080`), `9:16` (`1080x1920`), or `1:1` (`1080x1080`).
- **Frame rate:** `30` or `60` fps (prefer `60` for crisp UI motion).
- **Sound assumption:** designed to read cleanly muted on mobile, with optional voiceover and music bed. `mktg voice say script.txt --out public/vo.mp3 --captions` makes the voiceover in the brand's voice; its `seconds` sets the length of the composition and its `.srt` the caption times.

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

Every video gets its own project in the person's workspace:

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

## Stage 6: Three openings, then the render

People decide in the first seconds whether they stay, and a full render of the wrong opening is lost time. So the opening is chosen before the rest is rendered.

1. **Look at stills first:** `npx remotion still <id> out/.scratch/frame-mid.png --frame=<n>`. Clipped text, contrast, a sharp logo, readable at phone size. Keeping stills, opening previews, raw renders, and frame samples in `out/.scratch/` keeps Made for you clean so only `out/final.mp4` surfaces.
2. **Make three openings of about four seconds.** Each is its own composition, or one composition with a prop:
   - from the **problem**: the moment the customer knows
   - from the **proof**: a real number, result or screen
   - from **how it is done**: the product already at work

   Each has to be understood with the sound off, and the rest of the video has to answer it: a question at the start that nobody answers is a trick. Without real proof there is no proof opening. Make two and say why.
3. **Render only those seconds:** `npx remotion render <id> out/.scratch/opening-problem.mp4 --frames=0-119` (four seconds at 30 fps).
4. **Show the three together** with the beat sheet and the length, and say which one you would take and why, in one line. The person picks. Wait for that.
5. **Render the whole:** `npx remotion render <id> out/.scratch/raw.mp4`. With a license key in the project, add `--is-production` to the render that goes out.
6. **Finish and check:**
   ```bash
   mktg media encode out/.scratch/raw.mp4 out/final.mp4 --preset x --fps 30 --loudnorm --json   # --preset vertical for 9:16
   mktg media sample out/final.mp4 --out out/.scratch/look --cuts --json
   mktg media check out/final.mp4 --json
   ```
   Then look at the message before the numbers: does the video say what the brief says, is each number and screen in it real, do captions cover anything? Name each finding with its time.
7. **Show in Studio, stage if social, and report:**
   - Surface the finished video in Made for you immediately:
     ```bash
     mktg show marketing/video/{slug}/project/out/final.mp4 --as <agent> --json
     ```
   - When the video is prepared as a social or campaign post, stage it into Review and Calendar via `mktg studio do post.create --as <agent> --input - --json` (attaching `"media": [{"path": "marketing/video/{slug}/project/out/final.mp4", "kind": "video", "alt": "<short description>"}]`, `dueAt`, and per-platform `versions`) followed by `mktg studio do post.ready --as <agent> --json '{"id":<id>}'`.
   - Report the file path, what `check` said, which frames you looked at, and whether anybody has watched it at full speed with sound. Stills do not show a stutter.

A change to a video that is already agreed skips steps 2 to 4.

Then add a row to `brand/assets.md` (`| <date> | video | <path> | remotion-video | <what it is, seconds, format> |`), run `mktg run remotion-video --complete --writes <paths> --result success --json`, and hand back to `/cmo`. Posting and approval stay the person's separate yes.

## Anti-Patterns

- **Drawing the logo or the product with an image model.** It comes out almost right, and the owner sees it at once. Copy the real files into `public/`.
- **Writing Remotion calls from memory.** The API moves every few weeks. Read the plugin or the docs.
- **Three openings that differ in color only.** Then there is nothing to choose. Each starts from another thought.
- **Adding `remotion` to `marketing-cli` itself.** Its license is not MIT.
