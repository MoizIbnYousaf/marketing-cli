# Project setup and health

A user runs `mktg init` once in a project. It scaffolds ten brand memory files
plus their schema, installs the bundled skills and agents into the user's home,
and reports health. `mktg status` and `mktg doctor` then tell an agent what
state the project is in at the start of every session.

## Sub-features

- `INIT-1` `init --dry-run` reports what would be created and writes nothing.
- `INIT-2` `init --yes` creates `brand/` with ten memory files and `SCHEMA.md`.
- `INIT-3` `init --yes` installs every skill and agent from the manifests into
  the home directory.
- `INIT-4` A second `init` skips existing brand files instead of overwriting.
- `HEALTH-1` `status` reports health, brand summary and install counts as JSON.
- `HEALTH-2` `doctor` reports `passed` and a list of checks.

## How to get to it (user POV)

- `mktg init` in the project root, usually by the agent on first use.
- `mktg status --json` at the start of a session; the optional SessionStart
  hook runs it automatically.
- `mktg doctor --json` when something is missing or misconfigured.

## Driving it with control-mktg

Preconditions: a fresh run (`control-mktg start`), nothing in `<run>/project/`.

- **Preview the setup (INIT-1):**
  `control-mktg cli --label init-dry -- init --dry-run --json --fields brand.created`
  → exit 0, `brand.created` lists ten file names. Then `ls <run>/project` shows
  no `brand/` directory.
- **Set the project up (INIT-2, INIT-3):**
  `control-mktg cli --label init -- init --yes --json`
  → exit 0. The JSON has `brand.created` (ten names), `skills.installed`,
  `agents.installed` and `doctor.passed: true`. `<run>/project/brand/` holds
  the ten files plus `SCHEMA.md`. `<run>/home/.claude/skills/` and
  `<run>/home/.claude/agents/` are populated. `skills.installed` and
  `agents.installed` are arrays of names. Their lengths, and the entry counts
  of those two directories, equal `jq '.skills|length' skills-manifest.json`
  and `jq '.agents|length' agents-manifest.json` in the checkout (the
  `redirects` map in the skills manifest does not count).
- **Run it again (INIT-4):**
  `control-mktg cli --label init-again -- init --yes --json --fields brand.created,brand.skipped`
  → `brand.created` is empty and `brand.skipped` lists all ten.
- **Read project state (HEALTH-1):**
  `control-mktg cli --label status -- status --json --fields health,brandSummary,skills,agents`
  → on a fresh project: `"health":"incomplete"`, `brandSummary.template` is 10,
  `brandSummary.populated` is 0, and `skills.installed` equals `skills.total`
  (here they are numbers, not arrays).
- **Check health (HEALTH-2):**
  `control-mktg cli --label doctor -- doctor --json --fields passed`
  → `{"passed":true}`.

## Gotchas

- `health: "incomplete"` right after `init` is correct. The brand files are
  templates until a skill fills them. Do not report it as a failure.
- Compare install counts with the manifests, never with a number written here.
  The counts change whenever a skill or agent is added.
- If the counts look right but the content looks old, check `control-mktg
  doctor`: you may be reading the real home, or driving a global install.
- In a pipe, `init --json` sets the project up exactly as `init --yes` does;
  it does not stop to ask. So a "preview" must use `--dry-run`, and the
  dry-run recipe has to run before anything else creates `brand/`.
- `doctor` currently exits 0 even when a check fails; read `passed` in the
  JSON instead of trusting the exit code.
