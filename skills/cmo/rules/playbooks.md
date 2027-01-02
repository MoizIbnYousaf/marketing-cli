# CMO Orchestration Playbooks

End-to-end recipes. Announce the plan before step 1, pause at each **Gate**, stop at **Stop**.

When a request is strategic or ambiguous, run the **B2B Archetype Check** first when business model changes advice: classify primary archetype (subscription software / industrial / expert services / platform / regulated financial / ambiguous), state confidence, evidence, assumptions, and where benchmarks from other archetypes would break.

## 0. Growth Loop
**Trigger:** "grow this", "grow my business", "get more customers", "get customers", "my first 100 customers", "what should we do next", "what should I do", "run the marketing", "make a marketing plan", "this week's numbers", "we have a few hours a week", "more users", "more people paying", "more paying customers", "grow my startup", "grow my app", "do my marketing", "what should we do", "what to do next", "what do I do next", "how are we doing", "how is it going", "is it working", "what's working", "what is working". Led by `cmo`. The default when no other recipe is named.
1. `mktg grow --json`, then the step it returns, until it is the owner's turn or the step is `wait`.
2. Judgment for each step: `rules/grow.md`. The recipes below are ways to carry out one move.
**Stop:** A result is measured and its lesson is saved, or the owner has something to answer.

## 1. Full Product Launch
**Trigger:** "launch a product", "launch my product", "zero to launch", "new startup". Led by `startup-launcher`.
| # | Skill / Step | Artifact | Gate |
|---|---|---|---|
| 1 | `brand-voice` + `audience-research` + `competitive-intel` (parallel agents) | `voice-profile.md`, `audience.md`, `competitors.md` | Yes |
| 2 | `landscape-scan` | `brand/landscape.md` (Claims Blacklist) | Yes |
| 3 | `positioning-angles` | `brand/positioning.md` | Yes |
| 4 | `creative` -> `brand-kit-playground` (+ optional `higgsfield-generate`) | `brand/creative-kit.md` + HTML preview | Visual |
| 5 | `seo-content` (keyword plan + x2-3 articles) -> `social-campaign` (atomize) | `keyword-plan.md`, `marketing/content/*`, `marketing/social/*` | Per article |
| 6 | `startup-launcher` (launch plan + directory submissions). For Reddit or Show HN, `mktg community list` then `mktg community check` | `marketing/launch/plan.md`, launch tracker | Yes |
| 7 | `ads` (optional paid) + `social-campaign` (X and the other networks) | Campaign plan + drafts | Yes |
| 8 | `mktg brand append-learning` | `brand/learnings.md` | - |
**Stop:** Launch drafts staged, tracking wired (`conversion-tracking`), learnings logged.

## 2. Content Engine
**Trigger:** "content system", "content engine", "publish every week", "ongoing content", "content machine". Led by `seo-content`.
1. `seo-content` (Keyword Research Mode, refresh if >90d) -> `brand/keyword-plan.md`.
2. `seo-content` (1 cornerstone piece) -> `marketing/content/<slug>.md`.
3. `social-campaign` (Atomize Long-Form Content) -> platform-native drafts in `marketing/social/<slug>/`.
4. `social-campaign` posts with the accounts in `mktg accounts --json`, and uses Typefully (X threads) or `postiz` for the rest.
**Stop:** One week of drafts staged.

## 3. Founder Voice Rebrand
**Trigger:** "make this sound like me", "extract my voice", "founder voice", "rebrand our voice". Led by `brand-voice`.
1. `brand-voice` (Extract mode, max 3 original samples cited by title+link) -> `brand/voice-profile.md`.
2. Human approval gate before overwriting populated voice profile.
3. Surface downstream rewrite plan (`direct-response-copy --mode edit`, `seo-content --mode edit`, `social-campaign`); do not auto-rewrite.
**Stop:** New `voice-profile.md` + rewrite plan surfaced.

## 4. Conversion Audit
**Trigger:** "audit my landing page", "traffic isn't converting", "conversion audit", "audit my funnel", "cro audit". Led by `page-cro`.
1. `page-cro` (single URL) and/or `conversion-flow-cro` (multi-step funnel).
2. `ab-testing` (design controlled test + MDE before editing).
3. `direct-response-copy --mode edit` (surgical rewrite if copy is the bottleneck).
4. `mktg brand append-learning`.
**Stop:** Ranked fix list + test plan delivered; rewrite shipped if approved.

## 5. Retention Recovery
**Trigger:** "people keep canceling", "reduce churn", "win back users", "save churning customers", "retention recovery". Led by `churn-prevention`.
1. `churn-prevention` -> cancel flow, dunning plan, 90-day win-back calendar.
2. `email-sequences` -> dunning + win-back email flows with `mktg email qa`.
3. `send-email` -> Resend transactional wiring (approval required before live sends).
**Stop:** Flows drafted and QA-checked; wiring instructions handed off.

## 6. Visual Identity
**Trigger:** "design my brand", "visual identity", "brand look", "design system". Led by `creative`.
1. `creative` (brand visual identity) -> `brand/creative-kit.md`.
2. `brand-kit-playground` -> interactive HTML preview for visual approval.
3. Product/campaign imagery: `higgsfield-generate` (if configured) else `image-gen` (Gemini).
**Stop:** Visual tokens approved and updated in `brand/creative-kit.md`.

