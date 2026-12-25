---
name: marketing-brief
description: "Write one page that lets somebody else start: a launch brief, a one-pager for a decision, a brief for a designer or video maker, or a plan for rolling something out in steps. Marks what is known, what is assumed and what is missing, and never makes up a date or a number. Answers: could a person who was not in the room do this now? For the order and timing of a whole launch, see launch-strategy."
allowed-tools: []
---

# Marketing Brief

Draft structured, decision-ready marketing briefs grounded in verified brand memory and explicit evidence tags. Never invent metrics, dates, quotes, customer outcomes, or approval states.

## Reads

`mktg run marketing-brief --with-context --json` returns the filled brand files, and a `brief` when the work belongs to a `mktg grow` move the person agreed to. Then its audience, message, proof and limits are settled: take them over word for word.

- `brand/positioning.md`: Category, differentiators, and core narrative
- `brand/audience.md`: Target persona, pain points, and buying context
- `brand/voice-profile.md`: Tone, vocabulary, and style constraints
- `brand/landscape.md`: Claims Blacklist (hard gate on forbidden claims)
- `brand/competitors.md`: Verified competitive context (when relevant)

## Pre-Draft Gate (Required)

A brief is only as good as **one sentence** of message direction:
- Who the brief is for (audience/buyer)
- What single behavior or perception change it drives
- What verifiable proof supports the claim

When the request or an agreed move already says all three, write the sentence at the top and go on. Otherwise propose the sentence and ask, before you draft: everything below hangs on it.

If any fact, target metric, launch date, owner, or legal sign-off is missing, insert `[NEED: <what, and from whom>]`. `mktg lint copy` finds that marker, so nothing open slips through. Never guess or synthesize placeholder statistics.

## Four Brief Templates

**Trigger:** "write one page for the team"

Choose the smallest template that fits the decision:

### 1. Full Launch Brief
- Header: Brief type, status (`Draft` / `In Review` / `Approved`), owner, target date (`[NEED: ...]`), linked campaign/issue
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
- Timeline milestones (`[NEED: ...]` where unconfirmed)
- Key risk and mitigation

### 3. Creative / Video / Design Brief

**Trigger:** "one page for the designer", "tell the printer what we need"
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
- Post-launch review date (`[NEED: ...]`)

## Post-Draft Quality Sweep

Before returning the brief:
1. Read it as the person who has to start tomorrow and was not in the room. Where would they ask? Answer it, or mark it.
2. Cut points that stand in two sections, adjectives and filler. One page means one page.
3. `mktg lint copy <file> --json`: it stops at claims without a source, at the Claims Blacklist and at em dashes, and lists every open `[NEED: ...]`. Put that list at the end as questions, each with the person who can answer it.
4. Keep any separate QA notes outside deliverables destined for external publication.

## Output Convention

Save approved briefs under `brand/briefs/<YYYY-MM-DD>-<slug>.md` (or return inline if requested). Link referenced assets canonically; never store expiring signed URLs.

Hand back to `/cmo` with the brief and its open questions. `launch-strategy` plans the days of a launch, `creative` takes up a creative brief.

## Anti-Patterns

- **Inventing metrics, launch dates, quotes, or sign-offs.** People plan around them, and nobody remembers that they were guessed.
- **Drafting before the one sentence is settled.** Every section then argues for something else.
- **Promoting `[Inferred]` claims into `brand/` as `[Documented]` facts.** From there they reach customers.
