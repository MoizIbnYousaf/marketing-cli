---
name: marketing-psychology
description: "Apply behavioral psychology, Cialdini's principles, and cognitive biases ethically to sharpen headlines, offers, and conversion assets. Answers: why does a draft feel flat and which mental trigger fits without manipulation? Invoked alongside copy or CRO skills. For full page rewrites, see direct-response-copy or page-cro."
category: knowledge
layer: foundation
tier: nice-to-have
reads:
  - brand/positioning.md
  - brand/audience.md
  - brand/voice-profile.md
writes: []
depends-on: []
triggers:
  - marketing psychology
  - persuasion
  - Cialdini
  - scarcity
  - social proof
  - cognitive bias
  - psychological triggers
  - influence tactics
  - make this more convincing
  - add urgency
allowed-tools: []
---

# Marketing Psychology

## Purpose

This is a KNOWLEDGE skill. It does not produce standalone deliverables. Instead, it enhances any marketing asset — landing pages, emails, ads, CTAs, pricing pages, onboarding flows — by applying behavioral psychology principles that increase persuasion and conversion.

When another skill produces copy or UX, this skill provides the psychological layer: why certain framings work, which biases to apply, and specific before/after rewrites grounded in research.

## No Reads/Writes

This skill is pure reference. It reads no brand files and writes no outputs. It is applied ON TOP of other skills' work.

## Brand Context Enhancement

While this skill reads no files itself, the calling skill should provide brand context when available:

- **audience.md** -> Knowing the audience helps select the right social proof type (peer testimonials for B2B, user statistics for consumer), the right authority signals (industry certifications for enterprise, founder story for indie), and the right scarcity framing (launch pricing for startups, seat limits for teams).
- **voice-profile.md** -> Brand voice affects HOW principles are applied. A playful brand uses conversational loss aversion ("Don't miss out on..."). A professional brand uses data-driven framing ("Companies without X lose an average of...").
- **positioning.md** -> Premium positioning supports authority and anchoring. Challenger positioning supports liking and social proof from peers.

When calling this skill, pass relevant brand context so principles are applied in voice, not generically.

## Workflow

### Step 1: Identify the Asset Type

Determine what marketing asset is being optimized:

- Landing page (hero, body, CTA)
- Email (subject, body, CTA)
- Ad copy (headline, description, creative)
- Pricing page (tiers, anchoring, CTA)
- Onboarding flow (screens, copy, nudges)
- Social post (hook, body, CTA)
- Cancel flow (retention, objection handling)
- Sales page (long-form persuasion)

### Step 2: Select Applicable Principles

Not every principle applies to every asset. Match principles to context. Use the Application Matrix below for quick selection.

### Step 3: Consider B2B vs B2C Differences

| Principle | B2B Emphasis | B2C Emphasis |
|-----------|-------------|-------------|
| Social proof | Case studies, logos, ROI metrics | User counts, ratings, peer testimonials |
| Authority | Industry certifications, compliance | Celebrity endorsements, media features |
| Scarcity | Limited pilot spots, implementation slots | Limited stock, countdown timers |
| Loss aversion | Revenue at risk, competitive disadvantage | Missing out on experiences, wasted time |
| Anchoring | ROI comparison, cost of inaction | Was/now pricing, competitor comparison |

**For real-world case studies of each principle in action:** See [references/case-studies.md](references/case-studies.md) — 11 examples from companies like HubSpot, Netflix, Stripe, Duolingo, and Superhuman showing how principles translate to specific implementations.

## How to Use This Skill

This is a knowledge skill — it enhances other skills' output rather than producing standalone deliverables.

**Invocation pattern:** When another skill produces copy or UX, ask: "Apply marketing psychology principles to this asset." This skill audits the output and suggests principle-specific rewrites.

**Example:** After /direct-response-copy produces a landing page, apply this skill to audit the hero for anchoring, the CTA for scarcity, and the testimonials for social proof.

## Principles & Cognitive Biases

Full breakdown of Cialdini's 6 principles and core cognitive biases with marketing applications and ethical guardrails lives in [references/principles-and-biases.md](references/principles-and-biases.md). Load it when diagnosing persuasion gaps.

## Framework Application Matrix

Quick reference — which principles apply to which assets:

| Principle | Landing Page | Email | Pricing | Onboarding | Ads |
|-----------|-------------|-------|---------|------------|-----|
| Reciprocity | Medium | High | Low | High | Low |
| Commitment | Low | High | Medium | High | Low |
| Social Proof | High | Medium | High | Medium | High |
| Authority | High | Medium | Medium | Low | High |
| Liking | Medium | High | Low | High | Medium |
| Scarcity | Medium | High | High | Low | High |
| Loss Aversion | Medium | High | High | High | Medium |
| Anchoring | Medium | Low | High | Low | Medium |
| Endowment | Low | Medium | Low | High | Low |
| Framing | High | High | Medium | Medium | High |
| Status Quo | Medium | Low | Low | High | Medium |

## How to Apply This Skill

When reviewing any marketing asset:

1. **Identify** the asset type and primary conversion goal
2. **Select** 2-4 most relevant principles (don't force all of them)
3. **Consider** B2B vs B2C context — application differs significantly
4. **Audit** current copy/UX for existing psychology use (intentional or accidental)
5. **Suggest** specific changes with before/after examples
6. **Prioritize** by expected impact: social proof and loss aversion almost always win
7. **Warn** about dark patterns: if a suggestion feels manipulative, flag it and offer an ethical alternative

## Anti-Patterns

| Mistake | Why it fails | Instead |
|---------|-------------|---------|
| Applying all principles to every asset | Stacking 10 principles on one page creates a manipulative wall of tricks that readers feel viscerally — less is more persuasive | Select 2-4 most relevant using the Application Matrix |
| Forcing scarcity where none exists | Users share notes about fake urgency on social media — one "fake countdown timer" screenshot can destroy brand trust permanently | Only use scarcity with real constraints. Fake urgency destroys trust |
| Generic "add social proof" without specifics | "Add social proof" gives the agent nothing to work with — peer testimonials work differently than user counts, and the wrong type falls flat | Specify the TYPE of social proof (peer testimonial, user count, expert endorsement) based on audience |
| Applying principles without considering brand voice | A corporate brand writing "Don't miss out!!" and a playful brand writing "Enterprise-grade urgency metrics" both sound absurd | A playful brand and a corporate brand apply the same principle very differently |
| Suggesting dark patterns as psychological techniques | Dark patterns generate short-term conversions but long-term refunds, chargebacks, and reputation damage | Always apply the transparency test: would you be comfortable if the user knew? |
| Ignoring that the asset might already be effective | Over-optimizing working copy risks breaking what already converts — psychology should enhance, not overhaul | Audit first — if conversion is strong, don't add psychology for the sake of it |

## Ethical Boundaries

Use psychology to help people make better decisions, not to trick them:

- **Use:** Helping users understand value they're already getting (loss aversion in cancel flow)
- **Don't use:** Manufacturing fake urgency to pressure purchases
- **Use:** Social proof showing real users with real results
- **Don't use:** Fake testimonials or inflated numbers
- **Use:** Anchoring to help frame fair pricing in context
- **Don't use:** Hiding fees or making comparison deliberately confusing
- **Use:** Commitment/consistency to help users follow through on goals they set
- **Don't use:** Dark patterns that make cancellation impossible

The test: Would you be comfortable if the user knew exactly what psychological principle you were applying? If yes, proceed. If no, find another approach.
