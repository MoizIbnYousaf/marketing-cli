# Marketing Studio (Development Standards)

> [!IMPORTANT]
> **Root standards:** `../CLAUDE.md` and `../AGENTS.md` are canonical for the `marketing-cli` monorepo.
> **Studio agent/API overview:** `./AGENTS.md` and `./README.md`.

`studio/` is the bundled Next.js + Bun dashboard inside `marketing-cli` (`v0.10.1`), launched by end users via `mktg studio` (`studio/bin/mktg-studio.ts`). It renders local brand memory (`brand/*.md`), SQLite state (`marketing.db`), live SSE events (`/api/events`), and a hardened HTTP API (`server.ts`) driven by `/cmo`.

Canonical skill catalog lives in `../skills-manifest.json` (51 skills: 50 marketing skills + `/cmo` orchestrator; 7 agents).

## Non-Negotiable Rules

1. **No LLM wrapper / no chat panel:** Studio never imports `@ai-sdk/*` or calls Anthropic/OpenAI directly. `/cmo` runs in the user's agent host and calls Studio via HTTP (`log`, `note`, `push`, `toast`, `navigate`).
2. **AGPL firewall:** Never import `@postiz/*`. Call Postiz strictly over raw HTTP `fetch`.
3. **Auth & loopback isolation:** Bind `127.0.0.1` by default. Protect all routes outside `PUBLIC_PATHS` (`/api/health`, `/api/schema`, `/api/help`, `/api/auth/bootstrap`) with `studio/lib/auth.ts` bearer token / `HttpOnly; SameSite=Strict` session cookie and Host header guard. Never weaken `src/core/env-local.ts` filtering.
4. **Canonical brand I/O & template hashes:**
   - Brand specs in `lib/brand-files.ts` and `lib/brand-editor.ts` must match `../brand/SCHEMA.md` (10 canonical files; `creative-kit.md` writer is `creative`, never deleted `visual-style`).
   - Whenever `../src/core/brand.ts` `BRAND_TEMPLATES` changes, update `lib/brand-template-hashes.ts` (enforced by `tests/unit/brand-files.test.ts`).
5. **21/21 Agent DX contract:** Register every route in `ROUTE_SCHEMA` (`server.ts`), validate inputs with `lib/validators.ts`, support `?dryRun=true` on mutations and `?fields=` on reads, and keep `tests/agent-dx.test.ts` green.
6. **Zero em dashes (U+2014):** Enforced across `app/`, `components/`, `lib/`, `bin/` by `bun run --cwd studio lint:em-dash` (and follow zero em dashes in docs too).
7. **Real I/O tests, no mocks:** Tests spawn real servers and use real temp dirs / SQLite DBs.

## Verification Commands (From Repo Root)

```bash
bun run --cwd studio typecheck       # tsc --noEmit
bun run --cwd studio lint:em-dash    # check-no-em-dash.ts
bun run --cwd studio test            # scoped unit + server + integration + dx + agent-dx
```

> [!WARNING]
> **Never run bare `bun test` inside `studio/`.** Bare `bun test` sweeps Lighthouse performance fixtures and E2E suites. Always use `bun run --cwd studio test` (or `bun run test` inside `studio/`).

## Key Paths

- `bin/mktg-studio.ts`: launcher invoked by `mktg studio` (auto-opens browser by default; `--no-open` / `MKTG_STUDIO_OPEN=false` opts out).
- `server.ts`: Bun HTTP API (`:3001`), SSE broker, `ROUTE_SCHEMA` registry.
- `lib/auth.ts`, `lib/validators.ts`, `lib/brand-files.ts`, `lib/brand-editor.ts`, `lib/brand-template-hashes.ts`, `lib/db.ts`, `lib/watcher.ts`.
- `app/` & `components/`: Next.js 16 + React 19 + Tailwind v4 light-only UI (primary tabs: `pulse`, `signals`, `publish`, `brand`, `settings`; legacy `content`, `trends`, `audience`, `opportunities` remap cleanly).
- `docs/`: `DEVELOPER.md`, `cmo-api.md`, `cmo-integration.md`, `tab-mapping.md`, `WEBMCP.md`, `SHIPPING.md`, `DEMO.md`, `FAQ.md`, `SUPPORT-RUNBOOK.md`.
