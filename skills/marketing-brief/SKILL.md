---
name: marketing-brief
description: "Draft clean-room marketing briefs using four templates: full launch brief, executive one-pager, creative/video brief, and rollout/ramp operations brief. Confirms message direction before drafting, uses [TO FILL OUT] markers instead of invented facts, enforces epistemic tagging, and runs a fresh-context deduplication sweep. Use when asked to write a launch brief, campaign brief, creative brief, one-pager, or rollout plan."
allowed-tools: []
---

# Marketing Brief

Draft structured, decision-ready marketing briefs grounded in verified brand memory and explicit evidence tags. Never invent metrics, dates, quotes, customer outcomes, or approval states.

## Reads

- `brand/positioning.md`: Category, differentiators, and core narrative
- `brand/audience.md`: Target persona, pain points, and buying context
- `brand/voice-profile.md`: Tone, vocabulary, and style constraints
- `brand/landscape.md`: Claims Blacklist (hard gate on forbidden claims)
- `brand/competitors.md`: Verified competitive context (when relevant)

## Pre-Draft Gate (Required)

Before drafting a full brief, confirm **one sentence** of message direction with the user:
- Who the brief is for (audience/buyer)
- What single behavior or perception change it drives
- What verifiable proof supports the claim

If any fact, target metric, launch date, owner, or legal sign-off is missing, insert `[TO FILL OUT: <specific missing item>]`. Never guess or synthesize placeholder statistics.

## Four Brief Templates

Choose the smallest template that fits the decision:

### 1. Full Launch Brief
- Header: Brief type, status (`Draft` / `In Review` / `Approved`), owner, target date (`[TO FILL OUT]`), linked campaign/issue
- Problem & reader state: What changed for the audience and why now
- Objective & success metric: Primary metric, baseline, target, denominator, measurement window
- Audience & non-audience: Who we target and who we intentionally exclude
- Positioning & single-sentence message direction
- Proof & epistemic ledger: Tag every factual claim as `[Documented]`, `[Observed]`, or `[Inferred]` with source path or URL
- Deliverables & channel plan: Owner, format, spec, review gate, publish target
- Risks, Claims Blacklist check, and open questions

### 2. Executive One-Pager
- Decision requested (one sentence)
- Why now (max 3 bullets, each tagged `[Documented]`, `[Observed]`, or `[Inferred]`)
- Proposed bet, scope, and explicit non-goals
- Success metric + kill/rollback threshold
- Timeline milestones (`[TO FILL OUT]` where unconfirmed)
- Key risk and mitigation

### 3. Creative / Video / Design Brief
- Asset purpose & placement (platform, aspect ratio, duration or pixel dimensions)
- Audience hook (first 3 seconds or headline frame)
- Core message & single CTA
- Real-asset inventory (exact screenshots, logos, recordings, URLs; never redraw real UI or logos)
- Visual & audio constraints (brand tokens, voiceover pronunciation notes, captions, color/codec target)
- Do / Do-not list and explicit native-size QA criteria
- Disclosure flags (non-legal note if claims require verification)

### 4. Rollout / Ramp Operations Brief
- Release phases (internal dogfood, beta cohort, general availability)
- Entry and exit gates per phase (verified metrics, zero stop-ship defects)
- Audience communication sequence and timing
- Monitoring, support escalation owner, and feedback intake path
- Pause / rollback trigger and exact owner action
- Post-launch review date (`[TO FILL OUT]`)

## Post-Draft Quality Sweep

Before returning the brief:
1. Run a **fresh-context deduplication sweep** (or separate review pass) to cut repeated points across sections, redundant adjectives, and bloated filler.
2. Verify every factual claim carries an epistemic tag (`[Documented]`, `[Observed]`, or `[Inferred]`) or `[TO FILL OUT]`.
3. Cross-check against `brand/landscape.md` Claims Blacklist.
4. Confirm zero em dashes in prose.
5. Keep any separate QA notes outside deliverables destined for external publication.

## Output Convention

Save approved briefs under `brand/briefs/<YYYY-MM-DD>-<slug>.md` (or return inline if requested). Link referenced assets canonically; never store expiring signed URLs.

## Anti-Patterns

- Inventing metrics, launch dates, quotes, or sign-offs instead of using `[TO FILL OUT]`.
- Drafting copy before confirming the one-sentence message direction.
- Promoting `[Inferred]` claims into `brand/` as `[Documented]` facts.
