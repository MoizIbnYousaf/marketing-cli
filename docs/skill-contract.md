# mktg Skill Contract

The definitive reference for the mktg skill format. Every skill in the playbook follows this contract.

---

## Directory Structure

```
skills/<skill-name>/
├── SKILL.md              # Required: the skill definition
├── templates/            # Optional: reusable output templates
├── workflows/            # Optional: step-by-step procedures
└── references/           # Optional: supporting knowledge, examples, data
```

- The directory name MUST match the `name` field in SKILL.md frontmatter
- Names are kebab-case, 1-3 words (max 4 if needed)
- Only SKILL.md is required; subdirectories are optional

---

## Frontmatter (Required)

Every SKILL.md begins with YAML frontmatter:

```yaml
---
name: <skill-name>
description: |
  <Multi-line description used for routing. Structure:
  First sentence: what the skill does.
  Second sentence: when to use it.
  Remaining: trigger phrases separated by commas or listed naturally.>
---
```

### Field Reference

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Kebab-case (`^[a-z][a-z0-9-]{0,63}$`), must match directory name; no `anthropic-` or `claude-` prefix |
| `description` | string | Yes | Routing description with trigger phrases (CI budget: at most 500 chars per skill, 24,000 total; `validateSkill` hard limit: 1,024 chars) |
| `allowed-tools` | array | No | Optional tool allowlist (typically `[]` when specified) |
| `category` | string | No | Optional category validated if present (see Manifest Fields) |
| `tier` | string | No | Optional tier (`must-have` or `nice-to-have`; warns otherwise) |
| `reads` / `writes` | string[] | No | Optional brand files (`brand/<file>.md`) checked against `BRAND_FILES` when bare; project paths containing `/` are allowed |

### Description Best Practices

The `description` field is critical: agents use it to decide when to invoke the skill. Write it like you are telling an agent when to use this tool:

```yaml
# Good: specific, includes triggers
description: |
  Create high-quality, SEO-optimized content that ranks AND reads like a human
  wrote it. Use when someone needs a blog post, article, or SEO page. Triggers on
  'SEO content', 'blog post', 'article', 'write a post about', 'rank for'.

# Bad: vague, no triggers
description: |
  Helps with content marketing.
```

---

## Manifest Entry

Every skill must also have an entry in `skills-manifest.json`:

```json
"<skill-name>": {
  "source": "new",
  "category": "<category>",
  "layer": "<layer>",
  "tier": "<tier>",
  "reads": ["<brand-file>.md"],
  "writes": ["<brand-file>.md"],
  "depends_on": ["<skill-name>"],
  "triggers": ["<phrase>"],
  "review_interval_days": 60
}
```

### Manifest Fields

| Field | Values | Description |
|-------|--------|-------------|
| `source` | `new`, `v1`, `v2`, `third-party`, `first-party` | Origin (`new` for skills created from scratch). `SkillSource` allows `first-party`, though no currently shipped skill uses it |
| `category` | `foundation`, `strategy`, `copy-content`, `distribution`, `creative`, `seo`, `conversion`, `growth`, `knowledge` | Functional grouping |
| `layer` | `foundation`, `strategy`, `execution`, `distribution`, `orchestrator` | Stack position |
| `tier` | `must-have`, `nice-to-have` | Installation priority |
| `reads` | string[] | Brand files the skill reads for context |
| `writes` | string[] | Brand files the skill creates or appends to |
| `depends_on` | string[] | Skills that should run before this one |
| `triggers` | string[] | Phrases that invoke this skill (must match SKILL.md) |
| `review_interval_days` | number | Freshness check interval in days (shipped skills use `14`, `30`, `60`, `90`, `180`, or `365`) |

---

## Body Structure

After the frontmatter, the SKILL.md body follows this structure:

### 1. Title Line

```markdown
# /<skill-name>: <Short Description>
```

### 2. Opening Paragraph

2-3 sentences explaining what the skill does, why it matters, and what makes it different.

### 3. Brand Memory Reference

Inside `skills/<skill-name>/SKILL.md`, use the relative path to `/cmo`'s brand memory rules:

```markdown
For brand memory protocol, see /cmo [rules/brand-memory.md](../cmo/rules/brand-memory.md).
```

### 4. On Activation

The first thing that runs when the skill is invoked:

1. **Load brand context**: Read relevant `brand/` files
2. **Show what loaded**: Visual tree with checkmarks
3. **Assess the request**: Understand what the user needs
4. **Gate check**: Verify this is the right skill

```markdown
## On Activation

1. Read `brand/` directory: load `voice-profile.md`, `audience.md` if present.
2. Show what loaded:
   ```
   Brand context loaded:
   ├── Voice Profile   ✓ "{tone summary}"
   ├── Audience        ✓ "{audience summary}"
   └── Learnings       ✗ (run /cmo to build)
   ```
3. Assess the user's request.
```

### 5. Phase 0: Gate Check

A routing table that determines whether to proceed or redirect:

```markdown
## Phase 0: Gate Check

| Signal | Action |
|--------|--------|
| Clear match | Proceed. |
| Better skill exists | Skip. Route to `/<other-skill>`. |
| Needs prerequisite | Suggest `/<prereq-skill>` first. |
```

### 6. Phases 1-N: Core Workflow

3-5 phases that walk through the skill's main workflow. Each phase should:
- Have a clear name (Research, Create, Optimize, etc.)
- Describe inputs and outputs
- Include specific instructions, not vague guidance

### 7. Worked Example

