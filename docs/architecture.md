# Architecture in detail

The [README](../README.md#architecture) says what the three parts are and why it is built like this. This page says what happens inside.

## What happens when a command runs

1. `blood/mktg/` parses the command and global flags. Without a terminal, or with `OUTPUT_FORMAT=json`, the answer is JSON on one line.
2. [`blood/core/files/env.blood`](../blood/core/files/env.blood) adds what the project's `.env.local` [may set](settings.md#what-a-projects-envlocal-may-not-do). The shell always wins.
3. A flag the command does not declare is refused with exit code `2` and the closest name.
4. The command runs against `blood/core/`, returns a structured `Done` result, applies `--fields` when requested, and sets the exit code.

## What happens when Studio opens

1. `mktg studio` (or invoking the binary via its `mktg-studio` symlink) starts the native Studio server and opens the native window or full-pixel terminal pane.
2. It checks whether the port is free and binds on `127.0.0.1`. When the port is taken, the command says so and ends with `3` before anything touches a post. For an agent it takes the next free port and starts Studio behind the command. Either way the port is written down in `~/.mktg/.runtime/`, so that `mktg` finds the Studio of each project.
3. It makes or reads the token in `~/.mktg/.runtime/studio-token` (readable by you only), opens the SQLite database through `blood/ground/`, and runs its own background loops: sending posts whose time has come, watching the files an agent writes, and marking runs that an agent left behind.
4. A request passes four checks: is the `Host` one of Studio's own names, does it carry the token or the page's cookie, does a change come from Studio's own page, and are there too many. Then the route checks the body.
5. When a file or a post changes, one stream of live events (`/api/events`) tells every open screen.

## What happens when something goes out

1. A command or a post in Studio first looks at everything that would leave: the words, the files, the account, the price.
2. `blood/core/send/yes.blood` finds a yes that covers exactly this, or answers `NEEDS_YES` with what to show and what to run. Every command that sends, changes an account or spends goes through it.
3. The yes is written to `marketing/yes.json` before the first request.
4. `blood/core/send/` hands it to one way out: `direct` (this computer), `mktg-native` (a local queue), `postiz`, `typefully`, `resend` or `file`.
5. `direct` puts it in the outbox, `~/.mktg/send/outbox/`, with its own copy of every picture. The post is marked `sending` before the request leaves.
6. Each item ends as `sent`, `yours`, `queued-local`, `draft-external`, `written-file`, `failed` or `skipped`. Only `sent` counts as published. `yours` is a hand-off the person still posts. One failed item makes the exit code `4`.

## How a paid question is asked

`blood/core/` checks free sources first. The caller says what it wants to know, never which service. It checks whether the same answer is already saved, holds the highest possible price against the month's limit in `~/.mktg/spending.json`, asks through `core.calls.Ask`, and writes down what it really cost. Without a limit nothing is spent.

## Folders

```text
marketing-cli/
├── blood/
│   ├── workspace.blood     Blood 0.0.26 workspace manifest
│   ├── check.sh, lint.sh   build, test and lint entrypoints
│   ├── ground/             OS, SQLite, HTTPS (libcurl), locks, time, desktop and FFI layer
│   ├── core/               business rules, brand files, copy checks, outbox, accounts, yes-gate
│   ├── mktg/               CLI entrypoint, command handlers, embedded packs
│   ├── server/             Marketing Studio HTTP API, SSE events, background workers
│   └── app/                native macOS and Linux headless/Rex pixel Studio window
├── rex/                    Rex 1.1 full-pixel custom block integration (com.moiz.mktg.studio) and 1.0.1 fallback
├── skills/                 one folder for each of the 43 skills
├── skills-manifest.json    each skill's category, what it reads and writes, and when to use it
├── catalogs-manifest.json  Postiz and OpenSEO, with the version they were checked at
├── tools/clis/             the 12 standalone MIT commands behind `mktg tool`
├── hooks/                  the session hook of the Claude Code plugin: runs `mktg status`
├── .claude-plugin/ ...     one manifest for each agent app
├── scripts/                CI guards, plugin install verifier, Linux bootstrap and smoke tests
└── docs/                   exit codes, packaging, the skill contract, guides and pictures
```

## Studio's database

`marketing.db` lies in the project's folder. `blood/core/` runs schema migrations in order when Studio opens, each in a transaction, and writes the number into `schema_version`.

| Tables | What they hold |
|---|---|
| `posts`, `post_versions`, `post_events` | A post with its day and its question to you; its words, account and delivery for each place; its history |
| `post_rules`, `post_results`, `learnings` | Whether a place asks first; measured numbers; what they taught |
| `cmo_terms`, `agent_presence`, `agent_requests` | Who is the CMO and who was, never two at once; which agents are there; what you and the CMO wrote to each other |
| `activity`, `skill_runs`, `publish_log` | What agents did, ran and sent |
| `signals`, `briefs`, `opportunities`, `metric_baselines` | What agents noticed, wrote down and suggested through the API |
| `messages`, `postiz_cache`, `rate_limits` | Kept for schema compatibility; not used by the Blood server |

## Rules that tests keep

- A file outside the project is never read or written through a path, a link or a race between the two (`core.inside.find` / `core.inside.open` and `ground.inside.open`).
- A page is fetched only from public addresses. A redirect is checked again (`blood/core/send/calls.blood` and `blood/ground/web.blood`).
- Every manifest, skill and adapter declared for distribution exists on disk (`scripts/verify-bundle.mjs`).
- `plugin.json` in the root has no `$schema`, and no JSON file has a key twice, because some apps refuse both.

The exit codes are in [`docs/EXIT_CODES.md`](EXIT_CODES.md). Blood package architecture and invariants are in [`blood/AGENTS.md`](../blood/AGENTS.md), and native release packaging is in [`docs/PACKAGING.md`](PACKAGING.md).

## Built with

| Part | Version |
|---|---|
| Blood (CLI, Studio server and native window) | `0.0.26` |
| System SQLite, libcurl, zlib, ICU and OS crypto | system libraries via `blood/ground/` |
| Native macOS UI (AppKit / Metal) & Linux headless renderer (Cairo / Pango / litehtml) | `blood/app/` |
| Node.js (optional, for `mktg tool` scripts and npm wrapper) | `>=20.9.0` |
| Bun (optional, for repository verification scripts) | `>=1.1.0` |

The native binary needs no Node.js or Bun runtime.
