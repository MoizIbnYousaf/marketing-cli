# Workflow: Create a New Marketing Skill

Step-by-step procedure for adding a new skill to the mktg playbook.

## Prerequisites

- Access to the `mktg` repository
- Understanding of what marketing capability to add
- Checked that no existing skill covers this capability

---

## Step 1: Name the Skill

Choose a kebab-case name that clearly describes the capability:

- **Good:** `webinar-funnel`, `podcast-marketing`, `influencer-outreach`
- **Bad:** `marketing-stuff`, `new-thing`, `v2-content`

Rules:
- Lowercase kebab-case only
- 1-3 words (max 4 if needed for clarity)
- Must not conflict with existing skill names in `skills-manifest.json`
- Name = directory name = frontmatter `name` field (all must match)

---

## Step 2: Define Triggers

Write 5-8 natural phrases a user or agent would say to invoke this skill:

```yaml
triggers:
  - "exact phrase someone would say"
  - "another trigger phrase"
  - "skill-name"  # always include the name itself
```

Guidelines:
- Include the skill name as a trigger
- Use natural language, not commands
- Cover different ways to ask for the same thing
- Avoid triggers that overlap with existing skills (check manifest)

---

## Step 3: Identify Reads and Writes

Determine which `brand/` files the skill interacts with:

**Available brand files (10 canonical files):**
| File | Contains |
|------|----------|
| `voice-profile.md` | Brand voice, tone, personality (never `voice.md`) |
| `audience.md` | Buyer personas, segments, archetypes |
| `positioning.md` | Market angles, differentiators, anti-positioning |
| `competitors.md` | Direct/indirect competitors, battlecards |
| `landscape.md` | Ecosystem snapshot, trends, Claims Blacklist (14d freshness) |
| `keyword-plan.md` | SEO keywords, clusters, content briefs |
| `creative-kit.md` | Visual identity, palette, typography (never `visual-style.md`) |
| `stack.md` | Marketing tool stack |
| `assets.md` | Registry of created marketing assets (append-only) |
| `learnings.md` | What worked, what didn't (append-only) |

Rules:
- Only list files the skill actually uses; don't list all 10.
- In `SKILL.md` frontmatter, `reads:` and `writes:` use `brand/<file>.md`; in `skills-manifest.json`, use bare `<file>.md`. Both must match (`bun scripts/check-brand-io.ts`).
- `reads` = files loaded for context (never required, always enhance).
- `writes` = files the skill creates or appends to.
- Most skills read `voice-profile.md` as baseline brand context.

---

## Step 4: Write the SKILL.md

1. Copy the template from `skills/create-skill/templates/marketing-skill.md`
2. Create the directory: `skills/<name>/SKILL.md`
3. Fill in top-level frontmatter fields (keep `name` and `description` at top level; include `reads`/`writes` matching `skills-manifest.json`; only include `allowed-tools` when restricting or declaring specific tools):
   ```yaml
   ---
   name: <name>
   description: "<What it does. Answers: <judgement question>? For <adjacent need>, see <neighbor-skill>.>"
   reads:
     - brand/voice-profile.md
   writes: []
   ---
   ```
   - `description` MUST be `<= 500` chars (aggregate budget across all skills is `<= 24,000` chars).
   - Keep `SKILL.md` as a thin execution spine (`<= 8,000 B` target, hard cap `<= 36 KB`); offload deep tables and specs to `references/`.
   - Use cross-harness wording (never hardcode host-specific argument/skill-directory variables or host-specific paths; say "ask through the host's blocking question tool").
   - Use zero em dashes (U+2014).
4. Write the skill body following the standard structure:
   - Title: `# /<name>: <Short Description>`
   - Opening paragraph (2-3 sentences)
   - Brand memory reference link (`../cmo/rules/brand-memory.md`)
   - On Activation (load brand context, show status, gate check)
   - Phase 0: Gate Check (is this the right skill?)
   - Phases 1-N: Core workflow (3-5 phases)
   - Worked Example (one concrete scenario)
   - Anti-Patterns table
   - YAGNI Principles list
5. Optionally create subdirectories:
   - `templates/`: Reusable output templates
   - `workflows/`: Step-by-step procedures
   - `references/`: Supporting knowledge and examples (bare relative links inside the skill)

---

## Step 5: Register in Manifest

Add an entry to `skills-manifest.json` in the project root:

```json
"<name>": {
  "source": "new",
  "category": "<foundation|strategy|copy-content|distribution|creative|seo|conversion|growth|knowledge>",
  "layer": "<foundation|strategy|execution|distribution|orchestrator>",
  "tier": "<must-have|nice-to-have>",
  "reads": ["voice-profile.md"],
  "writes": [],
  "depends_on": [],
  "triggers": ["trigger1", "trigger2"],
  "review_interval_days": 60
}
```

Field reference:
- `source`: `"new"` for new skills, `"v1"`/`"v2"` for ported skills
- `category`: Functional grouping (see the categories in the manifest)
- `layer`: Where it sits in the marketing stack
- `tier`: Priority level for installation
- `reads`/`writes`: Brand file interactions (bare `<file>.md`; must match `brand/<file>.md` in `SKILL.md`)
- `depends_on`: Skills that should run before this one
- `triggers`: Natural-language routing phrases
- `review_interval_days`: How often to refresh (14/30/60/90)

---

## Step 6: Validate

Run the CLI validator and CI hygiene guards:

```bash
mktg skill validate <name>
bun scripts/check-brand-io.ts
node scripts/check-versions.mjs
node scripts/check-em-dash.mjs
node scripts/derive-counts.cjs --check
mktg update
```

This checks:
- Frontmatter structure is valid (`name` matches directory, `description <= 500` chars)
- `reads:`/`writes:` match between `SKILL.md` (`brand/x.md`) and `skills-manifest.json` (`x.md`)
- Zero em dashes (U+2014) and file size within cap (`<= 36 KB`)
- Triggers don't conflict with existing skills
- Manifest counts and host sync stay in lockstep

---

## Step 7: Test

1. Invoke the skill: `/<name>`
2. Verify On Activation loads brand context progressively (works at L0 without `brand/` files)
3. Walk through each phase with a test scenario
4. Confirm output files stay inside standard directories (`brand/`, `marketing/`, `.mktg/`)
5. Check that chain offers point to valid shipped skills

---

## Checklist

- [ ] Name is kebab-case and unique
- [ ] Directory created at `skills/<name>/`
- [ ] `SKILL.md` has valid frontmatter (`name`, `description <= 500` chars, `reads`/`writes` using `brand/x.md`)
- [ ] `SKILL.md` is a thin spine (`<= 8,000 B` target, hard cap `<= 36 KB`) with depth offloaded to `references/`
- [ ] Cross-harness wording (no host-specific paths or variables) and zero em dashes (U+2014)
- [ ] Description includes judgement-question + neighboring-skill boundary
- [ ] On Activation loads brand context progressively (L0-L4)
- [ ] Gate check routes to correct skill if mismatch
- [ ] 3-5 phases cover the full workflow
- [ ] Worked example demonstrates the skill concretely
- [ ] Anti-patterns table included
- [ ] YAGNI principles listed
- [ ] Entry added to `skills-manifest.json` (bare `x.md` matching `SKILL.md`)
- [ ] Validation and CI guards pass (`mktg skill validate`, `check-brand-io.ts`, `check-versions.mjs`, `check-em-dash.mjs`, `derive-counts.cjs --check`)
