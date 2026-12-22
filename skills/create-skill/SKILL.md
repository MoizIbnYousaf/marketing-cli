---
name: create-skill
description: "Author and register a new marketing skill for the mktg playbook with valid frontmatter, brand I/O, and routing metadata. Answers: should this repeated workflow become a reusable skill or stay a one-off prompt? For editing existing brand docs, see document-review. Not for general software coding skills."
allowed-tools: []
---

# /create-skill: Skill Creator

Meta-skill for extending the mktg marketing playbook. You create new skills that follow the v0.9.0 drop-in contract so they work immediately across all supported agent hosts with `/cmo`, `mktg doctor`, and CI guards.

For brand memory protocol, see `/cmo` [rules/brand-memory.md](../cmo/rules/brand-memory.md).

## On Activation

1. Read the skill contract: [workflows/create-new-skill.md](workflows/create-new-skill.md)
2. Read the template: [templates/marketing-skill.md](templates/marketing-skill.md)
3. Read `skills-manifest.json` in the project root to understand existing skills and avoid overlap.
4. Ask: **What marketing capability should this skill add?**

## Phase 0: Validate the Need

Gate check. Before creating a new skill, verify it doesn't already exist:

| Signal | Action |
|--------|--------|
| Capability covered by existing skill | Skip. Point to the existing skill. |
| Slight variation of existing skill | Skip. Suggest extending the existing skill instead. |
| Genuinely new marketing capability | Proceed. |
| Orchestrator chaining existing skills | Proceed. Mark as orchestrator layer. |

Check `skills-manifest.json` for the full list. Common near-misses:
- "social media copy" -> `/content-atomizer` already handles this
- "brand guidelines" -> `/brand-voice` covers this
- "SEO strategy" -> `/keyword-research` + `/seo-audit` cover this

## Phase 1: Gather Requirements

Ask these questions (one at a time, stop when clear):

1. **Name**: What should the skill be called? (kebab-case, e.g., `webinar-funnel`)
2. **Trigger phrases**: What would someone say to invoke this? (5-8 natural phrases)
3. **Category**: Where does it fit? (foundation / strategy / copy-content / distribution / creative / seo / conversion / growth / knowledge)
4. **Layer**: What layer? (foundation / strategy / execution / distribution / orchestrator)
5. **Tier**: How essential? (must-have / nice-to-have)
6. **Brand reads**: Which of the 10 canonical `brand/` files does it need? (`voice-profile.md`, `audience.md`, `positioning.md`, `competitors.md`, `landscape.md`, `keyword-plan.md`, `creative-kit.md`, `stack.md`, `assets.md`, `learnings.md`)
7. **Brand writes**: Which `brand/` files does it update?
8. **Dependencies**: Which skills should run first? (e.g., `brand-voice`, `audience-research`)
9. **Core workflow**: What are the main phases? (3-5 phases typical)

## Phase 2: Generate the Skill

1. Copy the template from [templates/marketing-skill.md](templates/marketing-skill.md).
2. Fill in all frontmatter fields from Phase 1 answers.
3. Write the skill body following this structure:
   - **Title line**: `# /<name>: <Short Description>`
   - **Opening paragraph**: What this skill does and why it matters (2-3 sentences)
   - **Brand memory reference**: Link to `/cmo` brand-memory rules
   - **On Activation**: Steps to load context and assess the request
   - **Phases 1-N**: The core workflow (3-5 phases)
   - **Worked Example**: One concrete example showing the skill in action
   - **Anti-Patterns**: Table of common mistakes and corrections
   - **YAGNI Principles**: What NOT to add
4. Write the `description` field carefully (`<= 500` chars): it drives host skill routing. Include:
   - What the skill does (first sentence)
   - Judgement question ("Answers: ...?")
   - Neighboring-skill boundary ("For X, see <other-skill>.")

## Phase 3: Create the Directory

```
skills/<name>/
├── SKILL.md              # Required (thin spine <= 8,000 B target, <= 36 KB hard cap)
├── templates/            # Optional: reusable templates
├── workflows/            # Optional: step-by-step procedures
└── references/           # Optional: supporting depth (offload long tables here)
```

Only create subdirectories if the skill genuinely needs them. Most skills are a single `SKILL.md` plus optional `references/`.

## Phase 4: Register and Validate

1. **Remind** the agent (or user) to add an entry to `skills-manifest.json`:
   ```json
   "<name>": {
     "source": "new",
     "category": "<category>",
     "layer": "<layer>",
     "tier": "<tier>",
     "reads": ["<file1>.md"],
     "writes": ["<file1>.md"],
     "depends_on": ["<skill1>"],
     "triggers": ["<phrase1>", "<phrase2>"],
     "review_interval_days": 60
   }
   ```
2. **Validate** with `mktg skill validate <name>` and repo CI guards (`bun scripts/check-brand-io.ts`, `node scripts/check-versions.mjs`, `node scripts/check-em-dash.mjs`, `node scripts/derive-counts.cjs --check`). If the CLI is unavailable, manually verify:
   - Top-level frontmatter has `name`, `description` (`<= 500` chars), and `reads`/`writes` using `brand/<file>.md` (matching bare `<file>.md` in `skills-manifest.json`)
   - `name` matches the directory name exactly
   - All referenced brand files use canonical names (`voice-profile.md`, `creative-kit.md`, `landscape.md`, etc.)
   - Zero em dashes (U+2014) and `SKILL.md <= 36 KB`
   - Cross-harness wording (no host-specific argument or skill-directory variables)
