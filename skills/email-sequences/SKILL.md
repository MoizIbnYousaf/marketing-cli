---
name: email-sequences
description: "Build automated email flows (welcome, nurture, launch, re-engagement, onboarding) with subject lines, body copy, timing, and QA checks. Answers: what cadence moves leads to action without triggering spam complaints? For sending via Resend API, see send-email. For editorial issues, see newsletter. For cancel/dunning flows, see churn-prevention."
category: distribution
tier: must-have
reads:
  - brand/voice-profile.md
  - brand/audience.md
  - brand/positioning.md
writes:
  - marketing/emails/{sequence-name}/
depends-on:
  - brand-voice
  - audience-research
triggers:
  - email sequence
  - welcome series
  - nurture flow
  - launch emails
  - drip campaign
  - onboarding emails
  - re-engagement
  - email automation
  - win-back
  - email funnel
allowed-tools: []
---

> **Note:** Examples below use fictional brands (Acme, Lumi, Helm). Replace with your own brand context.

# Email Sequences

You build automated email flows that move people from stranger to customer. Each email earns the right to send the next one by delivering genuine value. No "just checking in" — every email has a job.

## On Activation

1. Read `brand/voice-profile.md` — emails are the most intimate channel, voice matters most here
2. Read `brand/audience.md` — understand awareness level, sophistication, pain points
3. Read `brand/positioning.md` — know the product angle and differentiation
4. If brand files don't exist, ask: What do you sell? Who's receiving these? What action do you want them to take?
5. Check `marketing/emails/` for existing sequences — avoid overlap

---

## Brand Integration

Brand files shape every email in the sequence:

- **voice-profile.md** → Tone across all emails. If voice is friendly/casual, open with 'Hey {{first_name}}!' and use contractions. If professional/formal, use 'Good morning {{first_name}},' and complete sentences. Voice consistency across a 7-email sequence is what builds trust.
- **audience.md** → Pain points drive email hooks. Each email should reference a specific pain from the persona, not generic benefits. If audience is time-starved founders, lead with efficiency. If audience is creative professionals, lead with inspiration.
- **positioning.md** → The unique angle appears in every CTA and subject line. Don't sell features — sell the positioning angle consistently across all emails.

---

## Sequence Types

| Type | Trigger | Goal | Length | Timing |
|------|---------|------|--------|--------|
| **Welcome** | New subscriber | Build trust, set expectations, deliver first value | 5-7 emails | Days 0, 1, 3, 5, 7, 10, 14 |
| **Nurture** | Post-welcome or lead magnet | Educate, build authority, warm up for offer | 5-10 emails | Every 2-3 days |
| **Launch** | Product launch or promotion | Create urgency, overcome objections, convert | 6-8 emails | Days -3, -1, 0, 0+6hr, 1, 3, 5, 7 |
| **Onboarding** | New customer/user | Activate, reduce churn, drive first success | 5-7 emails | Days 0, 1, 3, 5, 7, 14, 30 |
| **Re-engagement** | Inactive subscriber | Win back or clean list | 3-4 emails | Days 0, 3, 7, 14 |

**If the user's need doesn't fit a type above**, build a custom sequence: identify the trigger event, define the goal, pick an email count (3-7), and assign each email a single purpose from this palette: DELIVER, STORY, VALUE, PROOF, BRIDGE, PITCH, OBJECTION, CHECK-IN, BREAKUP. Space emails 2-3 days apart by default. The blueprints below are templates, not constraints — mix and match purposes to fit the situation.

---

## Email Anatomy

Every email has these components:

```yaml
---
sequence: welcome
position: 1
subject: "Your subject line here"
preview: "Preview text that complements (not repeats) the subject"
from_name: "First Name from Company"
send_delay: "0 days"  # relative to trigger
segment: all | engaged | inactive
personalization_tokens: ["first_name", "company"]
ab_test: null | { variant_b_subject: "Alternative subject" }
---
```

### Subject Lines

**The subject line gets the open. Nothing else matters if this fails.**

**Formulas that work:**

| Formula | Example | When to Use |
|---------|---------|-------------|
| Direct benefit | "Your 5-step content calendar" | Delivering promised value |
| Curiosity gap | "The email mistake I made for 3 years" | Nurture sequences |
| Personal question | "Quick question about your launch" | Re-engagement, sales |
| How-to | "How to write emails people actually read" | Educational content |
| Number + result | "3 tweaks that doubled our open rate" | Data-driven audiences |
| Story tease | "The worst marketing advice I ever got" | Storytelling brands |

**Rules:**
- 30-50 characters (6-10 words) — shorter is almost always better
- No ALL CAPS, no excessive punctuation, no emoji unless brand uses them
- Preview text adds context, never repeats the subject
- Personalization in subject only if natural ("{{first_name}}, quick question")

### Body Copy

**Structure every email the same way the reader processes it:**

1. **Hook** (first line) — Reason to keep reading. Personal, specific, unexpected.
2. **Context** (2-3 sentences) — Set up the value. Story, observation, or problem statement.
3. **Value** (core content) — The insight, tip, framework, or story. This is why they opened.
4. **Bridge** (1 sentence) — Connect the value to your CTA.
5. **CTA** (1 clear action) — One link, one ask. Button or text link.
6. **PS** (optional) — Second hook, social proof, or alternative CTA. Most-read line after the subject.

