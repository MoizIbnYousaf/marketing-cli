---
name: verify-mktg
description: Drive a marketing-cli checkout the way a user does and capture proof of the `mktg` CLI, the published Node binary, and Studio's HTTP API, each in a throwaway home and project. Use to prove a change actually works in the real app, to reproduce a user-reported bug, or whenever "tests pass" is not enough evidence.
---

# Verify marketing-cli by driving it

This skill proves behaviour by running the real app. It does not replace the source
checks in [mktg-checks](../mktg-checks/SKILL.md); it covers what they cannot:
what a user sees when they type the command.

The app has three surfaces a user touches:

| Surface | What it is | Harness |
| --- | --- | --- |
| CLI from source | `mktg <command>` run with Bun | `control-mktg cli` |
| CLI as published | the built `dist/cli.js` run with Node, which is what `npm i -g` users get | `control-mktg node-cli` |
| Studio API | the Bun HTTP server behind the dashboard, which agents call with curl | `control-mktg studio` |

The Studio dashboard UI (Next.js) is not driven here. It has its own Playwright
specs under `studio/tests/e2e/`; see [mktg-studio-change](../mktg-studio-change/SKILL.md).

## Helpers

One script, `scripts/control-mktg`, next to this file. It is executable; call
it by path. A variable that holds only the path is fine (`H=.../control-mktg;
"$H" help`). Do not store the path together with arguments (`C="$H cli --"`)
and run `$C ...`: zsh does not split the words and fails with `no such file or
directory`, exit 127.

```sh
.claude/skills/verify-mktg/scripts/control-mktg help
```

It finds the checkout from `MKTG_CLI_PATH`, then the git repository you are
standing in, then the checkout it lives in. Run state lives
under `${MKTG_VERIFY_ROOT:-$TMPDIR}/mktg-verify/`, never inside the checkout.

## Launch

```sh
control-mktg start
```

Creates a run directory and prints its path (`<run>` below). Agent shells do
not keep variables between calls; get `<run>` back with
`dirname "$(control-mktg evidence | head -1)"`. Inside it:

- `home/`: a throwaway HOME. Skills, agents, `~/.mktg` and the Studio token all
  land here, not in the real home.
- `project/`: an empty project. Every command runs with this as its working
  directory, the way a user runs `mktg` inside their repo.
- `bin/mktg`: a shim that executes the checkout's `src/cli.ts` with Bun.
- `evidence/`: one transcript per command.

There is nothing to wait for: the CLI is short-lived. A project becomes usable
after `control-mktg cli -- init --yes --json`, which scaffolds `brand/` and
installs the skills and agents into the throwaway home.

Studio's API is the only long-running piece:

```sh
control-mktg studio start    # prints the base URL once /api/health answers
control-mktg studio url      # prints it again; exit 2 if not started
control-mktg studio stop
```

The recorded pid is the server itself, and `studio start` returns, so
`URL=$(control-mktg studio start)` works. `studio stop` exits 1 with a `FAIL`
line if anything still answers on the port afterwards. If the server died,
`studio start` clears the stale pid and starts a new one.

It picks a free port, binds 127.0.0.1, applies the SQLite migrations on boot,
and writes its log to `evidence/studio-server.log`. Ready means `/api/health`
returns `{"ok":true,...}`; the script waits for that and prints the last log
lines if it never happens.

Provider credentials (publishing, email, ads, analytics, SEO, search and media)
are removed from the environment of everything the script runs, and so
are the variables that relocate the Studio token, database, brand directory,
CLI root, Studio address or host folders (`SCRUB_VARS` in the script lists them,
and `tests/maintainer-skills.test.ts` fails when the app reads a key it misses). A
verification run cannot publish or spend for real. If a recipe needs a real
provider, that is a different, explicitly authorized exercise, not this skill.

`start` refuses (exit 2) while the current run is open. `start --force` opens
a second run and makes it current; address the first with `--run <dir>`
before the subcommand, or `MKTG_VERIFY_RUN=<dir>`. Cleaning up the current run
removes the pointer: older runs stay open, are reachable only by `--run` or
`MKTG_VERIFY_RUN`, and no longer block a plain `start`. Runs do not share a
port, a home or a project.

## Doctor

```sh
control-mktg doctor
```

Read-only. Run it first whenever something looks off. It fails (exit 1) when:

