# Hacker News (Show HN)

Notes from March 2026. The rules and forms change, so the live page wins. How the ranking works and how many visitors come is what founders reported, and nobody outside can check it: plan with it, and never quote it as a fact or promise it.

## Quick Facts
| Metric | Value |
|--------|-------|
| URL | news.ycombinator.com |
| Monthly visits | ~15-20M |
| Backlink | High authority (DR 90+) |
| Cost | Free |
| Cadence | Anytime |
| Best timing | Sunday 12:00 UTC (best breakout rate: 11.75%) |
| Front page traffic | 10,000-30,000 visitors in 24 hours |

## Submission Requirements
- Title starting with "Show HN:" (factual, no marketing language, no caps/exclamation)
- Link to live, try-able product (not a signup page or landing page)
- First comment posted immediately after submission (your actual pitch), written by you
- You must be the creator and present to discuss

## How to Submit
1. Have an active HN account with genuine comment history
2. Go to news.ycombinator.com/submit
3. Title: `Show HN: [Product Name] - [what it does in plain English]`
4. Link to live demo (no signup required to try)
5. Immediately post your first comment (technical details, backstory, limitations)

## Ranking Algorithm
```
Score = (P-1)^0.8 / ((T+2)^1.8) * penalty_factor
```
- Time decays faster than votes accumulate
- Show HN posts carry built-in 0.4 penalty (need ~2x upvotes vs regular posts)
- **Controversy penalty at 40+ comments:** If comments > upvotes, penalty = (votes/comments)^2 or ^3. Can drop #1 to invisible in minutes.
- Domain penalties on popular sites (medium.com, github.com, youtube.com)

## Title Formulas That Work
- `Show HN: [Name] - [plain description]` (most reliable)
- `Show HN: I built [product] to [solve problem]` (personal, higher engagement)
- No uppercase emphasis, no exclamation points, no superlatives (fastest, best, revolutionary)

## First Comment: Questions for the Owner

The owner writes the title, the post and every comment alone. The [guidelines](https://news.ycombinator.com/newsguidelines.html) say it twice: "Please don't put generated text in HN posts. Write your text yourself", and for comments "Don't post generated text or AI-edited text" (read 2027-01-01). So an agent hands over no draft, corrects no sentence, and writes no answers for the day either. It collects the facts, asks these, and the owner answers in the box at Hacker News, one or two sentences each:

1. Who are you, and how long have you worked on it?
2. What does it do, in one sentence to a colleague?
3. What was the problem, and why is it harder than it looks?
4. How is it built? Which decision would surprise another developer?
5. What does it do differently, in technical terms?
6. What does not work yet, and what comes next?
7. What would you like to hear from them?

Useful to put beside it: versions, measured numbers with how they were measured, links to the code and the docs, and the hard questions that are likely to come.

## What the Audience Expects
- **Deeply technical.** They spot outdated libraries, reinvented wheels, fake benchmarks.
- **Cynical but fair.** "Why didn't you just use rsync?" is a compliment disguised as a challenge.
- **Transparency over polish.** Honest limitations > marketing claims.
- **Try-able demos.** No signup gate. No email wall. Let them use it immediately.
- **Transparent pricing.** "Contact for pricing" triggers negative comments.

## Hard Rules / Gotchas
- **Voting ring detection catches 5-6 coordinated votes.** Even linking to HN from a private Facebook group gets detected via referral patterns.
- Never ask anyone to upvote. Period.
- Don't coordinate friends to post supportive comments (community smells astroturfing).
- Account that only posts own content gets flagged as promotional.
- Reposting: a small number of times is fine when the story got no significant attention in the last year or so. Otherwise it is buried as a duplicate. Do not delete it and post it again. [Their FAQ](https://news.ycombinator.com/newsfaq.html) (read 2027-01-01).
- Generated or AI-edited text is banned in posts and comments, see above. `mktg community check <file> --to hn --json` looks at what the owner wrote. With `--ai-written` it fails: use that whenever an agent wrote any of it.

## The Second-Chance Pool
If your post doesn't gain traction but is genuinely good:
- Email hn@ycombinator.com requesting consideration
- Moderator may add to second-chance pool (quality posts get resurfaced)
- Documented success: KTool got 30 upvotes first try, emailed, reposted to 13 hours on front page, 11K visitors, 300+ signups

## Post-Launch
- Secondary sources add 30-100% more traffic over 3-7 days (Hacker Newsletter, RSS, Reddit cross-posts)
- Front page generates 150+ new backlinks
- 58-68% of HN users block analytics (actual traffic is 1.5-2x what GA reports)

## Infrastructure Checklist
- [ ] Caching configured on all major routes
- [ ] CDN enabled for static assets
- [ ] Homepage handles 300+ concurrent users
- [ ] Server response time < 200ms under load
- [ ] Images optimized (next-gen formats)
- [ ] Monitoring and error tracking active
- [ ] Know your hosting bandwidth limits

## Launch Checklist
- [ ] Title is factual, no marketing, starts with "Show HN:"
- [ ] First comment written by the owner, without AI, and ready to paste immediately
- [ ] Live demo works without signup
- [ ] Pricing page is transparent
- [ ] 4+ hours blocked for comment engagement
- [ ] Checked /newest before posting (less competition = more discovery time)
- [ ] Targeting Sunday ~12:00 UTC or weekday 11:00-14:00 UTC