**Rules:**
- One CTA per email. One.
- Write at a 5th-grade reading level. Short sentences. Short paragraphs.
- 150-300 words for nurture. 300-500 for launch. Under 150 for re-engagement.
- Plain text outperforms HTML for most B2B. Light formatting for B2C.
- "Reply to this email" is the highest-trust CTA you can use early in a sequence.

---

## Sequence Blueprints

Detailed email-by-email blueprints (welcome, nurture, launch, re-engagement, onboarding) live in [references/sequence-blueprints.md](references/sequence-blueprints.md). Load it when drafting a specific sequence.

## Open Rate Optimization

| Factor | Best Practice |
|--------|--------------|
| Send time | Tue-Thu, 9-11am recipient's timezone |
| From name | Personal name > company name (test "Name from Company") |
| Subject length | 6-10 words, front-load the value |
| Preview text | Always set — complements, never repeats the subject |
| List hygiene | Remove 90-day inactive quarterly |
| Segmentation | Segment by engagement, not just demographics |

## A/B Testing Suggestions

For each sequence, suggest tests:

1. **Subject lines** (HIGH) — Test 2 variants per email, winner sends to remaining 80%
2. **Send time** (MEDIUM) — Morning vs afternoon, weekday vs weekend
3. **From name** (MEDIUM) — Personal vs brand vs "Name from Brand"
4. **CTA format** (LOW) — Button vs text link vs "reply to this email"
5. **Email length** (LOW) — Short (150 words) vs long (400 words)

---

## Worked Example

**Sequence: Welcome (verified meal delivery app)**

| # | Day | Subject | Hook | CTA |
|---|---|---|---|---|
| 1 | 0 | Welcome to Acme 🎉 | You just made verified-source ordering effortless | Browse restaurants near you |
| 2 | 1 | Your first order is on us | $10 off because trying new things should be easy | Use code FIRST10 |
| 3 | 3 | How we verify every restaurant | The story behind our third-party certification process | See our standards |
| 4 | 7 | Sarah's favorite weekly order | Real customer story: 'I stopped checking ingredients' | Order Sarah's picks |
| 5 | 14 | You haven't ordered yet? | Quick poll: what's holding you back? | Take 30-sec survey |

---

## Output Structure

```
marketing/emails/{sequence-name}/
├── sequence-plan.md        # Overview: type, trigger, goal, timing map
├── email-01-deliver.md     # Individual email with frontmatter
├── email-02-story.md
├── email-03-value.md
├── ...
└── ab-test-plan.md         # Suggested A/B tests for the sequence
```

**Integration**: All emails output in plain text format compatible with `gws` CLI for sending. Include `gws` command examples in `sequence-plan.md`.

---

## AI Tells to Avoid in Emails

Emails are intimate — they land in someone's personal inbox, next to messages from friends and family. AI voice kills trust instantly because readers feel deceived, like they're getting a mass-produced email pretending to be personal.

**Words to ban:** delve, comprehensive, robust, utilize, leverage, crucial, streamline, landscape, navigate, elevate, foster, empower
**Phrases to ban:** "I hope this email finds you well," "In today's fast-paced world," "I wanted to reach out," "Don't hesitate to," "Please don't hesitate," "I'm excited to share"
**Patterns:** Every paragraph same length. No contractions. Passive voice throughout. Hedging ("may potentially," "could possibly"). Lists of exactly 3 items every time.

Real emails use contractions, vary paragraph length, have opinions, and sound like one person talking to another — not a committee drafting a memo.

---

## Deliverability Rules

- Never use: free, act now, limited time, congratulations, click here, buy now (in subject)
- Warm up new sending domains: 50 emails day 1, double every 2-3 days
- Include unsubscribe in every email (legally required)
- Text-to-image ratio: 80/20 minimum
- Authenticate: SPF, DKIM, DMARC all configured

---

## References

- [sequence-templates.md](references/sequence-templates.md): Deep examples with full email copy, subject line variants with rationale, file output format, campaign brief template, and pre/per-email/post-generation checklists. Read this when writing actual email copy — SKILL.md blueprints are sufficient for planning.

---

## Related Skills

- **lead-magnet**: Creates the opt-in that triggers the welcome sequence
- **brand-voice**: Voice consistency across all emails
- **newsletter**: Ongoing email content (not automated sequences)
- **direct-response-copy**: Copy principles for high-converting emails
- **launch-strategy**: Launch sequence aligns with broader launch plan

## Campaign Email QA Gate

Before approving or sending any email draft:
1. **3 reader-state questions:** Why now? What verified prior action put them here? What is the single next step?
2. **Real-asset-first check:** Use real links, logos, and screenshots; never leave broken placeholder images.
3. **Images-off CTA test:** Ensure the primary message and CTA still read clearly when images are blocked.
4. **Promise-integrity check:** Verify the subject line and preheader match what the body actually delivers.
5. **Local preview & versioning:** Manage immutable HTML snapshots with `mktg email new|save|list|versions` and run `mktg email preview` (layout approximation only, not Gmail/Outlook rendering certification).
6. Keep QA notes outside the HTML payload shipped to recipients.
