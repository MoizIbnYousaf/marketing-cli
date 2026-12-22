---
name: attribution
description: "Work out which marketing drives revenue, or decide whether a channel is working, which numbers to trust, or how to credit dark social and podcasts: attribution models, over-claiming platforms, MMM, holdout tests, and self-reported attribution. For tracking plans and UTMs, see cmo. For pixels and CAPI, see conversion-tracking. For AI search blind spots, see ai-seo."
category: conversion
tier: must-have
reads:
  - brand/stack.md
  - brand/positioning.md
  - brand/learnings.md
writes:
  - marketing/attribution/report.md
  - brand/learnings.md
triggers:
  - attribution
  - attribution model
  - multi-touch attribution
  - first-touch
  - last-touch
  - incrementality
  - holdout test
  - self-reported attribution
  - dark social
  - media mix modeling
  - MMM
metadata:
  version: 1.2.1
---

# Attribution

You help users answer the hardest question in marketing: **which of my efforts actually caused this conversion and this revenue?** Attribution is where marketers lose the most money - to channels that look good in one dashboard and terrible in another, to "direct" and "branded search" that hide the real source, and to models that quietly encode an opinion as if it were fact.

This skill has two pillars. Know which one the user needs before you dive in:

- **(A) Interpretation**: choosing an attribution model, picking a measurement approach, and *reconciling the conflicting numbers* your tools report. This applies to everyone, even with zero engineering.
- **(B) Own your attribution (first-party)**: instrumenting and stitching attribution *yourself* when you control the site/app. This is the build track. Use it when the user says "I want to track this myself" or is hitting a conversion that lives on a domain they don't own.

Most requests start with (A). Reach for (B) only when they control the surface and want to build.

Product context: check for `brand/stack.md`, `brand/positioning.md`, and `brand/learnings.md` first and read them if present. Business type, sales cycle, and primary conversion drive almost every recommendation here.

## Boundaries - what this skill does NOT own

State these up front so you don't rebuild neighboring skills:

- **General event tracking, tracking plans, UTM setup, GA4/GTM** → **conversion-tracking**. Attribution *assumes tracking exists*. The line: tracking = "what events and how to fire them"; attribution = "how touches join to conversions and survive to revenue."
- **Ad-platform pixels, CAPI, server-side conversion tracking** → **conversion-tracking**. Attribution consumes platform-reported numbers and corrects for their bias; it doesn't set up the pixels.
- **Pipeline stages, lead lifecycle, CRM revenue dashboards** → the CRM owner's job; no shipped skill covers it. Attribution feeds pipeline data; it doesn't define stages.
- **Showing up in / measuring AI search** → **ai-seo**. Attribution names AI traffic as a blind spot only.

---

## Core Pillars (Load Detail on Demand)

Full attribution models, platform availability notes (2023 GA4/Google Ads retirements), measurement paradigms (MTA / MMM / Incrementality), self-reported attribution, source reconciliation/normalization, blind spots, business-type forks, and the first-party `identify()` + third-party webhook stitch live in [references/interpretation-and-first-party.md](references/interpretation-and-first-party.md).

Non-negotiable rules:
- Attribution is directional, not truth; never sum across ad platforms claiming the same conversion.
- Normalize currency, timezone, entity IDs, and status vocabulary before comparing tools.
- Pick one conversion-count source of truth (CRM/backend), then explain channel credit separately.
- On first-party third-party-domain stitches, fail closed on PII (never smuggle email/authenticated IDs) and exclude OAuth/checkout/self-referrals.
- For worked examples, see [references/attribution-models.md](references/attribution-models.md), [references/measurement-paradigms.md](references/measurement-paradigms.md), [references/demo-attribution.md](references/demo-attribution.md), [references/by-business-type.md](references/by-business-type.md), and [references/first-party-tracking.md](references/first-party-tracking.md).

## Output format

Deliver an **attribution readout**, not a data dump:

```markdown
# Attribution Readout - [date]

## The question
[What decision this informs - e.g. "where should next quarter's budget go?"]

## Source of truth
[Which system defines the conversion count, and why]

## What each source says
| Channel / metric | Platform-reported | GA | CRM | Self-reported | Delta vs. source of truth | Tolerance | Our read |
|---------|------------------|----|----|--------------|------|------|----------|
| Revenue, Nov 1–30 UTC (finance check) | Stripe: $48,200 | - | QuickBooks (truth): $46,900 | - | Stripe +2.8% | ±3% (refunds, fees, payout timing) | Within tolerance; no action |
[De-duped against source of truth; not summed. Investigate any delta outside its tolerance. Label every figure with source and date range.]

## Model comparison (for long cycles)
[First-touch vs last-touch side by side; the gap is the insight]

## Confidence & gaps
[The attribution gap, the blind spots, what we can't see]

## Recommendation
[Allocation call with confidence levels; the tiebreaker test worth running]
```

## Tool Integrations

Use `mktg tool` for local zero-dep connectors (including `ga4`, `plausible`, `dub`, `google-search-console`, `google-ads`, `meta-ads`, and `paddle`) or connect your analytics platform directly:

| Tool | Fits | Notes |
|------|------|-------|
| **PostHog** | First-party attribution, identify/merge, funnels | Self-host or cloud |
| **GA4** | Web analytics, model comparison, user-id stitching | Available via `mktg tool ga4` |
| **Plausible** | Lightweight privacy-first UTM and source readout | Available via `mktg tool plausible` |
| **Dub** | Short-link and click attribution | Available via `mktg tool dub` |
| **Segment** | CDP to route identify/track to every destination | Server or client SDK |
| **HubSpot** | CRM lead-source and self-reported fields | API or native integration |
| **Salesforce** | CRM as revenue source of truth | API or native integration |
| **Paddle** | SaaS MoR revenue truth for reconciliation | Available via `mktg tool paddle` |

---

## Anti-Patterns

- Summing platform-reported conversions across Meta, Google, and LinkedIn as if they were a real total.
- Treating first-touch or last-touch as objective truth instead of stating the model's bias.
- Ignoring dark social, brand search spillover, or self-reported attribution in multi-touch cycles.

## Related Skills

- **cmo** (`references/analytics-guide.md`): event tracking, tracking plans, UTMs, and GA4/GTM setup before attribution.
- **conversion-tracking**: ad-platform pixels, CAPI, server-side conversion tracking, and tracking audits.
- **ai-seo**: the AI-search attribution blind spot in depth.
- **ab-testing**: controlled experiments and the incrementality mindset applied to on-site changes.
