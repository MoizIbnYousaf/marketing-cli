# Marketing Studio (Agent Guide)

> [!IMPORTANT]
> **Canonical repo rules:** `../AGENTS.md` (topology, multi-host distribution, agents, clean-room contracts) and `../CLAUDE.md` (development standards).
> **Studio overview & security details:** `./README.md`.
> **CMO HTTP surface cheatsheet:** `../skills/cmo/rules/studio-api-index.md` and `GET http://localhost:3001/api/schema`.

`studio/` is the bundled local-first visual dashboard inside `marketing-cli` (`v0.10.0`, Bun workspace member). It is not a separate repository or LLM wrapper: `/cmo` (running in any supported agent host) is the brain, `mktg` CLI handles brand/publish/tool operations, and Studio (`:3000` Next.js dashboard + `:3001` Bun API + SQLite + SSE) is the live visual layer.

## Core Architecture & Boundaries

- **Two local processes (loopback `127.0.0.1`):**
  - Bun API server (`server.ts`, `STUDIO_PORT=3001`): SQLite (`marketing.db`), `brand/` file watcher, SSE stream (`/api/events`), and 76 self-described routes (`GET /api/schema`).
  - Next.js dashboard (`app/`, `components/`, `DASHBOARD_PORT=3000`): primary surfaces **Pulse**, **Signals** (includes Trend radar and legacy `content` tab normalization), **Publish**, **Brand**, and **Settings**, plus the live right-hand Activity panel.
- **No in-app LLM / chat SDK:** Studio never calls Anthropic or embeds a chat window; `/cmo` drives Studio over HTTP (`log`, `note`, `push`, `toast`, `navigate`) via `curl`.
- **AGPL firewall:** Never import `@postiz/*`. Talk to Postiz strictly via raw HTTP `fetch` (`Authorization: <key>`, no `Bearer` prefix).
- **Bearer auth & Host guard (`lib/auth.ts`):**
  - Public routes (Host-checked): `/api/health`, `/api/schema`, `/api/help`, `/api/auth/bootstrap`.
  - All other `/api/*` routes require `Authorization: Bearer <token>` (from `MKTG_STUDIO_TOKEN` or `~/.mktg/.runtime/studio-token`, mode `0600`) or the browser `HttpOnly; SameSite=Strict` session cookie.
  - Token path stays hidden in the launcher banner unless `MKTG_STUDIO_DEBUG=1`.
- **Untrusted `.env.local` filtering:** Filtered through `../src/core/env-local.ts` (`isEnvLocalKeyAllowed`). Process-control and Studio control keys (including `MKTG_PROJECT_ROOT`, `MKTG_STUDIO_AUTH`, `MKTG_STUDIO_TOKEN*`, `STUDIO_API_BASE`, `DASHBOARD_HOST`) come from shell env only.
- **Project alignment:** Set `MKTG_PROJECT_ROOT` to align Studio's `brand/` and SQLite DB with the target CLI project root.

## Agent DX 21/21 Contract

Every `/api/*` route in `server.ts` must preserve the 21/21 contract (verified by `tests/agent-dx.test.ts`):
1. Typed JSON envelopes (`{ ok, data, meta? }` / `{ ok: false, error: { code, message, fix? } }`) and NDJSON streaming where applicable.
2. Raw JSON request bodies validated through `lib/validators.ts` (`rejectControlChars`, `validateResourceId`, `sandboxPath`, `detectDoubleEncoding`, `parseJsonInput`).
3. Live runtime schema registration in `ROUTE_SCHEMA` (`GET /api/schema`).
4. `?fields=` projection on list/read endpoints and `?dryRun=true` on mutations (`?confirm=true` on destructive actions).
5. Zero em dashes (U+2014) in shipped UI/lib/bin source (`bun run --cwd studio lint:em-dash`).

## Commands (Run From Repo Root)

```bash
bun install                          # wire root + studio workspace
bun run --cwd studio start:studio    # launch API (:3001) + Next (:3000), auto-opens browser (--no-open to suppress)
bun run --cwd studio typecheck       # tsc --noEmit
bun run --cwd studio lint:em-dash    # zero U+2014 in app/, components/, lib/, bin/
bun run --cwd studio test            # NEVER bare `bun test` inside studio/ (sweeps Lighthouse perf fixtures)
```

## Docs Map

- `README.md`: quick start, launcher flags, security, WebMCP overview.
- `docs/DEVELOPER.md`: local dev layout and adding routes/tabs.
- `docs/cmo-api.md` + `GET /api/schema`: HTTP endpoint contract.
- `docs/cmo-integration.md`: `/cmo` HTTP + SSE integration guide.
- `docs/tab-mapping.md`: workspace surface to `mktg` data mapping.
- `docs/WEBMCP.md`: browser-native WebMCP tool surface.
- `docs/SHIPPING.md`, `docs/DEMO.md`, `docs/FAQ.md`, `docs/SUPPORT-RUNBOOK.md`.
