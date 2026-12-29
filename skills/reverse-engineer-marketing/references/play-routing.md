# Play Routing

Every play in a teardown names the skill that runs it and, for repeat work, the loop that keeps it going. Use this table to route each one. Write the play's prompt so it starts with that skill and passes along the teardown's specifics (the formula, the page family, the evidence link).

## Contents
- Routing table
- Writing the prompt
- Example

---

## Routing Table

| What the teardown found | Skill that runs it | Loop that keeps it going (marketing-loops) |
|---|---|---|
| A page family carrying non-brand traffic (templates, integrations, use cases, locations) | **seo-content** (Multi-Page SEO Roadmap Mode for many pages, single-page mode for the first few) | The programmatic-SEO quality loop |
| Comparison or alternative pages ranking | **seo-content** (Comparison Mode) | The keyword-gap loop |
| Glossary, guides, or a blog driving traffic | **seo-content** (Keyword Research Mode), then **direct-response-copy** | The content-calendar refill loop |
| Named and cited first in AI answers | **ai-seo** | The AI-answer check loop |
| Links from many domains to one asset | **off-page-seo** | The backlink-prospecting loop |
| A free tool or calculator earning traffic | **free-tool-strategy** | (none; one-off build) |
| Long-running ads on a network | **ads** for structure, **creative** for creative | The daily-creative-drop loop, the ad-fatigue loop |
| Founder posts with numbers driving reach | **social-campaign** (Atomize Mode) | The content-repurposing loop |
| A content format or formula winning on a channel | **social-campaign** (short-form scripts and posts), **video-content** for production | The niche-outlier loop |
| Creators teaching the product | **startup-launcher** (borrowed channels) | The creator-scouting loop |
| A launch, launch week, or Product Hunt spike | **startup-launcher** | The launch-reaction loop |
| Press or podcast runs | **startup-launcher** (borrowed channels) | The newsjacking loop |
| Community threads driving signups | **audience-research** (which communities), **social-campaign** (the posts) | The community-engagement loop |
| A "made with" badge or shared output loop | **referral-program** (loop design), **conversion-flow-cro** (the landing step) | The referral-nudge loop |
| An affiliate or referral program | **referral-program** | The referral-nudge loop |
| Directory and marketplace listings | **startup-launcher** | The directory-submission loop |
| Fast first result, light sign-up | **conversion-flow-cro** | The onboarding drop-off loop |
| A pricing or packaging change that lined up with growth | **pricing-strategy** | The pricing-page-experiment loop |
| A trial or credit model that converts | **conversion-flow-cro** | The trial-conversion loop |
| Partner or integration listings | **startup-launcher** (borrowed channels) | The partner-pipeline loop |
| Lifecycle email or in-app nudges | **email-sequences** | The lifecycle-email-refresh loop |
| A lead magnet or gated asset | **lead-magnet** | The lead-capture-asset loop |
| Outbound to a defined account list | **lead-generation**, **direct-response-copy** | The signal-sweep loop |
| An onboarding email sequence that converts (stage 3) | **email-sequences** | The lifecycle-email-refresh loop |
| Save offers in the cancel flow (stage 3) | **churn-prevention** | The churn-signal loop |
| A complaint theme in their reviews that the user solves | **seo-content** (alternative page), **positioning-angles** (positioning) | The keyword-gap loop |
| Price pain after their price rise | **pricing-strategy** (switching offer) | (none; one-off offer) |
| Objections their customers raise in reviews and switching posts | **audience-research** (each objection, and your answer to it) | (none; refresh with Watch mode) |
| A fast, well-run sales process (stage 3) | None shipped: give the owner the steps you observed | (none; one-off build) |
| A positioning shift that came before growth (stage 5) | **positioning-angles** for positioning, **direct-response-copy** for the homepage | The claim-drift loop |
| Newsletter, podcast, or YouTube sponsorships (stage 5) | **startup-launcher** (borrowed channels) | The creator-scouting loop |
| Coupon or lifetime-deal distribution (stage 5) | **pricing-strategy** | (none; one-off test) |
| Events, virtual events, or conference sponsorships (stage 5) | None shipped: plan it with **cmo** (`rules/marketing-brief.md`) | (none; per event) |
| A review campaign (stage 5 review spike) | **startup-launcher** (G2 and Capterra guides) | The review-site-management loop |
| A marketplace or integration listing (stage 5) | **startup-launcher** | The partner-pipeline loop |
| An order bump, upsell, or downsell sequence (Funnel Hack) | **pricing-strategy**, **page-cro** | The pricing-page-experiment loop |
| An abandoned-cart or abandoned-opt-in flow (Funnel Hack) | **email-sequences** (email only; no SMS skill ships) | The lifecycle-email-refresh loop |
| A quiz or webinar funnel (Funnel Hack) | **lead-magnet** | The lead-capture-asset loop |
| Conquesting ads on competitor names (Funnel Hack) | **ads**, **seo-content** (Comparison Mode) | The paid-search query-mining loop |
| An industry-specific play from an industry pack | The skill the pack names | The loop the pack's play needs, if any |

Every play also needs its metric tracked. If the user can't measure it today, add a **conversion-tracking** step to the prompt.

Some plays don't transfer. A play that depended on the target's funding, audience, or founder fame goes in plays to skip, with the reason.

## Writing the Prompt

A good prompt gives the skill everything it would otherwise ask for:

1. **The skill:** "Use the seo-content skill."
2. **The evidence:** what the target did and the link.
3. **The user's version:** the specific asset, scaled to the user's stage.
4. **The formula or house style** from stage 6, if it's a content play.
5. **The metric** and when to check it.

## Example

> Use the seo-content skill. Acme's `/templates/*` family (480 pages, observed in their sitemap, 2026-10-30) carried about 41% of their non-brand search traffic, and it existed four months before their growth inflection. We have 12 template pages. Plan a template page family for our invoicing product: the template types our customers search for, the page structure, the data each page needs, and internal links from our pricing and features pages. Start with the 20 highest-volume template keywords. Track impressions for `/templates/` in Search Console weekly, and check at 60 days.
