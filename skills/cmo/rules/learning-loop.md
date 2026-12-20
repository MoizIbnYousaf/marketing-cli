# Learning Loop: Compounding Across Sessions

Persistent memory lives in `brand/learnings.md` (append-only) and `.mktg/plan.json` (task queue). Every session starts smarter than the last.

## Returning Activation

1. `mktg plan next --json` -> propose the single highest-priority unblocked task before asking what to do.
2. `mktg status --json --fields brandSummary.populated,brandSummary.stale,integrations` -> catch drift since last run.
3. Read the last ~10 entries of `brand/learnings.md` (do not dump the entire history).

## Close Every Meaningful Run

```bash
mktg run <skill> --complete --writes <paths> --result success --json
```
Only `completed` events with `--result success` advance `mktg plan` and publish readiness. A bare `mktg run <skill>` logs `loaded` only; `partial` / `failed` records the run without unlocking dependent tasks.

Append durable insights (wins, losses, surprising buyer behavior, recurring tool/rate-limit gotchas, voice drift corrections):
```bash
mktg brand append-learning --input '{"action":"...","result":"...","learning":"...","nextStep":"..."}'
```
Optional `date` defaults to today. Never log credentials, PII, raw tool logs, or ephemeral debugging notes (`learnings.md` is git-tracked).

## Plan Queue (`.mktg/plan.json`)

- Refresh: `mktg plan --save --json`.
- Mark complete immediately after success: `mktg plan complete <task-id> --json`.
- Queue classes: setup, populate, refresh, execute, distribute (ordered with `blockedBy` dependencies).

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
