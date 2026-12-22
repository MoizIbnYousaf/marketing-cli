---
name: direct-response-copy
description: "Write or edit persuasive copy for landing pages, headlines, CTAs, sales pages, cold emails, and social hooks. Answers: why isn't this draft converting and what sharper claim earns the click? For multi-email automation flows, see email-sequences. For ranking SEO articles, see seo-content."
category: copy-content
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
  - brand/creative-kit.md
  - brand/landscape.md
writes:
  - marketing/campaigns/{name}/*.md
triggers:
  - write copy
  - landing page
  - sales copy
  - headlines
  - punch this up
  - score this copy
  - cold email
  - cold outreach
  - prospecting email
  - edit this copy
  - review my copy
  - copy sweep
  - proofread
  - tighten this up
---

> **Note:** Examples below use fictional brands (Acme, Lumi, Helm). Replace with your own brand context.

# Direct Response Copy

> **FTC Substantiation Rule:** Never invent customer metrics, conversion lifts, testimonials, or case-study numbers in draft copy or templates. Use explicit `[NEED: <specific proof, source, and measurement period>]` placeholders wherever a quantitative claim requires real evidence.

Here's what separates copy that converts from copy that just exists: the good stuff sounds like a person talking to you. Not a marketing team. Not a guru. Not a robot. A person who figured something out and wants to share it.

That's what this skill does. It writes copy that feels natural while deploying the persuasion principles that actually work. The reader shouldn't notice the technique. They should just find themselves nodding along and clicking the button.

## Modes

This skill operates in three modes. Select based on what the user needs:

| Mode | When to Use | Trigger Phrases |
|------|-------------|----------------|
| **Generate** (default) | Write new copy from scratch | "write copy," "landing page," "headlines," "sales copy," "social post" |
| **Cold-email** | B2B cold outreach, prospecting sequences | "cold email," "cold outreach," "prospecting email," "nobody's replying" |
| **Edit** | Review and improve existing copy | "edit this copy," "review my copy," "tighten this up," "copy sweep," "proofread" |

---

## When you are given a brief

`mktg run direct-response-copy --with-context --json` returns a `brief` when this copy is for a `mktg grow` move. It settles what the rest of this file would ask, and it wins wherever the two disagree:

- Write for `for`, say `say`, and claim only what `proof` supports. Keep every one of the `limits`.
- Save in `folder`. Leave out frontmatter in anything the customer will see.
- Use the owner's tone, even when that is plainer than this skill would choose. The score below is then a guide for you, not a bar to reach with pressure or urgency.
- Start from `lessons`, what earlier moves taught.

## On Activation

1. Read `brand/voice-profile.md` if it exists — match tone, vocabulary, rhythm
2. Read `brand/positioning.md` if it exists — use the chosen angle as the copy's foundation
3. Read `brand/audience.md` if it exists — match awareness level to headline approach
4. Read `brand/creative-kit.md` if it exists — visual consistency for landing pages
5. If `brand/` does not exist, proceed without it. This skill works standalone.
6. Read `brand/landscape.md` if it exists — check the Claims Blacklist before making ecosystem or competitive claims. If stale (>14 days) or missing, warn that market claims may be outdated.
7. Check `marketing/campaigns/` for existing copy — if found, ask: revise, add new, or start fresh?

---

## The Core Principle

Write like you're explaining to a smart friend who's skeptical but curious. Back up every claim with specifics. Make the transformation viscerally clear.

---

## Brand Integration

Brand files shape every piece of copy:

- **voice-profile.md** → Tone, vocabulary, rhythm. If voice is casual/founder-led, use contractions, fragments, first person. If professional/corporate, complete sentences, third person. Copy that doesn't match voice fails regardless of technique.
- **positioning.md** → The chosen angle becomes the copy's foundation. Every headline, every CTA, every proof point reinforces the positioning angle. Don't drift.
- **audience.md** → Awareness level determines headline approach (see Schwartz's 5 Levels in references). Pain points become the "agitate" section. Language from the persona goes directly into copy.
- **creative-kit.md** → Visual consistency for landing pages. Color palette, imagery style, layout preferences.

---

## Mode: Generate (Default)

### Execution Flow

Follow this sequence for every Generate task:

1. **Establish format** — What are we writing? (table below)
2. **Identify awareness level** — Match to Schwartz's 5 Levels (see references)
3. **Generate 5-10 headline variants** — Using different frameworks
4. **Write opening lines** — Match format and awareness level
5. **Write body copy** — Follow the full sequence for the format
6. **Apply the So What? Chain** — Feature → Functional → Financial → Emotional
7. **Write CTAs** — Benefit-oriented, friction reducers below
8. **Score with rubric** — Must hit 56+ to ship
9. **Suggest A/B tests** — 3-5 tests with priority
10. **Output to files** — With frontmatter

### What Are We Writing?

Before diving into frameworks, establish the format:

| Format | Structure | Constraints |
|--------|-----------|-------------|
| Landing page | Hero, problem, solution, proof, CTA | 800-2000 words, mobile-first, one primary CTA |
| Sales page | Extended sequence with founder story, FAQ | 2000-5000 words, multiple CTAs, risk reversal prominent |
| Email | Hook, value, CTA | Under 500 words, subject line is the headline |
| Ad copy | Hook, benefit, CTA | Platform-specific character limits |
| Social post | Hook + value + CTA | Platform-native, under 300 words |

### Headlines

The headline does 80% of the work. One headline can outpull another by 19.5x.

**The master formula:** [Action verb] + [specific outcome] + [timeframe or contrast]
- "Ship your startup in days, not weeks"
- "Save 4 hours per person every single week"

**Generate 5-10 variants** using different frameworks:
1. Direct Benefit — master formula, maximum clarity
2. Curiosity Gap — opens a loop, implies hidden knowledge
3. Social Proof — leads with a number or result
4. Contrarian — challenges conventional wisdom
5. Story — setup, tension, resolution implied

Present with a QUICK PICK summary and mark recommended with a star.

### Opening Lines

The first sentence has one job: get them to read the second sentence.

- **Direct challenge**: "You've been using Claude wrong."
- **Story opening**: "Last Tuesday, I opened my laptop and saw $47,329 in one day."
- **Confession**: "I'll be honest. I almost gave up three times."
- **Specific result**: "In 9 months, we did $400k+ using these exact methods."
- **Short sentence (Sugarman)**: "It's simple." / "Here's the truth."

### The Full Sequence (Landing Pages)

1. **Hook** — Outcome headline with specific number or timeframe
2. **Problem** — Quantify the pain (hours wasted, money lost)
3. **Agitate** — Scenario or story that makes the problem vivid
4. **Credibility** — Founder story, authority endorsements, proof numbers
5. **Solution** — What the product does, framed as transformation
6. **Proof** — Testimonials with specific outcomes
7. **Objections** — FAQ or "fit/not fit" section
8. **Offer** — Pricing with value justification
9. **Urgency** — Only if authentic
10. **Final CTA** — Benefit-oriented, friction reducers below

### The So What? Chain

For every feature, ask "so what?" until you hit something emotional or financial:

Feature → Functional → Financial → Emotional

Write from the bottom of the chain. Not "saves 4 hours" but "close your laptop at 5pm instead of 9pm."

### Pain Quantification

Don't just describe pain. Do the math:
> "4 hrs setting up emails + 6 hrs designing a landing page + 4 hrs for Stripe webhooks = 22+ hours of headaches. There's an easier way."

### Body Copy Variants

Generate at least 2 variants for landing/sales pages:
- **Variant A (Control)**: Strongest primary angle, most proven framework
- **Variant B (Contrarian)**: Counterintuitive take, pattern interrupt
- **Variant C (Proof-Led)**: Opens with strongest evidence, no warmup

### CTAs

| Weak | Strong |
|------|--------|
| "Sign Up" | "Get ShipFast" |
| "Learn More" | "See the exact template I used" |
| "Subscribe" | "Send me the first lesson free" |

Below the CTA: **[Risk reversal] + [Social proof] + [Speed/ease]**

### Flow Techniques

- **Bucket brigades**: "Turns out" / "The result?" / "But there's a catch." Skip any phrase banned in `skills/cmo/references/ai-slop-patterns.md`: `mktg lint copy` flags the copy that uses one.
- **Vary paragraph length**: Short. Then medium with more context. Then short again.
- **Open loops**: Tease without revealing, close within 1-3 paragraphs
- **Short first sentences**: "It's simple." Low friction to start.

---

## Cold-Email Mode, Edit Mode & Worked Example

Full Cold-Email and Edit mode workflows plus a worked before/after rewrite live in [references/cold-email-edit-example.md](references/cold-email-edit-example.md). Load it when running either mode or calibrating copy quality.

## Copy Scoring Rubric

Rate on 7 dimensions (1-10 each):

| # | Dimension | 10 Looks Like |
|---|-----------|---------------|
| 1 | Clarity | Crystal clear in one read. Zero re-reading required. |
| 2 | Specificity | Every claim has a specific number or example. |
| 3 | Voice | Unmistakably human. Distinctive. |
| 4 | Desire | Reader pictures their own problem gone by paragraph 2. The pull comes from that, not from pressure. |
| 5 | Proof | Specific testimonials, data, case studies. Nothing unsubstantiated. |
| 6 | Urgency | Time-bound + consequence of inaction. Authentic, not manufactured. |
| 7 | Flow | Impossible to stop reading. Slippery slide from headline to CTA. |

### Thresholds

| Range | Verdict |
|-------|---------|
| 63-70 (90-100%) | Ship it. Minor polish only. |
| 56-62 (80-89%) | Strong. Ship with small tweaks. |
| 49-55 (70-79%) | Passing. Leaving performance on the table. |
| 42-48 (60-69%) | Weak. Rewrite priority areas. |
| Below 42 (<60%) | Full rewrite needed. |

---

## AI Tells to Avoid

**Words**: delve, comprehensive, robust, cutting-edge, utilize, leverage, crucial, unlock, unleash, supercharge, game-changer, landscape, navigate, streamline

**Phrases**: "In today's fast-paced world..." / "It's important to note..." / "Whether you're a... or a..." / "Let's dive in"

**Punctuation**: Em dashes (use none). Long sentences with 4+ commas. Every paragraph same length.

**Voice**: Passive throughout. No "I" or "you." Hedging: "some may find," "can potentially." No contractions.

Real humans use contractions, write fragments sometimes, have opinions without hedging, and make unexpected word choices.

---

## A/B Testing Suggestions

After generating copy, suggest 3-5 tests:

1. **Headlines** (HIGH) — Direct Benefit vs Story vs Curiosity Gap.
2. **Opening line** (HIGH) — Story vs Direct challenge vs Specific result.
3. **CTA copy** (MEDIUM) — Benefit-oriented vs command.
4. **Proof structure** (MEDIUM) — Testimonial-first vs data-first.
5. **Length** (LOW) — Short vs long, depends on awareness level.

---

## In person: a sheet and what to say

For visits, stalls, talks and calls, make two short files.

**The sheet** (one printed page, HTML that prints cleanly):
1. The one thing it says, in the largest type.
2. What they get, in three short lines or one picture of the real product.
3. The price, and how to start: one address, one code or one phone number.
4. The proof, if there is any. Nothing else.

**What to say** (under a minute, spoken aloud):
1. A question about their day that the product answers.
2. One sentence on what it does, then show it.
3. What to ask for: the smallest next step.
4. What to write down afterwards: what they asked, and what made them say yes or no.

---

## File Output

Without a brief, write completed copy to `marketing/campaigns/{campaign-name}/`:

```
marketing/campaigns/{name}/
├── landing-page.md
├── emails/
│   └── {subject-slug}.md
├── ads/
│   └── {platform}-{variant}.md
└── social/
    └── {platform}-{description}.md
```

Every copy file includes this frontmatter:

```yaml
---
type: landing-page | sales-page | email | ad | social-post
campaign: "{campaign-name}"
target_audience: "{segment}"
awareness_level: unaware | problem-aware | solution-aware | product-aware | most-aware
variant: a | b | c
platform: web | email | facebook | instagram | linkedin | twitter
word_count: 0
date: 2026-03-20
status: draft
score: 0
---
```

---

## References

- [COPYWRITING_PLAYBOOK.md](references/COPYWRITING_PLAYBOOK.md): Deep-dive frameworks from Schwartz, Hopkins, Ogilvy, Halbert, Caples, Sugarman, Collier
- [benchmarks.md](references/benchmarks.md): Cold email reply rates, conversion funnels, expert methods
- [personalization.md](references/personalization.md): 4-level personalization system, research signals
- [subject-lines.md](references/subject-lines.md): Subject line data and optimization
- [follow-up-sequences.md](references/follow-up-sequences.md): Cadence, angle rotation, breakup emails
- [frameworks.md](references/frameworks.md): All cold email copywriting frameworks with examples
- [plain-english-alternatives.md](references/plain-english-alternatives.md): Replace complex words with plain alternatives

---

## Related Skills

- **email-sequences**: For lifecycle/nurture email sequences (not cold outreach)
- **content-atomizer**: Break copy into social posts, email snippets, ad hooks
- **lead-magnet**: Create lead magnets for top of funnel
- **creative**: Build landing page visuals, ad creative
- **marketing-psychology**: Understanding why certain copy converts
