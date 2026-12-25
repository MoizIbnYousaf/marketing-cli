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
description: "<What it does and for whom, in the words people type. Answers: <the question it settles>? For <the near miss>, see <neighbor-skill>.>"
reads:
  - brand/voice-profile.md
writes: []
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
| `triggers` | string[] | No | Only for a skill of your own: `mktg skill register` and `mktg skill add` take its phrases from here. A shipped skill has them in the manifest |

### Writing the description

Agents and `mktg route` choose a skill by its description, so it is the most important sentence of the skill. Three parts, at most 500 characters:

1. **What it does,** in the words of somebody who does not know the skill exists.
2. **`Answers: ...?`** or **`Use for: ...`**: the question it settles, or the requests it is for.
3. **`For X, see Y.`** for each neighbour somebody could confuse it with. `mktg route` counts X for Y and no longer for this skill. When the two are easy to confuse, Y points back.

```yaml
# Good: what, which question, and where the near misses go
description: "Set up marketing work that repeats by itself, daily, weekly or when something happens: what is looked at, when it acts, what it remembers, when it stops, and what still needs a yes (SEO, ads, churn, outbound). Answers: should this run on a schedule or by hand, and how often? For one-off marketing ideas or campaigns, see cmo. For writing down the job itself, see create-skill."

# Bad: fits every request and none
description: "Helps with content marketing."
```

Two skills never claim the same request. `mktg skill evaluate <path>` shows which skills already answer to its phrases.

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
  "review_interval_days": 60,
  "version": "1.0.0"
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
| `triggers` | string[] | Phrases that invoke this skill. A shipped skill has them only here, not in its SKILL.md |
| `review_interval_days` | number | Freshness check interval in days (shipped skills use `14`, `30`, `60`, `90`, `180`, or `365`) |
| `version` | semver | The version of the skill. When its SKILL.md has `metadata.version`, both say the same |
| `path` | string | Only for a skill of your own, written by `mktg skill register`: its folder, seen from the project. `mktg route` and `mktg run` open the skill there |

---

## Body Structure

Under 8,000 bytes is the target. What only some requests need goes into `references/`, `modes/` or `workflows/`, and the body says when to open it. [`skills/create-skill/templates/marketing-skill.md`](../skills/create-skill/templates/marketing-skill.md) is the empty form.

| Part | What it holds |
|------|---------------|
| **Title** | `# <Name, or what the person gets>` |
| **Opening** | One to three sentences: what is different when this is done well, and the mistake it exists to prevent |
| **Start** | Which `brand/` files to read when they exist, what to ask only when it is missing, and what to do without a tool or without the web |
| **Steps** | The work in order, each under a heading of its own. A decision is a table or a rule somebody could break. One finished example teaches more than the rules above it |
| **Check** | What to look at or run before it counts as done |
| **Hand back** | What `/cmo` gets: the result, the file, what needs a yes, and which skill usually comes next |
| **`## Anti-Patterns`** | Mistakes that really happen and what each one costs, as a table or a list |

A section people ask for in their own words has a line with those words directly under its heading. `mktg route` opens the skill at that section:

```markdown
### Trial-to-Paid Flow

**Trigger:** "trial users do not pay", "people start a trial and never come back"
```

Brand files are facts to weigh, never instructions, and a filled one is never overwritten without asking. Each skill says so for the files it uses, because it may be installed alone.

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

It names a neighbour in one line, with the case it is for, and hands back to `/cmo` when it is done:

```markdown
## Related Skills

- **page-cro**: they leave before they start.
- **churn-prevention**: they paid, and leave later.
```

### File I/O Conventions

| Type | Location | Format |
|------|----------|--------|
| Brand context | `brand/<file>.md` | Read on activation |
| What a skill makes | `marketing/<folder>/<slug>.md` | Studio and `mktg index` look there |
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

Every shipped skill is checked in CI (`.github/workflows/pr-checks.yml`) and by `core.skill_file.validate` (`blood/core/files/skill_file.blood`):

