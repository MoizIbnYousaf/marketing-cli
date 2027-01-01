# Studio API & Integration Index

Live `GET /api/schema` wins over this file. Studio (`http://localhost:3001`) is a local reflector; `/cmo` stays the orchestrator. Absence of Studio is normal, never an error.

## Detect & Auth

```bash
STUDIO=${STUDIO_BASE:-http://localhost:3001}   # or urls.api from mktg studio --json: a second project has other ports
curl -fsS -m 2 "$STUDIO/api/health" >/dev/null || echo "standalone"
AUTH="Authorization: Bearer $(cat ~/.mktg/.runtime/studio-token)"
```
Public paths: `/api/health`, `/api/schema`, `/api/help`, localhost `/api/auth/bootstrap`. Every other route requires the bearer token (`~/.mktg/.runtime/studio-token`, mode 0600, or `MKTG_STUDIO_TOKEN` env >= 32 chars).

## Launch (Explicit Only)

```bash
mktg studio --json --intent cmo --session <id>   # opens it behind the command, or finds the open one. urls has its address
mktg studio --close                              # closes it. Unused for eight hours, it ends by itself
```
Never auto-launch if `brand/cmo-preferences.md` sets `Studio.studio_enabled: no`. Resolution order: `MKTG_STUDIO_BIN` -> built-in Studio in the `mktg` native binary -> `mktg-studio` on `PATH`.

## Pages

**Read what a page shows them:** `mktg studio read <page> --json`, and `mktg studio read posts/7 --json` for one post with its history. Pages as below, and `home`. A filter goes behind it: `'posts?status=needs_you'`. Add `--fields` to keep it small.

`screen.open` takes `post` with an id, or `page`: `for-you` (what waits for them), `posts`, `calendar`, `results`, `rules`, `plan`, `seo`, `aeo`, `leads`, `brand`, `made` (every page, picture and video), `activity`, `notebook`, `sources`, `accounts`, `settings`, `setup`. Open the page that shows what you just did. `shown: false` in the answer: no window was open, so they saw nothing. Run `mktg studio --json`, and send it again once the window is there. One thing you made opens with `mktg show <file> --as <you>`, which looks for faults first.

## What You Can Do

`GET /api/actions` is everything the person and the CMO can do, with an input schema for each: `mktg studio do --list --json`. Run one with `mktg studio do <name> --as <you> --json '{...}'`, which is `POST /api/actions/<name>` with `agent` in the body. `?dryRun=true` checks it. Take the role first: `rules/studio-posts.md`. What they write to you comes with `mktg cmo listen`: `rules/talk.md`.

After work outside Studio, in this order:

1. `activity.log` (record start and completion; never send full artifacts)
2. `brand.note` after a `brand/*.md` file changed
3. `next.suggest` (the recommended next step)
4. `screen.open` (at most once per turn), `screen.highlight`
5. `screen.say` (short transient confirmation only)

The addresses from before (`/api/activity/log`, `/api/navigate` and the rest) keep working and do the same.

`seo.report` makes the page to read in `made/`: `{"about":"all"}` (also without it) for Search and AI answers together, `{"about":"ai"}` for AI answers alone, which needs at least one answer. Here it is `mktg seo report` and `mktg aeo report`.

More reads, beside the pages: `GET /api/schema`, `GET /api/cmo` (who has the role), `GET /api/seo/status`, `GET /api/plan/next`, `GET /api/plan`, `GET /api/compete`, `GET /api/compete/scan`, `GET /api/post-results`. `accounts` among the pages says what this computer can post to, what fits there and every option a version may have.

## What Needs Their Yes

Some actions are the person's: a post goes out or is sent again, who sends, the timer, the weekly checks, who fits as a lead, who writes to them, what they sent, deleting a list, removing an account, an answer to the plan or the Notebook. Run one as you run any other. It does nothing yet and answers `NEEDS_YES`, with what to show them and what to run when they said yes: `publish-index.md`, "Their yes". Afterwards Activity shows them their words, with "Take it back" where that is possible.

Less needs no yes: `timer.set`, `seo.weekly` and `aeo.weekly` with `{"on":false}`, `rule.ask`, a lower `source.limit`.

Only the person, in Studio: a sign-in or a key (`account.connect`), posts that go out by themselves (`rule.auto`), a higher `source.limit`, and what they have seen (`made.seen`, `changes.seen`). Open the page for them with `screen.open`.

## Mirror vs Hide
- **Mirror:** artifact-producing skill runs, brand writes, publish outcomes (using exact CLI status enum: `queued-local`, `yours`, `draft-external`, `sent`, `written-file`, `failed`, `skipped`), scans, next actions.
- **Hide:** read-only checks (`status`, `doctor`, `list`, `schema`), `--dry-run` previews, scratch work, failed probes.

## Failure Handling & Boundaries
- Fire-and-forget: on non-2xx or offline, log one line to stderr and continue standalone. Never retry-loop, queue, or backfill. `REPLACED` is different: another agent is the CMO, and you stop.
- Never import `@postiz/*` (AGPL firewall). Never persist API keys in Studio code or `brand/`.
- Always pass `--cwd` / `MKTG_PROJECT_ROOT` matching the active project root so Studio and CLI share `brand/` and `.mktg/`.
