# Learning Loop: Compounding Across Sessions

`marketing/growth.json` holds the goal, the numbers and every move with its result (`marketing/GROWTH.md` is the same thing for people). `brand/learnings.md` holds the lessons, one line each. `.mktg/plan.json` holds the task queue.

## Returning Activation

1. `mktg grow --json` -> the goal, what is out, and the one next step. Say it in three lines before anything else.
2. `mktg status --json --fields brandSummary.populated,brandSummary.stale,integrations` -> catch drift since last run.
3. Read the last ~10 entries of `brand/learnings.md` (do not dump the entire history).

## Close Every Meaningful Run

```bash
mktg run <skill> --complete --writes <paths> --result success --json
```
`mktg grow made` and `mktg grow measure` record the run and the lesson for a move. For work outside a move, use the commands here.

Only `completed` events with `--result success` advance `mktg plan` and publish readiness. A bare `mktg run <skill>` logs `loaded` only; `partial` / `failed` records the run without unlocking dependent tasks.

Append durable insights (wins, losses, surprising buyer behavior, recurring tool/rate-limit gotchas, voice drift corrections):
```bash
mktg brand append-learning --input '{"action":"...","result":"...","learning":"...","nextStep":"..."}'
```
Optional `date` defaults to today. Never log credentials, PII, raw tool logs, or ephemeral debugging notes (`learnings.md` is git-tracked).

## Plan Queue (`.mktg/plan.json`)

- The step toward the goal comes first and closes itself when it is done.
- Refresh: `mktg plan --save --json`.
- Mark complete immediately after success: `mktg plan complete <task-id> --json`.
- Queue classes: grow, setup, populate, refresh, execute, distribute (ordered with `blockedBy` dependencies).

## How Past Evidence Shapes Routing

- Prior success -> higher confidence, proceed with fewer questions.
- Prior unresolved failure -> surface the failure + fix before retrying.
- Claim verified recently -> safe to reuse (still check Claims Blacklist).
- Blacklisted claim -> refuse unconditionally (`rules/safety-and-recovery.md`).
- User explicitly rejected framing -> do not re-propose.
- User says "forget X" -> remove the matching entry from `brand/learnings.md`.

## Periodic Self-Audit (`document-review`)

Trigger `document-review` after campaigns touching 3+ brand files, monthly for active projects, and before Full Product Launch or SEO Authority Build. Checks `brand/SCHEMA.md` completeness, cross-file consistency, epistemic tags, and freshness (profiles 30d, landscape 14d, kits/stack 180d).

## Cross-Project Isolation

Learnings are strictly project-scoped. Never apply Project A's `brand/learnings.md` to Project B without explicit confirmation.