- the run was cleaned up (`FAIL  run is closed`);
- the checkout is missing, its commit changed since `start`, or it went from
  clean to having uncommitted changes, which would mix two builds in one
  evidence set. Doctor cannot see further edits to a tree that was already
  dirty at `start`, so after any edit to the checkout run `cleanup` and a new
  `start` before collecting evidence;
- Bun is not on PATH;
- the throwaway home or project is missing, or the home resolves to the real
  home;
- the `mktg` shim does not report the version in the checkout's `package.json`
  (a sign you are driving a globally installed release instead), or the CLI
  does not start at all (`mktg shim reports ''`);
- the Studio API was started in this run but its process is gone or the port
  does not answer within 3 seconds.

With no run at all, or after the current run was cleaned up, it exits 2 with
`no run; start one with: control-mktg start`.

It does not check that `dist/cli.js` is fresh. Rebuild before `node-cli`.

## Drive

Read [features/README.md](features/README.md), then the file for the feature
you changed. Each one pairs a user action with the exact command and the
result to look for.

```sh
control-mktg cli --label status -- status --json --fields health,brandSummary
control-mktg node-cli --label node-status -- status --json
control-mktg studio curl --label brand /api/brand/files
```

- Everything after `--` goes to `mktg` unchanged.
- `--label` names the transcript. Use one per step.
- The script exits with the command's own exit code, so you can assert on it.
  Its own refusals (no run, closed run, bad usage) also exit 2, the code mktg
  uses for `INVALID_ARGS`. A real mktg exit is followed by `control-mktg: exit
  N, transcript <file>` on stderr; when you assert exit 2, also check
  `error.code` in stdout.
- For `studio curl` the exit code is curl's: 0 for any HTTP answer, 401
  included. Assert on the `# http <status>` line instead.
- `studio curl` adds the bearer token from the throwaway home. Set
  `MKTG_VERIFY_NO_AUTH=1` to send the request without it.
- Do not pass `-v`, `--trace` or `--trace-ascii` to `studio curl`: curl prints
  the `Authorization` header and the transcript keeps the token. Use `-i` for
  response headers.
- To set up files a recipe needs (a publish manifest, a skill output), write
  them under `<run>/project/` yourself; that is what a user's agent does too.

Ask for JSON (`--json`) and narrow it with `--fields`; that is the contract
agents rely on, and it keeps transcripts readable.

## Evidence

Every driven command writes `evidence/NN-<label>.txt` with the command, the
checkout revision, the exit code, stdout and stderr. The `# command:` line
drops shell quoting, so it is a record, not something to paste. For `studio
curl` it starts `curl [token: bearer]` or `curl [token: none]`.

`cleanup` adds `project-tree.txt`, a copy of the project's `brand/`, `.mktg/`,
`campaigns/` and `marketing/` under `evidence/project/` (without the local
`account.json` key), and `home-tree.txt` (the throwaway home to depth 3).
`studio-server.log` is written from `studio start` on, so it exists only if
Studio was started.

Proof standards for this project:

- Drive the user path: the command a user types, or the HTTP route an agent
  calls. Calling a handler function directly is a unit test, not proof.
- Capture the action and the resulting state. For anything that writes, show a
  second read: `publish --confirm` then `publish --native-list-posts`; a file
  adapter write then the file itself.
- Show the dry run before the real run for every mutating command, and show
  that the dry run wrote nothing.
- For the published path, prove it with `node-cli`. Bun and Node differ here:
  the Node path goes through a compatibility shim, and bugs have hidden in it.
- Do not report a feature as verified through a different entry point than the
  one you were asked about.
- State what you did not drive.

## Cleanup

```sh
control-mktg cleanup    # prints the evidence directory
```

Stops the Studio API if this run started it (by the pid it recorded, never by
process name) and checks that the port no longer answers, snapshots the
project state into the evidence, then deletes the throwaway home, project and
shim. The evidence directory is kept; its path is printed and stays valid. If
something still answers on the port, cleanup finishes but exits 1 and prints
an `lsof` command to find it. Run cleanup after a failed attempt too, so
nothing is left listening.

Evidence under a temp directory does not survive a reboot. Copy what a report
needs somewhere durable before you cite it.

## Keeping this current

When a command, flag or route in a feature file changes, update that file in
the same change. A recipe that no longer matches the app is worse than none.
