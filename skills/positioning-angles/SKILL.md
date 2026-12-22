---
name: positioning-angles
description: "Find sharp differentiation angles, value propositions, and messaging hooks so a product stands out in a crowded market. Answers: why should a buyer pick us over the default alternative or doing nothing? For persona research first, see audience-research. For pricing and offer structure, see pricing-strategy."
---
## On Activation

1. Check if `brand/` directory exists in the project root.
2. If it does, read available files: `voice-profile.md`, `positioning.md`, `audience.md`, `creative-kit.md`, `stack.md`, `learnings.md`.
3. Apply any loaded brand context to enhance output quality.
4. If `brand/` does not exist, proceed without it — this skill works standalone.
5. Read `brand/landscape.md` if it exists — check the Claims Blacklist before making ecosystem or competitive claims. If stale (>14 days) or missing, warn that market claims may be outdated.

> **Note:** Examples below use fictional brands (Acme, Lumi, Helm). Replace with your own brand context.

# Positioning & Angles

The same product can sell 100x better with a different angle. Not a different product. Not better features. Just a different way of framing what it already does.

This skill finds those angles.

---

## Brand memory integration

**Reads:** `audience.md`, `competitors.md`, `voice-profile.md` (if they exist)

On invocation, check for `./brand/` and load available context:

1. **Check `./brand/positioning.md`.** `mktg init` writes `brand/positioning.md` as a blank form, so the file being there does not mean the work was done. Run `mktg brand freshness --json`: `template` for this file means a first run, not an update. Without the CLI, the file is blank when every value in it is still a hint inside an HTML comment. If it is missing or blank, run the full process below. If it is filled in, this is an update session:
   - Read the existing positioning file
   - Display the current primary angle and any saved alternatives
   - Ask: "You already have positioning on file. Do you want to refine it with fresh data, or start from scratch?"
   - "Refine" -- load existing angles, run competitive search for new data, suggest adjustments to current positioning based on what has changed in the market
   - "Start fresh" -- run the full process below as if no positioning exists

2. **Load `audience.md`** (if exists):
   - Use audience segments, pain points, and language patterns to inform angle generation
   - Show: "I see your audience profile -- [brief summary]. Using that to shape angles."

3. **Load `competitors.md`** (if exists):
   - Use known competitors as starting seeds for the competitive web search step
   - Show: "I found [N] competitors in your brand memory. Starting search from there."

4. **Load `voice-profile.md`** (if exists):
   - Use voice DNA to ensure angle language matches brand tone
   - Show: "Your voice is [tone summary]. Angles will match that register."

5. **If `./brand/` does not exist:**
   - Skip brand loading entirely. Do not error.
   - Note in opening message: "No brand profile found — this skill works standalone. I'll ask what I need. You can run /cmo or /brand-voice later to unlock personalization."

---

## The core job

When someone asks about positioning or angles, the goal is not to find THE answer. It is to surface **multiple powerful options** they can choose from.

Every product has several valid angles. The question is which one resonates most with the specific audience at the specific moment.

Output format: **3-5 distinct angle options**, numbered with circled numbers, each with:
- Statement (one sentence positioning)
- Psychology (why this works with this audience)
- Headline direction (how it would sound in copy)
- Best for (market conditions, audience segments)
- One option marked with ★ recommended

---

## The Angle-Finding Process

Complete step-by-step angle discovery, evaluation matrix, and positioning-angle generation workflow lives in [references/angle-finding-process.md](references/angle-finding-process.md). Load it before running the angle-finding process.

## Worked Example & Output Format

Complete worked example and exact markdown output template live in [references/output-template.md](references/output-template.md). Load it before writing final positioning deliverables.

## Progressive Enhancement Levels

| Level | Context Available | Output Quality |
|-------|------------------|---------------|
| L0 | Product description only, no web search | 3-5 angles from frameworks, no competitive grounding |
| L1 | + audience.md | Audience-aware angles, pain-point-driven psychology |
| L2 | + competitors.md | Competitively grounded angles, gap-exploiting positioning |
| L3 | + web search for live competitive messaging | Real-time white space identification, verified saturated claims |
| L4 | + existing positioning.md (refinement) | Evolved angles with market shift tracking |