3. **Sync and test**: run `mktg update`, then invoke `/<name>` and verify the On Activation flow works at L0 and L4.

Do NOT modify `skills-manifest.json` directly inside an unrelated task; register it in a clean step to avoid merge conflicts.

### Handling Modification Requests

If the user wants to modify an existing skill (not create a new one):
- "Update skill X" or "add a mode to Y" -> Read the existing `SKILL.md`, understand its structure, make targeted edits. Do not use the creation workflow.
- "Merge skill X into skill Y" -> Read both, propose the merge, confirm, then edit the target skill.
- Route here only for genuinely new capabilities.

---

## Key Principles

### Frontmatter Contract

Every `SKILL.md` must keep `name` and `description` at the top level and declare brand I/O matching `skills-manifest.json`:

```yaml
---
name: <kebab-case-name>
description: "<What it does. Answers: <judgement question>? For <adjacent need>, see <neighbor-skill>.>"
reads:
  - brand/voice-profile.md
writes: []
---
```

- `name` must match the directory name.
- `description` must be `<= 500` chars (aggregate budget across all skills is `<= 24,000` chars) and include a judgement question plus a neighboring-skill boundary.
- `reads:` and `writes:` use `brand/<file>.md` in `SKILL.md` frontmatter and match bare `<file>.md` in `skills-manifest.json` (enforced by `bun scripts/check-brand-io.ts`).
- `allowed-tools` is optional; include it only when restricting or declaring specific CLI/shell tools (omit it or leave unset for pure markdown skills).

### The On Activation Pattern

Every skill starts with On Activation (the first thing that runs when invoked):

1. Load brand context (read `brand/` files)
2. Show what loaded (visual tree with checkmarks)
3. Assess the request
4. Gate check (skip if wrong skill)

This pattern matters because it's what makes progressive enhancement work: skills produce useful output at zero context (L0) and get noticeably better with brand memory (L1-L4). Skipping it means the skill either errors on missing files or ignores context that would make output 3x better.

### Progressive Enhancement

Skills must NEVER gate on brand files. They enhance output but are never required:

```
# Good
1. Read `brand/voice-profile.md` if it exists. Adapt tone accordingly.
2. If not available, use defaults (direct, conversational).

# Bad
1. Read `brand/voice-profile.md`. ERROR if not found.
```

---

## Writing Good Skill Content

The template gives structure. Here's how to fill it with substance:

- **Phase instructions:** Use imperative verbs ("Read X," "Generate Y," "Ask through the host's blocking question tool"). Specify inputs and outputs for each phase. Include conditional logic where decisions vary ("If the user has a URL, fetch it. If not, ask 3 questions.").
- **Worked examples:** Pick a realistic scenario the target user would actually encounter. Walk through key decision points, not just the happy path. Show what the output looks like, not just what it contains.
- **Calibrating prescriptiveness:** Be specific where consistency matters (output format, file paths, frontmatter). Leave room for agent judgment where creativity matters (copy tone, strategic recommendations, question sequencing).
- **Anti-patterns:** Think about the 3 most common ways this skill could go wrong. Usually: doing too much, doing too little, or doing the wrong thing entirely.

## Anti-Patterns

| Anti-pattern | Instead | Why |
|-------------|---------|-----|
| Creating a skill that overlaps with an existing one | Check manifest first, extend existing skill | Duplicate skills confuse routing; `/cmo` won't know which to pick, and the builder gets inconsistent results depending on which triggers fire. |
| Skipping or bloating the description field | Write a crisp `<= 500` char description with judgement question + boundary | Agent hosts decide whether to activate a skill from its description. Vague or bloated descriptions break routing and exceed the 24,000-char aggregate budget. |
| Making brand files required | Progressive enhancement: enhance, never gate | Brand files build up over time. A skill that errors on missing files is useless for new projects, which is exactly when builders need the most help. |
| Adding 10+ phases or huge inline reference tables | 3-5 phases; keep `SKILL.md <= 8,000 B` target (`<= 36 KB` cap) and move depth to `references/` | Oversized `SKILL.md` files blow context budgets and cause agents to skip steps. |
| Hardcoding file paths outside `brand/`, `marketing/`, and `.mktg/` | Use the standard sandboxed directories (`brand/`, `marketing/`, `.mktg/`) | Non-standard paths break cross-skill references and `sandboxPath()` isolation. |
| Using host-specific variables or em dashes (U+2014) | Use cross-harness capability wording and zero em dashes | Hardcoding host-specific argument/skill-directory variables or `~/.claude/` breaks other hosts; em dashes fail `check-em-dash.mjs`. |
| Skills that call other skills | Skills read/write files. `/cmo` orchestrates | Skill-to-skill calls create hidden dependencies and ordering problems. Files are the API: inspectable, debuggable, and decoupled. |
| Forgetting the worked example | Every skill needs one concrete example | Examples are worth more than abstract instructions. An agent reading a worked example can infer patterns that no amount of rules can convey. |

## YAGNI Principles

- Don't create orchestrator skills unless you have 3+ skills to chain
- Don't add a `references/` directory for a simple skill; one lean `SKILL.md` is fine
- Don't over-specify the workflow; leave room for the agent's judgment
- Don't duplicate knowledge that lives in another skill
- Root `AGENTS.md` (Drop-in Skill Contract) is the source of truth; if they diverge, update this skill
