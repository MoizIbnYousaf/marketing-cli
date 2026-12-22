# CMO Orchestration Playbooks

End-to-end recipes. Announce the plan before step 1, pause at each **Gate**, stop at **Stop**.

When a request is strategic or ambiguous, run the **B2B Archetype Check** first when business model changes advice: classify primary archetype (subscription software / industrial / expert services / platform / regulated financial / ambiguous), state confidence, evidence, assumptions, and where benchmarks from other archetypes would break.

## 0. Growth Loop
**Trigger:** "grow this", "get more customers", "what should we do next", "where were we". The default when no other recipe is named.
1. `mktg grow --json`, then the step it returns, until it is the owner's turn or the step is `wait`.
2. Judgment for each step: `rules/grow.md`. The recipes below are ways to carry out one move.
**Stop:** A result is measured and its lesson is saved, or the owner has something to answer.

## 1. Full Product Launch
**Trigger:** "launch my product", "zero to launch", "new startup".
| # | Skill / Step | Artifact | Gate |
|---|---|---|---|
| 1 | `brand-voice` + `audience-research` + `competitive-intel` (parallel agents) | `voice-profile.md`, `audience.md`, `competitors.md` | Yes |
| 2 | `landscape-scan` | `brand/landscape.md` (Claims Blacklist) | Yes |
| 3 | `positioning-angles` | `brand/positioning.md` | Yes |
| 4 | `creative` -> `brand-kit-playground` (+ optional `higgsfield-generate`) | `brand/creative-kit.md` + HTML preview | Visual |
| 5 | `keyword-research` -> `seo-content` (x2-3) -> `content-atomizer` | `keyword-plan.md`, `marketing/content/*`, `marketing/social/*` | Per article |
| 6 | `launch-strategy` -> `startup-launcher` | `marketing/launch/plan.md`, launch tracker | Yes |
| 7 | `ads` (optional paid) + `typefully` (X) / `postiz` (other social) | Campaign plan + drafts | Yes |
| 8 | `mktg brand append-learning` | `brand/learnings.md` | - |
**Stop:** Launch drafts staged, tracking wired (`conversion-tracking`), learnings logged.

## 2. Content Engine
**Trigger:** "content system", "publish weekly", "content calendar".
1. `keyword-research` (refresh if >90d) -> `brand/keyword-plan.md`.
2. `seo-content` (1 cornerstone piece) -> `marketing/content/<slug>.md`.
3. `content-atomizer` -> platform-native drafts in `marketing/social/<slug>/`.
4. `typefully` (X threads) + `postiz` (LinkedIn/Reddit/Bluesky/Mastodon/Threads/IG/TikTok).
**Stop:** One week of drafts staged.

## 3. Founder Voice Rebrand
**Trigger:** "make this sound like me", "extract my voice".
1. `brand-voice` (Extract mode, max 3 original samples cited by title+link) -> `brand/voice-profile.md`.
2. Human approval gate before overwriting populated voice profile.
3. Surface downstream rewrite plan (`direct-response-copy --mode edit`, `seo-content --mode edit`, `content-atomizer`); do not auto-rewrite.
**Stop:** New `voice-profile.md` + rewrite plan surfaced.

## 4. Conversion Audit
**Trigger:** "audit my landing page", "traffic isn't converting", "fix my CRO".
1. `page-cro` (single URL) and/or `conversion-flow-cro` (multi-step funnel).
2. `ab-testing` (design controlled test + MDE before editing).
3. `direct-response-copy --mode edit` (surgical rewrite if copy is the bottleneck).
4. `mktg brand append-learning`.
**Stop:** Ranked fix list + test plan delivered; rewrite shipped if approved.

## 5. Retention Recovery
**Trigger:** "people keep canceling", "reduce churn", "win back users".
1. `churn-prevention` -> cancel flow, dunning plan, 90-day win-back calendar.
2. `email-sequences` -> dunning + win-back email flows with `mktg email qa`.
3. `send-email` -> Resend transactional wiring (approval required before live sends).
**Stop:** Flows drafted and QA-checked; wiring instructions handed off.

## 6. Visual Identity
**Trigger:** "design my brand", "visual look", "set up image generation".
1. `creative` (brand visual identity) -> `brand/creative-kit.md`.
2. `brand-kit-playground` -> interactive HTML preview for visual approval.
3. Product/campaign imagery: `higgsfield-generate` (if configured) else `image-gen` (Gemini).
**Stop:** Visual tokens approved and updated in `brand/creative-kit.md`.

