# Studio API & Integration Index

Live `GET /api/schema` wins over this file. Studio (API `:3001`, Next.js UI `:3000`) is a local reflector; `/cmo` stays the orchestrator. Absence of Studio is normal, never an error.

## Detect & Auth

```bash
STUDIO=${STUDIO_BASE:-http://localhost:3001}
curl -fsS -m 2 "$STUDIO/api/health" >/dev/null || echo "standalone"
AUTH="Authorization: Bearer $(cat ~/.mktg/.runtime/studio-token)"
```
Public paths: `/api/health`, `/api/schema`, `/api/help`, localhost `/api/auth/bootstrap`. Every other route requires the bearer token (`~/.mktg/.runtime/studio-token`, mode 0600, or `MKTG_STUDIO_TOKEN` env >= 32 chars).

## Launch (Explicit Only)

```bash
mktg studio --dry-run --json --intent cmo --session <id>
mktg studio --open --intent cmo --session <id>
```
Never auto-launch if `brand/cmo-preferences.md` sets `Studio.studio_enabled: no`. Resolution order: `MKTG_STUDIO_BIN` -> bundled `studio/bin/mktg-studio.ts` -> legacy sibling `mktg-studio/` -> `PATH`.

## Primary Tabs

`pulse`, `signals`, `publish`, `brand` (legacy `trends` maps to `signals` with `filter.mode = "radar"`; `audience`/`opportunities` map to `pulse`).

## Agent Verbs (Order of Operations)

1. `POST /api/activity/log` (record start/completion; never send full artifacts)
2. `POST /api/brand/note`, `/api/brand/write`, or `/api/brand/refresh` (invalidate SWR after `brand/*.md` changes)
3. `POST /api/opportunities/push` (surface recommended next action on Pulse)
4. `POST /api/navigate` (at most once per turn: `{"tab":"publish"|"signals"|"brand"|"pulse"}`)
5. `POST /api/toast` (short transient confirmation only)

Reads: `GET /api/schema`, `GET /api/seo/status`, `GET /api/plan/next`, `GET /api/plan`, `GET /api/compete`, `GET /api/compete/scan`.

## Mirror vs Hide
- **Mirror:** artifact-producing skill runs, brand writes, publish outcomes (using exact CLI status enum: `queued-local`, `draft-external`, `sent`, `written-file`, `failed`, `skipped`), scans, next actions.
- **Hide:** read-only checks (`status`, `doctor`, `list`, `schema`), `--dry-run` previews, scratch work, failed probes.

## Failure Handling & Boundaries
- Fire-and-forget: on non-2xx or offline, log one line to stderr and continue standalone. Never retry-loop, queue, or backfill.
- Never import `@postiz/*` (AGPL firewall). Never persist API keys in Studio code or `brand/`.
- Always pass `--cwd` / `MKTG_PROJECT_ROOT` matching the active project root so Studio and CLI share `brand/` and `.mktg/`.
