# Running skills and the plan

`mktg run <skill>` hands an agent a skill's instructions and records that it
was loaded. After doing the work, the agent records the outcome with
`--complete`. `mktg plan` reads only completed runs to decide what comes next,
so the difference between "loaded" and "completed" is the behaviour to prove.

## Sub-features

- `RUN-1` `run <skill>` returns the skill content and logs a `loaded` event.
- `RUN-2` `run <skill> --complete --writes <file> --result success` logs a
  `completed` event naming the files written.
- `RUN-3` `--writes` pointing at a file that does not exist is rejected with
  exit 2 and nothing is logged.
- `RUN-4` `skill history <skill>` lists both events, newest first.
- `PLAN-1` `plan next` returns the single highest-priority task with the
  command to run.

## How to get to it (user POV)

- An agent, usually `/cmo`, runs `mktg run <skill> --json` before doing a
  skill's work and `mktg run <skill> --complete ...` after.
- `mktg plan next --json` at the start of a returning session.
- `mktg skill history <skill> --json` to see what happened before.

## Driving it with control-mktg

Preconditions: the project is set up (`INIT-2` in
[init-and-health.md](init-and-health.md)). `brand-voice` is used because it
needs no provider key; any installed skill works.

- **Load a skill (RUN-1):**
  `control-mktg cli --label run-load -- run brand-voice --json --fields skill,event`
  → `{"skill":"brand-voice","event":"loaded"}`. `<run>/project/.mktg/runs.jsonl`
  gains one line with `"event":"loaded"`.
- **Do the work:** write the output the skill would produce, for example
  `mkdir -p <run>/project/marketing && echo "# Ideas" > <run>/project/marketing/ideas.md`.
- **Record the outcome (RUN-2):**
  `control-mktg cli --label run-complete -- run brand-voice --complete --writes marketing/ideas.md --result success --json --fields skill,event,result`
  → `{"skill":"brand-voice","event":"completed","result":"success"}`.
  `runs.jsonl` gains a second line with `"writes":["marketing/ideas.md"]`.
- **Reject a false claim (RUN-3):**
  `control-mktg cli --label run-bad-writes -- run brand-voice --complete --writes marketing/missing.md --result success --json`
  → exit 2, `error.code` is `INVALID_ARGS`, the message names the missing
  file, and `runs.jsonl` has no new line.
- **Read the history (RUN-4):**
  `control-mktg cli --label history -- skill history brand-voice --json`
  → `total` is 2; the first entry is the `completed` event.
- **Ask what is next (PLAN-1):**
  `control-mktg cli --label plan -- plan next --json --fields task.id,task.command`
  → with no goal saved, `{"task":{"id":"grow-goal","command":"mktg grow --json"}}`.

## Gotchas

- A bare `run` is only a load. `plan` reads completed runs only, so prove a plan
  change with a `--complete` run. `status` shows both, and `runCount` counts both.
- `--writes` paths are relative to the project and must exist. Create the file
  before the `--complete` call or you are testing the rejection path.
- `run` still exits 0 when prerequisites are unmet, and prints nothing to
  stderr. The signal is in the JSON: `prerequisites.satisfied: false`, with
  the items under `prerequisites.missing.{skills,brandFiles,envs,tools,catalogs}`.
  `--strict` turns that into exit 3 (`MISSING_DEPENDENCY`).
- With provider keys scrubbed, a skill that needs a key lists it in
  `prerequisites.missing.envs`. On a fresh project the template brand files count
  as missing, so even `run brand-voice --strict` exits 3. Neither is a regression.
- The first task `plan next` returns depends on project state. Assert on the one
  above only while no goal is saved.
