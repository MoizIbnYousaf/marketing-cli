# Paid Ads Execution Playbook

## Campaign Structure Best Practices

### Account Organization

```
Account
├── Campaign 1: [Objective] - [Audience/Product]
│   ├── Ad Set 1: [Targeting variation]
│   │   ├── Ad 1: [Creative variation A]
│   │   ├── Ad 2: [Creative variation B]
│   │   └── Ad 3: [Creative variation C]
│   └── Ad Set 2: [Targeting variation]
└── Campaign 2...
```

### Naming Conventions

```
[Platform]_[Objective]_[Audience]_[Offer]_[Date]

Examples:
META_Conv_Lookalike-Customers_FreeTrial_2024Q1
GOOG_Search_Brand_Demo_Ongoing
LI_LeadGen_CMOs-SaaS_Whitepaper_Mar24
```

### Budget Allocation

**Testing phase (first 2-4 weeks):**
- 70% to proven/safe campaigns
- 30% to testing new audiences/creative

**Scaling phase:**
- Consolidate budget into winning combinations
- Increase budgets ~20% at a time - never 30%+ in one move (resets platform learning)
- Wait 3-5 days between increases for algorithm learning

---

## Audience Understanding & Targeting

Knowing your audience deeply is still the highest-leverage work in paid ads - demographics, job titles, pain points, fears, hopes, the exact language they use, who they follow, what they've tried, why they failed, what they buy. **Gather every identifier you can.**

What's changed in 2026 is **where you apply that knowledge.** As ad-platform algorithms have gotten dramatically better at finding the right person, jamming all your audience identifiers into the platform's *targeting filters* underperforms feeding those same identifiers into the *creative* (headlines, copy, visuals, hooks, examples).

The discipline now: **audience knowledge → creative first, targeting filters second.** How much that ratio tips toward "creative" varies meaningfully by platform.

### Platform-by-platform: where to apply audience knowledge

| Platform | Audience knowledge → creative | Audience knowledge → targeting filters | Notes |
|----------|------------------------------|-------------------------------------|-------|
| **Meta** (post-Andromeda) | **80%+** | 20% | Algorithm rewards broad + specific creative. See `references/meta-andromeda-playbook.md` below for the full reframe. Interest-stacking now actively hurts. |
| **Google Search** | 40% | **60%** | Keywords are still the dominant signal - match-types, search-intent layering, and negative keywords still drive performance. Creative (RSA headlines) matters but is downstream of the keyword. |
| **Google Performance Max / Demand Gen** | **70%** | 30% | Audience signals are advisory, not deterministic. Creative + product feed quality dominate. |
| **LinkedIn** | 40% | **60%** | Job-title / company / industry filters still produce real precision because LinkedIn's identity data is high-quality. Creative makes the click; firmographics make the *right person* see it. |
| **TikTok** | **70%** | 30% | Algorithm is closer to Meta's model - broad targeting + native-feeling creative wins. Some audience interests help but creative dominates. |
| **Twitter/X** | 50% | 50% | Interest + follower targeting still meaningful, but creative differentiation is high-leverage given lower competition. |

These ratios are directional, not precise. Test in your actual account.

### Applying audience knowledge to creative

Once you've gathered audience identifiers, here's how to put each kind into the creative:

