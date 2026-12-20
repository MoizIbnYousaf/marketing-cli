# Landscape Scan: Output Template & Presentation

## Output Format

Write `./brand/landscape.md` with this structure:

```markdown
---
title: Market Landscape
type: landscape-scan
skill: landscape-scan
date: [ISO date]
ecosystem_segments: [number]
claims_blacklisted: [number]
market_shifts_tracked: [number]
freshness_days: 0
research_sources: [list of source types used]
---

# Market Landscape -- [Product/Project Name]

## Ecosystem Map

### Market Category
[One-line definition of the market category this product operates in]

### Ecosystem Segments

#### Segment: [Name]
- **Players:** [Company 1], [Company 2], [Company 3]
- **Current state:** [What's happening in this segment right now]
- **Trajectory:** [growing/stable/declining/consolidating]
- **Signal:** [Specific evidence -- funding round, product launch, trend data]

#### Segment: [Name]
[Same structure]

---

## Market Shifts (Last 30 Days)

### [Shift 1: Descriptive Title]
- **What happened:** [Factual description]
- **Source:** [URL or source type]
- **Impact on us:** [How this affects our positioning/strategy]
- **Urgency:** [high/medium/low]

### [Shift 2: Descriptive Title]
[Same structure]

---

## Claims Blacklist

> These claims MUST NOT appear in any marketing content.
> Every content-generating skill reads this section as a hard gate.

### Blacklisted Claims

| # | Claim | Reason | Evidence | Blacklisted Date |
|---|-------|--------|----------|-----------------|
| 1 | "[Specific claim text]" | [Why it's false/misleading] | [Source] | [ISO date] |
| 2 | "[Specific claim text]" | [Why it's false/misleading] | [Source] | [ISO date] |

### Verified Safe Claims
- "[Claim]" -- verified [date], source: [source]
- "[Claim]" -- verified [date], source: [source]

---

## Competitive Movement

### New Entrants
- **[Company]** -- [What they do, when they appeared, threat level]

### Pricing Shifts
- **[Company]** -- [Old pricing] -> [New pricing], [date]

### Positioning Shifts
- **[Company]** -- was "[old positioning]", now "[new positioning]"

### Exits/Acquisitions
- **[Company]** -- [What happened], [date]

---

## Ecosystem Opportunities

1. **[Opportunity]** -- [Why this matters now, based on landscape data]
2. **[Opportunity]** -- [Why this matters now]
3. **[Opportunity]** -- [Why this matters now]

---

## Raw Research Notes

[Condensed notes from /last30days or web research, with source URLs]
```

---

## Output Presentation

### Header

```
================================================

  MARKET LANDSCAPE SCAN
  [Product/Project Name]
  Generated [Month Day, Year]

================================================
```

### Files Saved

```
  FILES SAVED

  ./brand/landscape.md               ok
```

### What's Next

```
  WHAT'S NEXT

  Your ecosystem snapshot is built with {N}
  segments mapped, {N} market shifts tracked,
  and {N} claims blacklisted. All content skills
  will now respect the Claims Blacklist.

  -> /competitive-intel     Update competitor
                            teardowns with new
                            landscape data (~15 min)
  -> /positioning-angles    Rebuild angles against
                            verified ground truth
                            (~15 min)
  -> /direct-response-copy  Write copy that avoids
                            blacklisted claims
                            (~15 min)

  Or tell me what you're working on and
  I'll route you.
```

---
