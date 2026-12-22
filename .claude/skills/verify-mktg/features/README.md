# marketing-cli verification map

This directory is the maintained source for verifying the user-facing behaviour
of marketing-cli. Read this index before driving the app, then use the matching
feature file as the recipe.

| Feature | File | Surfaces |
| --- | --- | --- |
| Project setup and health | [init-and-health.md](init-and-health.md) | CLI |
| Running skills and the plan | [run-and-plan.md](run-and-plan.md) | CLI |
| Publishing | [publish.md](publish.md) | CLI |
| Studio API | [studio-api.md](studio-api.md) | HTTP |
| Published Node binary | [node-binary.md](node-binary.md) | CLI under Node |

Nothing else is mapped, `mktg grow` included. The full command list is
`control-mktg cli -- schema --json --fields commands.name`. Add a file when you
first need to prove a command, following the entry contract below.
`node scripts/check-installed-studio.mjs` covers the `mktg studio` launcher.

## Baseline preconditions

- A marketing-cli checkout with dependencies installed (`bun install`).
- `control-mktg start` has run and `control-mktg doctor` exits 0.
- `control-mktg` here means `.claude/skills/verify-mktg/scripts/control-mktg`,
  called by path.
- Never drive an instance this run did not start. In particular, never point
  these recipes at the real home directory or a real project.

## Driving conventions

- Start every recipe from a fresh run unless its preconditions say otherwise.
- Treat every command as literal. Keep quoted names and flags unchanged.
- CLI actions go through `control-mktg cli -- <mktg args>`.
- Node-binary actions go through `control-mktg node-cli -- <mktg args>`.
- HTTP actions go through `control-mktg studio curl <path>`.
- Files a recipe needs are written under `<run>/project/`. `<run>` is the path
  `control-mktg start` printed; in a later shell call get it back with
  `dirname "$(control-mktg evidence | head -1)"`.
- "The project is set up" in a recipe's preconditions means
  `control-mktg cli --label init -- init --yes --json` has run in this run.
- Ask for `--json` and narrow with `--fields`. With `--fields`, a field inside
  an array comes back as an array of values, for example
  `{"adapters":{"name":["mktg-native","postiz",...]}}`. A field two arrays
  deep comes back as one inner array per outer element, for example
  `{"adapters":{"results":{"status":[["skipped"],["skipped"]]}}}`.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final output.
- CLI proof is the transcript `control-mktg` writes: command, exit code,
  stdout, stderr.
- Mutation proof includes a second, read-only view of what was stored.
- Dry-run proof includes showing that nothing was written.
- Record the feature ID with every artifact you cite.
- Report an unreachable path with the attempted command and the unmet
  precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the
user-visible behaviour. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behaviour.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with control-mktg` starts with `Preconditions:` and uses labeled
   bullets that pair each user action with an exact command and observable
   result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.
