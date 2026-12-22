---
name: mktg-skill-change
description: Add, change, import or retire a marketing skill or agent in marketing-cli, end to end, including the manifest, brand read/write declarations and docs. Use when asked to add a skill, port a skill from another library, update a skill's content, or fix drift between a skill and the manifest.
---

# Change a marketing skill

`AGENTS.md` ("Drop-in Skill Contract"), `CLAUDE.md` ("Skill Standards") and
`docs/skill-contract.md` are the contract. This is the order of work. Where they
disagree with the tests, the tests win.

## 1. Is a new skill needed?

Look for one that already covers the request: search the triggers in
`skills-manifest.json`, or draft the skill and run
`bun run src/cli.ts skill evaluate <folder> --json`, whose `overlap.bySkill`
lists skills that share its triggers. Extending one is usually better than a
near-duplicate that `/cmo` then has to choose between.

- **Ported from another library:** check the licence first, add the source to
  `THIRD_PARTY_NOTICES.md`, credit it in the skill, and rewrite it to this
  project's standards. No sponsor or affiliate recommendations.
- **An agent** goes in `agents/research/` or `agents/review/` with an entry in
  `agents-manifest.json` and a short copy in `skills/cmo/references/agents/`.
  Agents never call agents. Adding or removing one also changes the fixed count
  and names in `tests/agents.test.ts` and
  `tests/integration/cmo/cmo-agent-spawning.test.ts`, and the table in
  `AGENTS.md`.

## 2. Write it

- `SKILL.md` stays under 8,000 bytes; depth goes in `references/`.
- The description is at most 500 characters: the question it answers, then the
  neighbouring skill it is not.
- It gives useful output with no brand files at all.
- Its anti-patterns say why each is wrong.
- It never tells the agent to run another skill. It hands back to `/cmo`.

## 3. Register it

Copy a neighbouring entry of the same kind in `skills-manifest.json`. Then check
whether `skills/cmo/` needs to know about it, because its routing is how the
skill gets used.

`node scripts/derive-counts.cjs` updates the generated counts. Edit the totals
in `README.md`, `CLAUDE.md` and `AGENTS.md` by hand.

## 4. Verify

- [mktg-checks](../mktg-checks/SKILL.md), at least the `skills/**` row.
- Load it in a throwaway home with [verify-mktg](../verify-mktg/SKILL.md):
  `control-mktg start`, `control-mktg cli -- init --yes --json`, then
  `control-mktg cli -- run <name> --dry-run --json`. Run from the checkout,
  `mktg run` reads the installed copy in your home instead.
- An agent can find it: `bun run src/cli.ts route "<what a user would say>" --json`
  names it in `skill` or `candidates`. With no match it exits 0 and `skill` is
  null.

The website is refreshed after the change lands, as its own step.

## Retiring a skill

Ask the maintainer first. Remove the folder and its manifest entry, add a
`redirects` entry when another skill replaces it, and repoint redirects that led
to it. Then search for the old name in `skills/`, `agents-manifest.json`,
`tests/` and the docs, and update the counts.