- **Demographic identifiers** (age, location, occupation) → embed as identity-trigger keywords in headlines (see [the one-keyword hack](meta-andromeda-playbook.md#the-one-keyword-hack-identity-trigger-keywords))
- **Pain points + fears** → headline + first line of body copy (Sabri Suby's framing: "the verbatim words your customers use about the problem")
- **Hopes / desired outcomes** → transformation copy + CTAs
- **Objections + "why they didn't buy last time"** → objection-handling retargeting ads (see the 4-component retargeting framework below)
- **Their language / vocabulary** → the entire copy voice - never use industry jargon they don't
- **Existing customer base** → still feed it as a source for similar people (see Key Concepts below)
- **Niche / segment they identify with** → identity-trigger keywords in headline ("for dentists" / "for B2B founders" / "for parents of toddlers")

### Key Concepts (still apply)

- **People like your customers**: Base it on best customers (by LTV), not all customers. Meta and TikTok call it lookalike audiences. On LinkedIn it is a predictive audience, and on Google a signal for optimized targeting: both removed the old kind (see [audience-targeting.md](audience-targeting.md)).
- **Retargeting**: Segment by funnel stage (visitors vs. cart abandoners). See Retarget with different offers below and the 4-component retargeting framework below for the modern playbook.
- **Exclusions**: Exclude existing customers and recent converters - showing ads to people who already bought wastes spend.

### Common failure mode

Trying to make up for weak creative with hyper-precise targeting. If your creative is generic but you stack 12 interests + 3 demographic filters + a custom audience, what you've built is a small audience that all see a bad ad. Better: gather the same audience identifiers, write 5 creative variants that each speak to a different segment, target broadly, let the algorithm match each creative to the right segment.

**For detailed targeting strategies by platform**: See [references/audience-targeting.md](audience-targeting.md)

---

## Creative Best Practices

### Image Ads
- Clear product screenshots showing UI
- Before/after comparisons
- Stats and numbers as focal point
- Human faces (real, not stock)
- Bold, readable text overlay (Meta removed its 20% text limit in September 2020; keep text short enough to read at a glance)

### Video Ads Structure (15-30 sec)
1. Hook (0-3 sec): Pattern interrupt, question, or bold statement
2. Problem (3-8 sec): Relatable pain point
3. Solution (8-20 sec): Show product/benefit
4. CTA (20-30 sec): Clear next step

**Production tips:**
- Captions always (feed video usually autoplays muted)
- Vertical for Stories/Reels, square for feed
- Native feel outperforms polished
- First 3 seconds determine if they watch

### Creative Testing Hierarchy
1. Concept/angle (biggest impact)
2. Hook/headline
3. Visual style
4. Body copy
5. CTA

---

## Campaign Optimization

For hard kill/keep/scale thresholds, use the platform playbooks (the table "Which File for Which Question" in `SKILL.md`): the kill rules and breakeven CPL/CPC math live in [b2b-paid-playbook.md](b2b-paid-playbook.md), and Meta's full decision tree lives in [meta-decision-system.md](meta-decision-system.md).

### Key Metrics by Objective

| Objective | Primary Metrics |
|-----------|-----------------|
| Awareness | CPM, Reach, Video view rate |
| Consideration | CTR, CPC, Time on site |
| Conversion | CPA, ROAS, Conversion rate |

### Optimization Levers

**If CPA is too high:**
1. Check landing page (is the problem post-click?)
2. Tighten audience targeting
3. Test new creative angles
4. Improve ad relevance/quality score
5. Adjust bid strategy

**If CTR is low:**
- Creative isn't resonating → test new hooks/angles
- Audience mismatch → refine targeting
- Ad fatigue → refresh creative

**If CPM is high:**
- Audience too narrow → expand targeting
- High competition → try different placements
- Low relevance score → improve creative fit

### Bid Strategy Progression
1. Start with manual or cost caps
2. Gather conversion data (50+ conversions)
3. Switch to automated with targets based on historical data
4. Monitor and adjust targets based on results

---

## Retargeting Strategies

### Funnel-Based Approach

| Funnel Stage | Audience | Message | Goal |
|--------------|----------|---------|------|
| Top | Blog readers, video viewers | Educational, social proof | Move to consideration |
| Middle | Pricing/feature page visitors | Case studies, demos | Move to decision |
| Bottom | Cart abandoners, trial users | Urgency, objection handling | Convert |

### Retargeting Windows

| Stage | Window | Frequency Cap |
|-------|--------|---------------|
| Hot (cart/trial) | 1-7 days | Higher OK |
| Warm (key pages) | 7-30 days | 3-5x/week |
| Cold (any visit) | 30-90 days | 1-2x/week |

### Exclusions to Set Up
- Existing customers (unless upsell) and recent converters (7-14 day window)
- Bounced visitors (<10 sec)
- Irrelevant pages (careers, support)

### Retarget with DIFFERENT offers (not the same one)

The conventional retargeting playbook re-shows the same product/offer to people who didn't buy. The Sabri Suby principle: **the #1 reason someone didn't buy is the offer wasn't right for them.** Re-showing the same thing harder doesn't help.

Instead, retarget with **different** products, services, or offers from your catalog:
- Visitor clicked on protein powder, didn't buy → retarget with creatine (totally different category)
- Visitor downloaded a lead magnet, didn't book a call → retarget with a different lead magnet on a related topic
- Visitor viewed pricing, didn't sign up → retarget with a free audit or assessment instead

The lift from this is often dramatic - a 2-3 ROAS audience on the original offer can hit 6+ ROAS on a different offer.

### The 4-component retargeting framework

Build out your retargeting layer with these 4 ad types running simultaneously:

1. **Objection-handling ad**: directly addresses the most common reasons people didn't buy. To find these, **outbound call every lead** who didn't convert and ask why. The verbatim objections become the headline of this ad.
2. **Proof testimonial carousel**: multi-image/multi-slide carousel of testimonials and proof that supports the claims of your original ad
3. **Other-offers CBO**: your other best-performing ads for other products/services in one CBO, retargeted to the same audience
4. **Value-first audit/assessment ad**: wraps your call in a free piece of value. Whether they buy or not, they leave with something useful. Lowers the friction to engage.

These four together, retargeting the same audience that didn't convert from the top-of-funnel ad, dramatically lift the ROAS of the entire funnel.

---

## Landing Page Alignment (the headline-mirror trick)

An ad makes a promise, and the page has to go on with it. Give the page at least as much work as the ad.

### Headline mirroring

Ad headlines can help identify promising language for a landing page. More impressions do not automatically produce a reliable landing-page conversion estimate: repeated impressions are not independent users, clicks are a different outcome from purchases, and optimized ad delivery can expose variants to different audiences.

The play:

Use Meta to screen headlines fast, then prove the winner on the page:

1. Screen a manageable set of headline hypotheses with enough traffic for each. Compare CTR alongside qualified conversions, cost, and sample sizes; a high-CTR headline can attract visitors who do not buy.
2. Treat the apparent winner as a candidate. Ordinary ad variations with optimized delivery are exploratory; use an appropriate randomized ad experiment for a causal ad comparison. Account for multiple comparisons when screening many variants.
3. Mirror the candidate's promise in a truthful landing-page variant, then run a fresh randomized landing-page test against the unchanged landing page. Keep incoming ads and traffic allocation consistent across page variants; predefine the primary conversion metric, guardrails, sample size, and stopping rule (see `ab-testing`).
4. Report the observed effect and uncertainty. There is no guaranteed minimum conversion lift; keep the original page when evidence does not justify replacing it.

Message continuity is a useful hypothesis, but an ad result does not establish the effect of changing the page. Confirm it with new visitors rather than reusing the screening result as proof.

References: [Meta's About A/B Testing](https://www.facebook.com/business/help/1738164643098669) explains randomized, comparable exposure for ad tests. For page-test design and stopping rules, see the ab-testing skill.

### Three split tests minimum at all times

A standing discipline: **at any given moment, you should have at least 3 split tests running** somewhere in your funnel - ad creative, landing page, offer, or post-conversion flow. If you don't, you've capped your improvement curve.

## Reporting & Analysis

### Weekly Operating Check
Check in a fixed order, because a cause higher up explains symptoms lower down: **spend → traffic → conversions → creative → landing page → tracking**. Split brand from non-brand (see below) and check change history against every movement.

End every check in exactly one call:
- **HOLD**: change nothing; normal variance, small sample, learning phase, or lag
- **FIX**: a named problem with a known fix
- **TEST**: a hypothesis worth money, with a metric and a stopping rule
- **INVESTIGATE**: the data can't be trusted yet (this overrides the other three)

Close the week with a one-minute stakeholder readout: results vs target (green/amber/red), top movers with cause and confidence, and next week's calls. Full check, inputs, and readout format: [operating-check.md](operating-check.md).

### Attribution Considerations
- Platform attribution is inflated
- Use UTM parameters consistently
- Compare platform data to GA4
- Look at blended CAC, not just platform CPA

### Brand vs. non-brand (measure them separately)

Wherever people can search your name - Google Ads especially, but any channel with branded demand - split brand from non-brand *before* you evaluate or optimize anything. A branded query is demand that already exists; someone typing your name is harvesting it, not incremental performance the campaign created. So a cheap brand CPA / high brand ROAS is a readout of your existing awareness, not of media efficiency.

- **Report blended, optimize on non-brand.** Blended ROAS/CAC at the business level is the right *top-line health* number - it's the true efficiency of the whole account, and in considered / B2B purchases where touchpoints assist each other, blended is the honest view of the journey. But the metric you set targets, bids, and budgets against is **non-brand ROAS**, with brand stripped out.
- **Why the split matters:** optimize against a blended number and brand's cheap conversions inflate it - you set non-brand targets too loosely, and non-brand inefficiency hides behind brand. Non-brand ROAS is the lever you can actually move; brand largely tracks demand you already own.
- **Never report a low brand CPA as a win.** It only signals performance if you're explicitly measuring incrementality (e.g. a brand-campaign holdout test). Absent that, a "great" brand CPA just means people already knew you.

### Scaling discipline (net cash > ROAS percentage)

The most common scaling failure: a business at a 40 ROAS spending $5k/month, refusing to scale because "if I spend more, my ROAS will drop." This is the wrong frame.

**Net cash flow > ROAS percentage at the business level:**
- ROAS dropping from 10 → 5 sounds bad
- But if spend goes from $10k → $100k, you net dramatically more total profit
- Judge scaling headroom on **blended ROAS at the business level**, not per-ad-set ROAS - but optimize against **non-brand ROAS** (see Brand vs. non-brand above), so cheap brand traffic doesn't flatter the math
- Even better: optimize **net free cash flow**, not ROAS at all

**Find your break-even ROAS:**
1. Calculate the absolute maximum you can pay to acquire a customer and still be profitable (factoring LTV)
2. That's your break-even ROAS / CPA ceiling
3. **Scale until you approach that ceiling**, not until your ad-account ROAS drops below an arbitrary preference

**The 3-hour founder review:**
- Block out **3 hours per month** in the calendar to physically review the numbers yourself
- Not what your data analyst says. Not what your media buyer says. You, going through the actual data
- The confidence this generates is irreplaceable - and confidence is what lets you scale with conviction
- "Data gives you confidence. Confidence gives you speed."

**Outbound-call your leads who didn't convert:**
- Every lead that downloaded a lead magnet or hit your funnel but didn't buy gets a call
- Ask why they didn't book, what was confusing, what the actual blocker was
- These verbatim answers become objection-handling ads (see Retargeting section)
- Massive insight-to-creative loop that most advertisers skip

---

## Platform Setup

Before launching campaigns, ensure proper tracking and account setup.

**For complete setup checklists by platform**: See [references/platform-setup-checklists.md](platform-setup-checklists.md). For conversion pixel installation and event setup, see the **conversion-tracking** skill.

### Universal Pre-Launch Checklist
- [ ] Conversion tracking tested with real conversion
- [ ] Landing page loads fast (<3 sec)
- [ ] Landing page mobile-friendly
- [ ] UTM parameters working
- [ ] Budget set correctly
- [ ] Targeting matches intended audience

---