One concrete example showing the skill handling a real request. Include the user's input, key decisions, and abbreviated output.

### 8. Anti-Patterns

Table of common mistakes explaining why each anti-pattern is wrong (checked across shipped skills by `tests/e2e/skills/all-skills-run.test.ts`):

```markdown
## Anti-Patterns

| Anti-pattern | Why it fails | Instead |
|-------------|--------------|---------|
| <mistake> | <reason> | <correction> |
```

### 9. YAGNI Principles

Bullet list of what NOT to do:

```markdown
## YAGNI Principles

- Don't add X when Y is sufficient
- Resist the urge to Z
```

---

## Core Principles

### Progressive Enhancement

Skills MUST work with zero brand context. Brand files enhance output but never gate it:

```markdown
# Correct
1. Read `brand/voice-profile.md` if it exists.
2. If not available, use defaults (direct, conversational).

# Wrong
1. Read `brand/voice-profile.md`. Error if not found.
```

### Skills Never Call Skills

Skills read and write files. The `/cmo` orchestrator chains skills together. A skill should never invoke another skill directly.

After completing, offer **chain suggestions**:
```markdown
## Chain Offers

- `/<next-skill>`: <why this follows naturally>
```

### File I/O Conventions

| Type | Location | Format |
|------|----------|--------|
| Brand context | `brand/<file>.md` | Read on activation |
| Campaign output | `campaigns/<type>/<slug>.md` | Skill deliverables |
| Marketing briefs | `marketing/brainstorms/<date>-<topic>.md` | Strategy docs |
| Assets registry | `brand/assets.md` | Append after creating assets |
| Learnings | `brand/learnings.md` | Append after feedback |

### Naming Conventions

| Thing | Convention | Example |
|-------|-----------|---------|
| Skill name | kebab-case | `seo-content` |
| Directory | matches name | `skills/seo-content/` |
| Frontmatter name | matches directory | `name: seo-content` |
| Trigger command | `/<name>` | `/seo-content` |
| Output files | kebab-case slug | `is-doordash-organic.md` |

---

## Cross-Harness & CI Conventions

Every shipped skill is checked in CI (`.github/workflows/pr-checks.yml`) and by `tests/skill-conventions.test.ts`:

| Check | Limit / Rule | Enforced By |
|-------|--------------|-------------|
| Line count | 500 lines recommended max (warning) | `validateSkill` (`src/core/skill-frontmatter.ts`) |
| Byte size | 36,000 bytes max (Codex read-cap ratchet) | `tests/skill-conventions.test.ts` |
| Per-skill description | 500 chars max (CI); 1,024 chars hard limit (`validateSkill`) | `scripts/check-versions.mjs`, `tests/skill-conventions.test.ts` |
| Total description budget | 24,000 chars max across all skills | `scripts/check-versions.mjs`, `tests/skill-conventions.test.ts` |
| Harness portability | Zero `$ARGUMENTS` or `CLAUDE_SKILL_DIR` leaks | `tests/skill-conventions.test.ts` |
| Relative markdown links | Zero broken links under `references/`, `assets/`, `scripts/` (and `modes/` in test) | `scripts/check-versions.mjs`, `tests/skill-conventions.test.ts` |
| Deleted-skill references | Zero zombie references to deleted skills | `tests/skill-conventions.test.ts` |
| Anti-Patterns block | Required section (legacy equivalents accepted pre-lint) | `tests/e2e/skills/all-skills-run.test.ts` |
| Manifest & graph parity | Every disk skill in `skills-manifest.json` and vice versa; valid `depends_on`, `routing.unlocks`, `routing.requires`, and `redirects` targets | `scripts/check-versions.mjs`, `scripts/verify-bundle.mjs` |
| Brand I/O parity | Frontmatter `reads`/`writes` match `skills-manifest.json` | `scripts/check-brand-io.ts`, `tests/manifest-brand-io.test.ts` |
| Hidden content | No unallowlisted HTML comments, invisible Unicode, pipe-to-shell, or secret-exfil patterns | `scripts/check-hidden-content.mjs` |
| Em dashes | Zero em dashes in newly authored clean-room templates and Studio source | `scripts/check-em-dash.mjs`, `studio/scripts/check-no-em-dash.ts` |
| Duplicate JSON keys | Strict RFC 8259 duplicate-key check across all tracked `*.json` | `scripts/check-json-duplicates.mjs` |

---

## Validation

Use the CLI to validate a skill file or directory (max 256 KB):

```bash
mktg skill validate <path>
# e.g. mktg skill validate skills/seo-content
# or   mktg skill validate skills/seo-content/SKILL.md
```

Checks performed by `validateSkill` (`src/core/skill-frontmatter.ts`):
- `frontmatter-present`: valid `---` delimited YAML frontmatter with `name` and `description`
- `name-format`: lowercase alphanumeric + hyphens, 1-64 chars, no `anthropic-` or `claude-` prefix
- `description-present`: non-empty and at most 1,024 chars
- `line-count`: warning when exceeding 500 lines
- `category-valid`: if present, must be one of the 9 valid categories
- `tier-valid`: if present, warns if not `must-have` or `nice-to-have`
- `reads-valid` / `writes-valid`: if present, bare brand filenames must be in `BRAND_FILES` (paths containing `/` are allowed)

For manifest parity, trigger overlap, and cross-harness checks, also run:

```bash
mktg skill evaluate <path>
node scripts/check-versions.mjs
node scripts/verify-bundle.mjs
bun test tests/skill-conventions.test.ts
```