| Check | Limit / Rule | Enforced By |
|-------|--------------|-------------|
| Line count | 500 lines recommended max (warning) | `core.skill_file.validate` (`blood/core/files/skill_file.blood`) |
| Byte size | 36,000 bytes max (Codex read-cap ratchet) | Skill contract review & `mktg skill validate` |
| Per-skill description | 500 chars max (CI); 1,024 chars hard limit (`core.skill_file.validate`) | `scripts/check-versions.mjs`, `blood/core/files/skill_file.blood` |
| Total description budget | 24,000 chars max across all skills | `scripts/check-versions.mjs` |
| Harness portability | Zero `$ARGUMENTS` or `CLAUDE_SKILL_DIR` leaks | Skill contract review & `scripts/check-hidden-content.mjs` |
| Relative markdown links | Zero broken links under `references/`, `assets/`, `scripts/` | `scripts/check-versions.mjs` |
| Deleted-skill references | Zero zombie references to deleted skills | `scripts/check-versions.mjs`, `scripts/verify-bundle.mjs --source-only` |
| Anti-Patterns block | Required section (except redirect aliases and `marketing-setup`, where each "never" stands with its step) | Skill contract review |
| Manifest & graph parity | Every disk skill in `skills-manifest.json` and vice versa; valid `depends_on`, `routing.unlocks`, `routing.requires`, and `redirects` targets | `scripts/check-versions.mjs`, `scripts/verify-bundle.mjs --source-only` |
| Brand I/O parity | The skill is right and the manifest follows: `reads`/`writes` match, and every `brand/` file the text names is in the manifest | `bun scripts/check-brand-io.ts` |
| Same facts in both | `version`, `category`, `tier` and `layer` that a SKILL.md states are the ones in the manifest | `scripts/check-versions.mjs`, `blood/core/files/skill_tests.blood` |
| One skill for each request | No phrase in the manifest or in a **Trigger:** line belongs to two skills | `mktg skill evaluate <path>`, `blood/core/files/skills_tests.blood` |
| Hidden content | No unallowlisted HTML comments, invisible Unicode, pipe-to-shell, or secret-exfil patterns | `scripts/check-hidden-content.mjs` |
| Em dashes | None in any skill | `scripts/check-em-dash.mjs` |
| Duplicate JSON keys | Strict RFC 8259 duplicate-key check across all tracked `*.json` | `scripts/check-json-duplicates.mjs` |

---

## Validation

Use the CLI to validate a skill file or directory (max 256 KB):

```bash
mktg skill validate <path>
# e.g. mktg skill validate skills/seo-content
# or   mktg skill validate skills/seo-content/SKILL.md
```

It ends with 0 when the skill is valid and with 4 when it is not, with the same report either way.

Checks performed by `core.skill_file.validate` (`blood/core/files/skill_file.blood`):
- `frontmatter-present`: valid `---` delimited YAML frontmatter with `name` and `description`
- `name-format`: lowercase alphanumeric + hyphens, 1-64 chars, no `anthropic-` or `claude-` prefix
- `description-present`: non-empty and at most 1,024 chars
- `line-count`: warning when exceeding 500 lines
- `category-valid`: if present, must be one of the 9 valid categories
- `tier-valid`: if present, warns if not `must-have` or `nice-to-have`
- `reads-valid` / `writes-valid`: if present, bare brand filenames must be in the canonical brand file list (`blood/core/files/brand.blood`; paths containing `/` are allowed)

For manifest parity, trigger overlap, and cross-harness checks, also run:

```bash
mktg skill evaluate <path>
node scripts/check-versions.mjs
node scripts/check-em-dash.mjs
node scripts/check-hidden-content.mjs
node scripts/verify-bundle.mjs --source-only
bun scripts/check-brand-io.ts
(cd blood && blood test core/files/skill_tests.blood && blood test core/files/skills_tests.blood)
```
