# Add a skill to marketing-cli

For a skill that ships with marketing-cli, in a checkout of its repository. A skill for somebody's own project needs none of this: go back to `SKILL.md`, step 4.

`AGENTS.md` in the root ("Drop-in Skill Contract") and `docs/skill-contract.md` are the source. Where they say something else than this page, they are right.

## Step 1: Name the Skill

Lowercase words with hyphens, one to three of them, and the thing it does: `webinar-funnel`, not `marketing-stuff`. Folder, `name:` in the frontmatter and the key in the manifest are the same word.

## Step 2: Choose what it reads and writes

These ten files are the only brand files:

| File | Holds |
|------|----------|
| `voice-profile.md` | How they sound (never `voice.md`) |
| `audience.md` | Who buys, and in which words they talk about it |
| `positioning.md` | The angle, and what sets them apart |
| `competitors.md` | Who else they could buy from |
| `landscape.md` | The market now, and the Claims Blacklist |
| `keyword-plan.md` | What people search for, and the pages for it |
| `creative-kit.md` | Colours, type, pictures (never `visual-style.md`) |
| `stack.md` | The marketing tools they use |
| `assets.md` | What was made (only added to) |
| `learnings.md` | What worked and what did not (only added to) |

List only what the skill uses. `SKILL.md` writes them as `brand/<file>.md`, the manifest as `<file>.md`, and the two lists must match.

## Step 3: Write it

Copy [the template](../templates/marketing-skill.md) to `skills/<name>/SKILL.md`. The repository checks these:

- `description` at most 500 characters, with the question it answers and the neighbour it hands to. All descriptions together stay under 24,000.
- `SKILL.md` under 8,000 bytes as a target, 36,000 at most.
- A section `## Anti-Patterns`.
- No em dash, no `$ARGUMENTS`, no skill-directory variable of one agent app.
- No `triggers:` in the frontmatter: a shipped skill has them only in the manifest.

## Step 4: Register in Manifest

In `skills-manifest.json`:

```json
"<name>": {
  "source": "new",
  "category": "foundation | strategy | copy-content | distribution | creative | seo | conversion | growth | knowledge",
  "layer": "foundation | strategy | execution | distribution | orchestrator",
  "tier": "must-have | nice-to-have",
  "reads": ["voice-profile.md"],
  "writes": [],
  "depends_on": [],
  "triggers": ["what people say", "in their own words"],
  "review_interval_days": 60,
  "version": "1.0.0"
}
```

- `triggers`: five to eight, as somebody would type them who does not know the skill exists. `mktg skill evaluate skills/<name>` shows who answers to them already.
- `depends_on`: skills whose files make this one better.
- `review_interval_days`: 14 for what changes fast, 90 or more for what does not.

## Step 5: Check

```bash
mktg skill validate skills/<name> --json
bun scripts/check-brand-io.ts
node scripts/check-versions.mjs
node scripts/check-em-dash.mjs
node scripts/check-hidden-content.mjs
node scripts/derive-counts.cjs --check
node scripts/verify-bundle.mjs --source-only
(cd blood && blood test core/files/skill_tests.blood && blood test core/files/skills_tests.blood)
```

`validate` takes the path of the folder. `derive-counts` fails until the number of skills is right in the README and the plugin files: run it without `--check` to correct them.

## Step 6: Hand the words over

Try `mktg route` with five requests in other words than the triggers. When a neighbour answers, its description or yours is unclear: change the one that claims too much.

## Step 7: Test

Do the newcomer run from `SKILL.md`, step 5: a new agent, an empty folder, the skill and one real job. In Claude Code, `claude --plugin-dir <this checkout>` started in the empty folder loads the skill from here. Give the run a project without brand files. When the skill reads some, do the second run with them filled in.

Write both runs into the description of the change in two lines, failures included.