---

## File output protocol

When the user selects an angle, write `./brand/positioning.md` with: Last Updated date, Primary Positioning (angle name, statement, psychology, headline direction, best for), Competitive Landscape Summary (sophistication stage, saturated claims, white space), and All Angles Explored (statement + headline for each generated angle, marking the selected one).

If `./brand/positioning.md` already exists, show what will change ("Your current positioning focuses on X, the new version shifts to Y"), ask for confirmation, and only overwrite after explicit approval.

---

## 12-ad matrix seed (optional)

After the user selects an angle, offer to generate a 12-ad testing matrix: 4 hooks (direct statement, question, proof, contrarian) across 3 formats (static image, video, carousel). Each cell gets a unique ID for performance tracking.

> See references/ad-matrix-and-examples.md for the full matrix template, cell structure, and the complete Claude Skills Pack worked example.

---

## How this skill gets invoked

This skill activates when:
- User asks "how should I position X"
- User asks "what's the angle for X"
- User asks "why isn't this selling"
- User asks to "find the hook" or "make this stand out"
- User is about to write copy/landing page but has not established positioning
- Direct-response-copy skill needs an angle to write from
- Landing-page skill needs a core positioning to build around

When another skill needs an angle, run this first. The angle informs everything downstream.

---

## What this skill is NOT

This skill finds positioning and angles. It does NOT:
- Write the actual copy (that is direct-response-copy)
- Build the landing page structure (that is landing-page)
- Research the audience from scratch (assumes you know who you are selling to, or loads audience.md)
- Pick a single "right" answer (it gives options to choose from)
- Replace deep competitive intelligence (that is competitive-intel -- this does a messaging-focused scan)

The output is strategic direction, not finished marketing.

---

## The test

Before delivering angles, verify each one:

1. **Is it specific?** Vague angles ("better results") fail. Specific angles ("20 lbs in 6 weeks") convert.

2. **Is it differentiated?** Could a competitor claim the same thing? If yes, sharpen it. Cross-reference against the competitive landscape map -- if a competitor already says it, it fails this test.

3. **Is it believable?** Does the mechanism or proof support the claim?

4. **Is it relevant to THIS audience?** An angle that works for beginners fails for experts. If audience.md is loaded, verify alignment with known segments and pain points.

5. **Does it lead somewhere?** Can you imagine the headline, the landing page, the copy? If not, it is too abstract.

---

## Iteration and update mode

This section adds detail to the iteration path described in "Brand memory integration" step 1. When `./brand/positioning.md` is already filled in, display current primary angle and offer: "Refine this, or start fresh?"

**Refine mode:** Load existing angles, run fresh competitive web search, compare new landscape to saved landscape, identify shifts (new competitors, new saturated claims, new white space), and suggest specific adjustments. Present 1-3 refined variations alongside the original. Let the user choose to keep, tweak, or replace.

**Start fresh mode:** Run the complete process from Step 1. Previous positioning.md is preserved until the user explicitly confirms the replacement.

---

## Feedback collection

After delivering the final angle selection and writing to positioning.md, run the 4-option feedback prompt in `references/feedback-collection.md` and log (a)/(b)/(c) outcomes to `./brand/learnings.md` as described there.

---

## References

For deeper frameworks, see the `references/` folder:
- `dunford-positioning.md` -- April Dunford's 5-component positioning methodology
- `schwartz-sophistication.md` -- Eugene Schwartz's market awareness levels
- `unique-mechanism.md` -- How to find and name your mechanism
- `angle-frameworks.md` -- Halbert, Ogilvy, Hopkins, Bencivenga, Kennedy approaches
- `hormozi-offer.md` -- Value equation and Grand Slam Offer thinking
- `ad-matrix-and-examples.md` -- 12-ad testing matrix template and full Claude Skills Pack worked example
- `feedback-collection.md` -- post-delivery feedback prompt and learnings.md logging rules