## 7. Video Content
**Trigger:** "make a video", "product demo video", "turn slides into video", "video strategy". Led by `video-content`.
| Ask shape | Chain |
|---|---|
| Product demo / footage edit / slides-to-video | `video-content` (`mktg media encode|loudnorm|sample|readability|repurpose`) |
| Programmatic React / Remotion film | `remotion-video` (plus `video-content` post-process check) |
| AI video / UGC / branded ad with avatar | `higgsfield-generate` (paid account; no AI-video fallback) |
| HTML pitch deck / presentation | `frontend-slides` |
| Distribution | `social-campaign` (posts with connected accounts or Typefully, else through `postiz`) |
**Stop:** Export verified with `mktg media check`, logged to `brand/assets.md`, staged for distribution.

## 8. Email Infrastructure
**Trigger:** "set up our email system", "wire up Resend", "email infrastructure", "email setup". Led by `send-email`.
1. `email-sequences` (welcome, nurture, launch, win-back; validate via `mktg email snapshot <file> --images-off` and `mktg email qa <file>`).
2. `send-email` (transactional sends and webhook/inbound setup via Resend).
**Stop:** Test send verified, env vars documented in `brand/stack.md`.

## 9. SEO Authority Build
**Trigger:** "seo strategy", "get more visitors from google", "organic traffic plan", "seo authority". Led by `seo-content`.
Start with `mktg seo overview --json`: it says where the site stands and the one next step. Without a site yet, `mktg seo set --site <address>`, then `mktg seo health` (free). `mktg seo fixes` lists what to do, what hurts before new pages, each ready for the plan: one at a time, after their yes. `mktg seo found`, `mktg seo ideas`, `mktg seo places`, `mktg seo links` and `mktg seo others` bring the numbers, each with its price first. What no source measured stays "unknown", never a guess.
- **Path A (short-horizon):** `seo-content` (keyword plan -> cornerstone article -> comparison page) -> `ai-seo` (`mktg aeo`) -> `seo-audit`. **Stop:** 1 cornerstone article, the first `mktg aeo` check read, 1 alternatives page.
- **Path B (programmatic Multi-Page SEO Roadmap in `seo-content`):**
  1. Foundation: `competitive-scanner` + `audience-researcher` personas -> `seo-content` (Keyword Research Mode).
  2. `seo-content` Multi-Page SEO Roadmap Mode -> `docs/seo-machine.md` tracker + `.seo/config.json`.
  3. Resume per phase (prioritize `/alternatives/` then `/compare/` then `/for/` then long-form playbooks).
  4. Per-phase gates: `content-reviewer` + `seo-analyst` personas together.
  5. `off-page-seo` (its `backlink-prospector` writes `.seo/backlink-targets.json`) + `seo-audit`.
- **Sub-playbooks:** Weekly maintenance (`seo-content` striking-distance + `mktg compete scan`), Post-launch ignition (Day 1 tech audit, Day 7 alternatives, Day 14 comparisons), AI visibility (`ai-seo`, the same questions each week), Persona discovery (`/for/` pages), Seasonal replanner (after `landscape-scan` refresh).

## 10. Newsletter Launch
**Trigger:** "launch a newsletter", "newsletter strategy", "start a newsletter". Led by `email-sequences`.
1. `audience-research` -> `email-sequences` (Recurring Newsletter Mode: cadence + template) -> `lead-magnet` -> `email-sequences` (welcome/nurture).
2. `direct-response-copy` (signup page) + `send-email` (double opt-in wiring).
**Stop:** Issue #1 drafted, lead magnet ready, welcome flow QA-checked.

## 11. Studio Launch
**Trigger:** "show me the dashboard", "open the studio", "open the dashboard", "launch the studio", "close the studio". Led by `cmo`.
1. `mktg studio --json --intent cmo --session <id>` opens it and answers with its address. With `shown: false` no page came up, so give them the address. `mktg studio --close` closes it.
2. `mktg cmo take --as <you>`, then `screen.open` with the page they asked about, or the one that shows what waits for them. With `shown: false` the window is not up yet: send it again in a moment.
3. Tell them they can write to you there, and listen: `rules/talk.md`.
**Stop:** Studio is open, they have its address, and you listen. After `--close`: it is closed. See `rules/studio-api-index.md`.

## 12. Agent Team Coordination
**Trigger:** "spawn the research team", "research several things at once". Led by `cmo`.
1. Split parallel vs sequential; start independent personas together, passing **file paths, not full prose**.
2. Wait for all workers; reconcile conflicts explicitly (never silently); separate merge/dedup from final report.
3. Mirror each worker to Studio if live; append durable cross-agent insights to `brand/learnings.md`.
See `rules/sub-agents.md`.

## 13. A Plan From Brands Like Theirs
**Trigger:** "a marketing plan from what works for others", "plan our marketing from brands like ours", "tear down brands like ours and make a plan". Led by `marketing-teardown`.
1. `mktg teardown --json`, then the command it names, until three brands are taken apart. Say the price once, for all three, before the first one is read.
2. `mktg teardown propose`, then `mktg grow plan --input`: three to five moves, each with its proof.
3. Show them in Studio (Plan) one at a time. The yes, the change or the no is theirs: `mktg grow answer` keeps their exact words when they told you.
4. `mktg grow move <id>` starts the first agreed move. From there it is the growth loop.
**Stop:** Every move has their answer, and the first agreed one is being made.