## 7. Video Content
**Trigger:** "make a video", "product demo video", "turn slides into video".
| Ask shape | Chain |
|---|---|
| Product demo / footage edit / slides-to-video | `video-content` (`mktg media encode|loudnorm|sample|readability`) |
| Programmatic React / Remotion film | `remotion-video` (plus `video-content` post-process check) |
| AI video / UGC / branded ad with avatar | `higgsfield-generate` (paid account; no AI-video fallback) |
| HTML pitch deck / presentation | `frontend-slides` |
| Distribution | `postiz` (TikTok/IG/YouTube/Threads) / `typefully` (X) |
**Stop:** Export verified with `mktg media check`, logged to `brand/assets.md`, staged for distribution.

## 8. Email Infrastructure
**Trigger:** "set up email system", "wire up Resend".
1. `email-sequences` (welcome, nurture, launch, win-back; validate via `mktg email snapshot --images-off` and `mktg email qa`).
2. `send-email` (transactional sends and webhook/inbound setup via Resend).
**Stop:** Test send verified, env vars documented in `brand/stack.md`.

## 9. SEO Authority Build
Check `mktg seo status --json --fields readiness,project` first. If `*_ready`, use OpenSEO MCP (`openseo`) for measured KD/volume/SERP/backlinks; otherwise run `keyword-research` / `competitive-intel` and mark unavailable numeric metrics "unknown" (never invented).
- **Path A (short-horizon):** `keyword-research` -> `seo-content` -> `ai-seo` (direct answer-engine sampling) -> `competitor-alternatives` -> `seo-audit`. **Stop:** 1 cornerstone article, AEO baseline, 1 alternatives page.
- **Path B (programmatic `seo-machine` OS):**
  1. Foundation: `mktg-competitive-scanner` + `mktg-audience-researcher` -> `keyword-research`.
  2. `seo-machine` init -> `docs/seo-machine.md` tracker + `.seo/config.json`.
  3. Resume per phase (prioritize `/alternatives/` then `/compare/` then `/for/` then long-form playbooks).
  4. Per-phase gates: `mktg-content-reviewer` + `mktg-seo-analyst` in parallel.
  5. `off-page-seo` (spawns `mktg-backlink-prospector` -> `.seo/backlink-targets.json`) + `seo-audit`.
- **Sub-playbooks:** Weekly maintenance (`seo-machine` striking-distance + `mktg compete scan`), Post-launch ignition (Day 1 tech audit, Day 7 alternatives, Day 14 comparisons), AI visibility (`ai-seo` prompt portfolio + remeasurement), Persona discovery (`/for/` pages), Seasonal replanner (after `landscape-scan` refresh).

## 10. Newsletter Launch
**Trigger:** "start a newsletter", "weekly email".
1. `audience-research` -> `newsletter` (cadence + template) -> `lead-magnet` -> `email-sequences` (welcome/nurture).
2. `direct-response-copy` (signup page) + `send-email` (double opt-in wiring).
**Stop:** Issue #1 drafted, lead magnet ready, welcome flow QA-checked.

## 11. Studio Launch
**Trigger:** "show me the dashboard", "launch the studio".
1. `mktg studio --dry-run --json --intent cmo --session <id>`.
2. `mktg studio --open --intent cmo --session <id>` (API `:3001`, UI `:3000`).
3. Mirror foundation writes via `POST /api/brand/refresh`, navigate to the pulse tab, toast completion.
**Stop:** Studio live; hand back dashboard URL. See `rules/studio-api-index.md`.

## 12. Agent Team Coordination
**Trigger:** "spawn the research team", "parallel research".
1. Split parallel vs sequential; spawn independent research/review personas in ONE batch passing **file paths, not full prose**.
2. Wait for all workers; reconcile conflicts explicitly (never silently); separate merge/dedup from final report.
3. Mirror each worker to Studio if live; append durable cross-agent insights to `brand/learnings.md`.
See `rules/sub-agents.md`.

## Quick Selector
grow / what next -> #0 | launch -> #1 | content system -> #2 | voice off -> #3 | CRO audit -> #4 | churn -> #5 | visuals -> #6 | video -> #7 | email infra -> #8 | SEO/traffic -> #9 | newsletter -> #10 | dashboard -> #11 | parallel agents -> #12.
