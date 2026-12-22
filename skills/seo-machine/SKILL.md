---
name: seo-machine
description: "Run a multi-phase, resumable organic-traffic engine that plans and ships a batch roadmap of landing pages (use-cases, playbooks, /for/ pages, roundups) with persistent state. Answers: what order should pages ship to compound traffic fastest? For a single article, see seo-content. For technical fixes, see seo-audit."
category: seo
tier: nice-to-have
reads:
  - brand/keyword-plan.md
  - brand/positioning.md
  - brand/competitors.md
  - brand/audience.md
  - brand/stack.md
writes:
  - docs/seo-machine.md
  - .seo/brand.md
  - .seo/link-inventory.md
  - .seo/config.json
triggers:
  - seo machine
  - build organic traffic
  - rank in google
  - seo roadmap
  - batch of alternatives pages
  - batch of pages
  - pages roadmap
  - we need traffic
---

# SEO Machine

End-to-end engine for building organic search traffic. Ships dozens of programmatic landing pages — alternatives, comparisons, use-cases, playbooks — backed by real keyword research, with a persistent roadmap the user resumes across sessions.

Conversion-first (alternatives + comparisons before blogs). Publish-early (a thin page indexed today beats a perfect page indexed in three weeks). Stack-native (writes into the user's framework — Next.js, Astro, Rails+Inertia, or a portable markdown fallback).

## Two modes, auto-detected

| Mode | When | What it produces |
|---|---|---|
| **Initialize** | `docs/seo-machine.md` does not exist | Stack detection → brand context → keyword research → tech audit → roadmap + link inventory |
| **Resume** | `docs/seo-machine.md` exists | Reads the tracker, picks the next pending phase (or one the user names), executes end-to-end through the quality gates |

Detection rule on every invocation: check `docs/seo-machine.md` at repo root (or the path recorded in `.seo/config.json`). No file → Initialize. File exists → Resume. The user does not need to remember which mode they're in.

## Publishing Order (the load-bearing decision rule)

The roadmap orders patterns by **conversion intent first, traffic intent second**. This is the single most important decision the skill makes — it's why the alternatives + comparison pages ship before the playbooks + blog posts.

| Order | Pattern | Why | Cost |
|---|---|---|---|
| 1 | `/alternatives/[competitor]` (Pattern A) | Highest conversion intent — the reader is already in market | ~4 hours per page |
| 2 | `/compare/[a]-vs-[b]` (Pattern D) | Be the third option in any two-vendor comparison | ~3 hours per page |
| 3 | `/for/[use-case]` and `/for/[audience]` (Pattern B/C) | JTBD without competitor name in query — high TP/volume ratio | ~4-5 hours per page |
| 4 | `/playbooks/[topic]` (Pattern E) | Authority + AI-citation surface area + inbound link draw | ~2-3 days per page |
| 5 | `/blog/...` (out of scope here) | Lowest conversion intent; defer until ~10 indexed pages exist | — |

**Why this order matters:** alternatives pages convert 5–20× blog posts at 1/10 the search volume. Shipping one alternatives page is worth ten generic blog posts on the same topic. The roadmap should reflect this — Phase 0 (tech audit) → Phases 1–N (alternatives, then comparisons, then use-cases) → late phases (playbooks) → never (blogs, unless explicitly requested by the user).

Striking-distance boosts (pages already ranking pos 5–20 in GSC) jump the queue when they exist — fastest wins per hour of work.

---

## On Activation

1. Load brand context where present: `brand/keyword-plan.md`, `positioning.md`, `competitors.md`, `audience.md`, `stack.md`. Missing files are fine.
2. Surface what loaded:

## Backend Selection

Validate KD/competition with OpenSEO `get_keyword_metrics` / `get_serp_results` before generating pages; consume `openseo` / `brand/keyword-plan.md` cluster outputs when present. Qualitative research uses Exa-stack (or manual) per the shared ordered resolver; record `research_backend` in `.seo/config.json`. Full contract: `skills/openseo/references/backend-contract.md`.

```
Brand context loaded:
├── Keyword Plan    ✓/✗  (seeds the roadmap; ✗ → generate during Initialize)
├── Positioning     ✓/✗  (drives /compare and /alternatives angles)
├── Competitors     ✓/✗  (target list for /alternatives pages)
├── Audience        ✓/✗  (intent buckets for /for/<persona> pages)
└── Stack           ✓/✗  (selects references/stacks/<framework>.md)
```

Progressive enhancement: with zero brand files the skill still works — it derives signal from the repo during Initialize Step 2. With full brand context it skips re-discovery and goes straight to research + roadmap.

Exa recipes: `references/exa-recipes.md` + `references/api-stack-recipes.md`. Manual fallback: `references/manual-research.md`. Ahrefs is an optional paid overlay only (see Exa recipes appendix).

---

## Hard prerequisites

| # | Check | Failure mode |
|---|---|---|
| 1 | `git rev-parse --is-inside-work-tree` succeeds | Stop. Tell the user this skill writes a persistent roadmap; initialize git or run from a repo. |
| 2 | A stack is detectable — one of `package.json`, `Gemfile`, `composer.json`, `requirements.txt`, `astro.config.*`, `next.config.*`, `nuxt.config.*`, `gatsby-config.*`, `_config.yml`, `config.toml`, `pyproject.toml` | Ask the user what stack they're on before continuing. |
| 3 | Research backend resolved (`skills/openseo/references/backend-contract.md`) | Never refuse to run — fall through to manual mode. |

---

## Initialize mode

Goal: end the run with a written `docs/seo-machine.md` containing keyword research, a phase tracker grouped by pattern, and technical-audit findings — plus `.seo/brand.md` and `.seo/link-inventory.md`.

### Step 1 — Detect stack + frontend convention

Read `references/stacks/detection.md`. Identify framework family, routing convention (file-based vs controller-based), component language, and existing marketing pages (`git ls-files | grep -iE 'marketing|landing|pages/(home|about|pricing)'`). Resolve ambiguity with `AskUserQuestion`. Persist to `.seo/config.json`.

### Step 2 — Detect brand + product context

Read every signal first, propose `.seo/brand.md`, then ask only about gaps. Signals: `CLAUDE.md`, `README.md`, `package.json` / `Gemfile.lock`, `tailwind.config.*` or design-token CSS, `app/views/marketing/*` or `pages/index.*`, `pricing` page.

If `brand/voice-profile.md` and `brand/positioning.md` already exist (mktg-native project), read them and skip 80% of the questions — those files already say who the buyer is and what the brand sounds like.

Otherwise use a single `AskUserQuestion` (3–4 questions max) to fill gaps. Required to know:

- **Product one-liner** (≤20 words)
- **Primary persona** (e.g. "B2B SaaS founder", "indie agency owner")
- **3–7 direct competitors** by name
- **Brand voice tags** (e.g. "honest, technical, no-jargon")
- **Free tier?** (drives the "is [brand] free" keyword strategy)
- **Anti-positioning** — what the product does NOT do (used in honest comparison sections)

Write to `.seo/brand.md` using `assets/brand-template.md` as the skeleton.

### Step 3 — Keyword research (Exa-native stack)

Follow `references/exa-recipes.md` — 7 Exa-native recipes that replace the Ahrefs cookbook:

| Recipe | Purpose | Primary API |
|---|---|---|
| A. Domain baseline | DR estimate from indexed-page count + brand mentions + GitHub stars (OSS) | Exa `company_research_exa` + `web_search_advanced_exa` + `gh` |
| B. Competitor reverse-lookup | What competitors rank for | Exa `web_search_advanced_exa` `site:<competitor>` + AI summary |
| C. Use-case sweep | `/for/` and `/playbooks/` topic discovery | Exa `deep_search_exa` + OpenSEO / web search + 30-day community Exa pass |
| D. Comparison volume | Validate demand for `/compare/[a]-vs-[b]` before writing | OpenSEO `get_keyword_metrics` / Exa `web_search_advanced_exa` + web search |
| E. SERP saturation | Replaces Ahrefs KD with SERP-composition-derived signal | Exa search + per-result `company_research_exa` |
| F. Backlink prospecting | Referring-domain proxy via Exa | Exa search + DR proxy (see `off-page-seo` skill) |
| G. Content gap | Their indexed keywords − ours, ranked by DR-cap fit | Recipes B + own-site Exa lookup |

Then pull cross-API compound recipes from `references/api-stack-recipes.md` for moves Ahrefs alone can't do: pain-point cluster discovery, OSS competitor teardown (`gh`), outreach prospect discovery, and newcomer surveillance.

When Exa is unavailable, fall back to `references/manual-research.md` (paste-from-UI workflow). When the user has paid Ahrefs, layer it on top per the appendix in `exa-recipes.md` — don't replace.

Cache the raw output to `.seo/keyword-research.json`. Curate the decision-ready summary into the **Keyword Research Appendix** section of `docs/seo-machine.md`.

### Step 4 — Technical foundations audit

Run `scripts/tech_audit.py` (sitemap, robots, meta-tag uniqueness, schema). Whatever it finds becomes **Phase 0** in the roadmap. Day-0 crawl shapes Google's understanding of the site for months — retroactive fixes are harder.

### Step 5 — Generate the roadmap

Fill `assets/roadmap-template.md` with:

- **Site facts** (domain, DR, stack, brand colors, fonts) from steps 1–2
- **Reference data** — paths to controllers / page files this skill will edit
- **Keyword Research Appendix** — curated, grouped by pattern
- **Phase Status Tracker** — auto-populated:
  - Phase 0: technical foundations fixes
  - Phase 1+: one row per page candidate
  - Group by pattern. Within a pattern, order by `traffic_potential` desc → `volume` desc → `KD` asc
  - Striking-distance boosts near the front (fastest wins on existing sites)
  - Off-page checklist (directories + outreach) tail-end, one phase per category

Write to the configured path (default `docs/seo-machine.md`). Print the path back and recommend a human review pass before Phase 0.

### Step 6 — Generate `.seo/link-inventory.md`

Every phase reads this file to pick internal links. Use `assets/link-inventory-template.md`. Pre-populate from existing routes (features, tools, pricing, blog posts). Each phase appends to it as new pages ship.

### Step 7 — Hand off

```
✓ Initialize complete

  Roadmap:        docs/seo-machine.md
  Brand context:  .seo/brand.md
  Keyword cache:  .seo/keyword-research.json
  Link inventory: .seo/link-inventory.md
  Config:         .seo/config.json

Next: review docs/seo-machine.md, then run me again to execute Phase 0.
```

Do not auto-execute Phase 0. Pattern priorities and competitor lists are decisions worth a human pass.

---

## Resume Mode, File Map & Outputs

Full step-by-step Resume mode execution, workspace directory/file map, and deliverable specs live in [references/resume-and-file-map.md](references/resume-and-file-map.md). Load it when resuming an existing SEO machine state or checking file paths.

## Interactive principles

| Rule | Why |
|---|---|
| Ask before you guess on positioning calls | The user's gut on which competitor or use-case to ship next often beats the data |
| Show the numbers, not the conclusion | "vol 400, KD 12, TP 1,800" builds more trust than "the data is good" |
| Be honest about what won't work | KD 80 at DR 8 = doomed. Say so, offer the closest winnable alternative |
| One-sentence theory max per phase | The user doesn't need a recap of SEO theory every run |
| Surface tradeoffs, not opinions | "5 thin alternatives or 2 deep ones first?" — state the tradeoff, ask |

---

## Adjacent skills (route here vs there)

| Skill | When | When NOT |
|---|---|---|
| `seo-audit` | One-off diagnostic on an existing site | Forward execution — use this skill |
| `seo-content` | Writing a single rankable article | A whole sprint — use this skill |
| `competitor-alternatives` | One `/alternatives/<x>` page, ad-hoc | Pattern A as part of a sprint — use this skill |
| `keyword-research` | Producing `brand/keyword-plan.md` | This skill consumes that artifact — chain them |
| `ai-seo` | LLM-citation optimization for a few pages | Run after this skill ships ~10 indexed pages |

---

## Anti-patterns

| Don't | Why |
|---|---|
| Target head terms when DR is low | "Social media management tool" at DR 8 is wasted work. KD ≤ DR+10 while DR is low. |
| Ship pages with no inbound internal links | A new page nobody links to is an island. ≥2 inbound links from existing pages, same phase. |
| Ship `/alternatives` pages without an "honesty" section | Three honest tradeoffs (where the competitor wins) is non-negotiable. Brand signal AND Google quality signal. |
| Skip schema markup | FAQPage JSON-LD describes the visible FAQ (Google retired FAQ rich results in May 2026, so it is hygiene, not a snippet play). Article for playbooks. SoftwareApplication for homepage + use-case. Quality gate fails without them. |
| Auto-commit | Always show diff summary; let the user commit (local conventions, hooks, branch naming). |
| Restart Initialize when partial state exists | If `.seo/config.json` exists without the roadmap, prompt before wiping — they may have aborted mid-run. |

---

## /cmo integration

`/cmo` routes here under **Playbook #9 — SEO Authority Build, Path B (programmatic sprint)**. On a cold project /cmo first spawns `mktg-brand-researcher`, `mktg-audience-researcher`, `mktg-competitive-scanner` in parallel (foundation), runs `keyword-research` to populate `brand/keyword-plan.md`, then hands off here. After every phase, /cmo spawns `mktg-content-reviewer` + `mktg-seo-analyst` in one message to score the page batch before the user commits.

See `skills/cmo/rules/playbooks.md` and `skills/cmo/rules/sub-agents.md` for the full handoff contract.
