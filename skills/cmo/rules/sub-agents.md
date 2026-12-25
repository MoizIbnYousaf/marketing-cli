# Sending Research or Review to Another Agent

Only `/cmo` hands work out. Each role below is a brief: plain text you give to a generic subagent. Nothing has to be installed, so it works the same on every host.

| Persona | May write | Brief |
|---|---|---|
| `brand-researcher` | `brand/voice-profile.md` | [brief](../references/personas/brand-researcher.md) |
| `audience-researcher` | `brand/audience.md` | [brief](../references/personas/audience-researcher.md) |
| `competitive-scanner` | `brand/competitors.md` | [brief](../references/personas/competitive-scanner.md) |
| `content-reviewer` | nothing, it scores | [brief](../references/personas/content-reviewer.md) |
| `seo-analyst` | nothing, it scores | [brief](../references/personas/seo-analyst.md) |
| `strategy-reviewer` | nothing, it gives a verdict | [brief](../references/personas/strategy-reviewer.md) |
| `backlink-prospector` | `.seo/backlink-targets.json` | Load the `off-page-seo` skill, which holds this brief |

## How to Start One

1. Read the brief, whole.
2. Start a **generic subagent** with the host's own tool (`Agent` or `Task` in Claude Code, `spawn_agent` in Codex, `invoke_subagent` in Antigravity). Its prompt is the full text of the brief, followed by:
   - the project folder, and the full path of this skill's folder, because a reviewer reads from its `references/`
   - the files to read or review, as paths, never pasted
   - the question the move depends on, and the one file it may write
3. Give a reviewer the work and the agreed message, never your own opinion of it. For a research pack, `mktg brand research blind-review-packet <slug>` keeps your conclusion out.
4. Wait for every report. Where two disagree, say so and settle it yourself. Never let one overwrite another in silence.

**No subagents on this host, or the start fails:** do the role yourself. Read the brief, do only that job, save or report, then take the next one. When you wrote the work you are reviewing, say so in the result.

## Together or in Turn

- Start several at once only when each writes a different file. The first three do, and reviewers write nothing: `content-reviewer` and `seo-analyst` can read the same draft together.
- `backlink-prospector` reads `brand/competitors.md`, so it goes after `competitive-scanner`.
- Start only the ones the move needs.

## What Passes

- `content-reviewer` (Gate 3): `VERDICT: SHIP` (overall >= 8/10). `SHIP WITH FIXES` and `REWRITE` fail.
- `seo-analyst` (Gate 4, SEO assets): overall >= 8/10.
- `strategy-reviewer`: `PASS` goes ahead. `REVISE` means fix the gaps and check once more. `REJECT` goes back to the diagnosis.

## Anti-Patterns

- Asking a reviewer to fix the file. It then defends its own edits.
- Letting a subagent start another one. Nobody is left to settle a conflict.
- Putting `.seo/backlink-targets.json` in `brand/`. It is project state, not brand memory.
