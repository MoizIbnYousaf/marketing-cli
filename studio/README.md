# mktg-studio

> The visual layer that ships inside [`marketing-cli`](https://www.npmjs.com/package/marketing-cli). Your brand memory on disk, one agent running the show.

Studio is the dashboard companion to the `mktg` CLI. The CLI ships the brain: 50 marketing skills + the `/cmo` orchestrator. Studio ships the eyes: a Next.js dashboard, a local Bun API, SQLite, live SSE, and a 21/21 agent-DX HTTP surface that `/cmo` drives via Bash + curl. No SDK, no MCP config. Claude Code already has `Bash`; that is the whole contract.

Studio lives under `studio/` inside the `marketing-cli` repo as a bun-workspace member. It is not a separate package. Installing the CLI brings the launcher with it.

## Quick start

```bash
npm i -g marketing-cli         # CLI + /cmo + 51 skills + studio launcher
mktg init                      # seed brand/*.md in the current project
mktg studio                    # boot API (:3001) + dashboard (:3000) on 127.0.0.1
```

That is the canonical path for end users. `mktg studio` resolves the bundled launcher under `studio/bin/mktg-studio.ts`.

## Local development

Working on Studio itself? Clone the parent repo and use the workspace scripts:

```bash
git clone https://github.com/MoizIbnYousaf/marketing-cli.git
cd marketing-cli
bun install
bun run --cwd studio start:studio        # API (:3001) + dashboard (:3000), tagged logs
```

`bun install` at the repo root wires both workspace members. See [`docs/DEVELOPER.md`](./docs/DEVELOPER.md) for the full dev guide and [`docs/SHIPPING.md`](./docs/SHIPPING.md) for launcher internals.

Launcher flags (`studio/bin/mktg-studio.ts`):

- `--no-open`: launch both processes without opening a browser (auto-open is default; `--open` overrides `MKTG_STUDIO_OPEN=false`)
- `--intent cmo`: open the dashboard in CMO startup mode (`?mode=cmo`)
- `--session <id>`: forward a Studio session id (`?session=<id>`)
- `--browser <name>`: override the browser (or set `MKTG_STUDIO_BROWSER` / `BROWSER`)
- `--version`: print the installed `marketing-cli` version (`mktg-studio <version>`)
- `--help`: show launcher usage and environment variables

To point Studio at an external marketing project instead of the parent repo:

```bash
MKTG_PROJECT_ROOT=/path/to/your/project bun run --cwd studio start:studio
```

`MKTG_PROJECT_ROOT` redirects both `brand/` and the SQLite file. Override either one separately with `MKTG_BRAND_DIR` or `MKTG_STUDIO_DB`.

On first boot the onboarding wizard asks for optional integration keys, then Studio initializes three core brand files from the project URL or bundled templates. Run `/cmo` afterward for full brand, audience, and competitor research.

## What you see

One tab per concern, an Activity panel streaming every `/cmo` write on the right. Cmd+K opens the palette, `?` shows every chord.

| Tab | What it shows |
|-----|---------------|
| **Pulse** | What is happening right now: spikes, brief status, what to do next. |
| **Signals** | Raw intel plus Trend radar over `brand/landscape.md` + `brand/competitors.md`. |
| **Publish** | Native local queue for X/TikTok/Instagram/Reddit/LinkedIn plus Postiz-backed external providers. |
| **Brand** | Markdown editor for all 10 `brand/*.md` files with freshness + conflict detection. `assets.md` renders as a live visual asset board. |

The Activity panel never sleeps. Every skill run, every brand write, every toast streams through `/api/events` (SSE) and lands here live.

Keyboard-first: `Cmd+K` command palette, `?` help overlay, `g` + letter chords to jump surfaces (`g p` or `g h` Pulse, `g c` Signals, `g u` Publish, `g b` Brand, `g ,` Settings).

Settings lives at `/settings`. Bring your own keys. Studio reads allowed keys from `.env.local` and writes back from the UI.

## Security: Loopback, Auth, and `.env.local`

### Loopback binding

Both processes bind to loopback (`127.0.0.1`) by default:

- The Bun API server (`studio/server.ts`) hardcodes `hostname: "127.0.0.1"` on `STUDIO_PORT` (default `3001`).
- The Next.js dashboard scripts (`dev`, `dev:all`, `start`) and launcher pass `-H 127.0.0.1` on `DASHBOARD_PORT` (default `3000`). Set `DASHBOARD_HOST=0.0.0.0` only on a trusted network.
- CORS allows only `http://localhost:3000` and `http://127.0.0.1:3000`.

### Bearer token auth

Studio protects all API routes against DNS rebinding and unauthorized local callers (`studio/lib/auth.ts`):

- **Host header guard**: Requests whose `Host` header is not `localhost`, `127.0.0.1`, `[::1]`, or `::1` are rejected with HTTP `400 FORBIDDEN_HOST`.
- **Public routes** (Host-checked, no token required): `/api/health`, `/api/schema`, `/api/help`, `/api/auth/bootstrap`.
- **Protected routes**: Require either `Authorization: Bearer <token>` (for CLI/agent calls) or the `HttpOnly; SameSite=Strict` session cookie (`mktg_studio_session`) issued by `/api/auth/bootstrap` (for the browser dashboard).
- **Token lifecycle**: Resolved from `MKTG_STUDIO_TOKEN` (minimum 32 chars), then `~/.mktg/.runtime/studio-token` (mode `0o600`, overridable with `MKTG_STUDIO_TOKEN_DIR` or `MKTG_STUDIO_TOKEN_PATH`), or generated as a 32-byte hex token on first boot. Set `MKTG_STUDIO_DEBUG=1` to print the token file path on startup (the token value is never printed).
- **Test/dev escape hatch**: `MKTG_STUDIO_AUTH=disabled` opens protected routes in the server env and logs a boot warning. Do not use it in normal operation.

### `.env.local` isolation

Shell environment always wins over `.env.local`. Both `studio/bin/mktg-studio.ts` and `studio/server.ts` treat a project's `.env.local` as untrusted repository input and filter it with `isEnvLocalKeyAllowed` from `src/core/env-local.ts`:

- **Blocked keys (case-insensitive)**: `PATH`, `HOME`, `SHELL`, `NODE_OPTIONS`, `NODE_PATH`, `BUN_INSTALL`, `BUN_OPTIONS`, `BASH_ENV`, `ENV`, `ZDOTDIR`, `MKTG_STUDIO_AUTH`, `MKTG_STUDIO_TOKEN`, `MKTG_STUDIO_TOKEN_PATH`, `MKTG_STUDIO_TOKEN_DIR`, `MKTG_STUDIO_BIN`, `MKTG_STUDIO_DB`, `MKTG_STUDIO_BROWSER`, `MKTG_STUDIO_DEBUG`, `MKTG_PROJECT_ROOT`, `MKTG_BRAND_DIR`, `MKTG_POSTINSTALL_FORCE`, `STUDIO_API_BASE`, `NEXT_PUBLIC_STUDIO_API_BASE`, `DASHBOARD_HOST`, `BROWSER`, proxy/TLS settings (`HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY`, `NO_PROXY`, `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, `SSL_CERT_DIR`), any `*_BIN`, and prefixes `LD_`, `DYLD_`, `NPM_CONFIG_`, `GIT_`, `BUN_CONFIG_`.
- **Base URL rule**: `POSTIZ_API_BASE`, `TYPEFULLY_API_BASE`, and `OPENSEO_MCP_URL` are rejected from `.env.local` whenever the operator's shell already sets the corresponding API key (`POSTIZ_API_KEY`, `TYPEFULLY_API_KEY`, `OPENSEO_API_KEY`).
- **Direct Bun launch guard**: If `studio/bin/mktg-studio.ts` is started directly with Bun from a project directory without `--no-env-file` and `.env.local` injected a blocked key into `process.env`, the launcher exits with status `1` and tells you to run `mktg studio` or `bun --no-env-file run <path>/bin/mktg-studio.ts`.

## WebMCP

In ChatGPT's supported in-app browser or Chrome 149+ with WebMCP enabled, Studio registers 20 browser-native tools across Pulse, Signals, Publish, Brand, Skills, Settings, and Onboarding. Agents read and act through the same authenticated API and visible workspace as the human. Persistent local changes open a human confirmation dialog; publishing is preview-only until the human finalizes it in the Publish UI.

See [`docs/WEBMCP.md`](./docs/WEBMCP.md) for the tool inventory, security boundary, browser support, and verification commands.

## What `/cmo` does for you

`/cmo` is the modular orchestrator skill that ships with `marketing-cli` (`skills/cmo/SKILL.md` plus reference rule files under `skills/cmo/rules/`). It routes user intent to the right marketing skill, runs the quality gate, writes brand files, and keeps Studio in sync via five HTTP verbs (`log`, `note`, `push`, `toast`, `navigate`) plus `GET /api/schema` and `GET /api/help` for self-discovery.

Full recipes in [`docs/cmo-integration.md`](./docs/cmo-integration.md). Five-minute end-to-end demo in [`docs/DEMO.md`](./docs/DEMO.md).

## Architecture

```
+--------------------+     +-----------------------+
| Next.js dashboard  |---->| Bun API server        |
| 127.0.0.1:3000     |<SSE | 127.0.0.1:3001        |
| (HttpOnly cookie)  |     | SQLite + brand/*.md   |
+--------------------+     +-----------+-----------+
                                       | HTTP + Bearer token
                           +-----------+--------------+
                           | /cmo (Agent)             |
                           | drives Studio via curl   |
                           | against the HTTP API     |
                           +--------------------------+
```

SQLite migrations live in `studio/db/migrations/`:

- `001_initial.sql`: initial schema (`signals`, etc.)
- `002_activity.sql`: live `/cmo` activity feed table
- `003_rate_limits.sql`: sliding-window `rate_limits` backing store

- **Agent-first.** Every mutation goes through `/cmo`. Studio is the visible surface of the agent, not a replacement for it.
- **Files on disk.** Brand memory is `brand/*.md`, ops state is SQLite. No cloud dependency. Works offline except for `/cmo` and external providers like Postiz.
- **Agent DX 21/21.** JSON-in / JSON-out, stable error envelope, `?fields=` projection, `?dryRun=true` safety rail, runtime schema at `/api/schema`. Compliance is validated by `studio/tests/agent-dx.test.ts`.

## Develop

Full dev guide in [`docs/DEVELOPER.md`](./docs/DEVELOPER.md). From the repo root:

```bash
bun install                          # wire workspace members
bun run --cwd studio start:studio    # API + dashboard, tagged logs
bun run --cwd studio dev             # Next.js only (127.0.0.1:3000)
bun run --cwd studio dev:all         # API watch + Next.js (127.0.0.1)
bun run --cwd studio server          # Bun API only (127.0.0.1:3001)
bun run --cwd studio test            # unit + server + integration + dx + agent-dx
bun run --cwd studio typecheck       # TypeScript check (tsc --noEmit)
bun run --cwd studio lint:em-dash    # em-dash lint across app, components, lib, bin
bun run --cwd studio test:e2e        # Playwright walkthrough
```

CI runs build, CLI tests, typecheck, hygiene scripts, Studio tests, Studio typecheck, and Studio em-dash lint on every push and PR. User-facing support paths are documented in [`docs/SUPPORT-RUNBOOK.md`](./docs/SUPPORT-RUNBOOK.md) + [`docs/FAQ.md`](./docs/FAQ.md).

## Quality gate

| Check | Command |
|--------------|-------|
| Typecheck | `bun run --cwd studio typecheck` |
| Em-dash lint | `bun run --cwd studio lint:em-dash` |
| Unit + server + integration + DX | `bun run --cwd studio test` |
| CLI test suite | `bun test` (repo root) |
| Agent DX axes (7 x 3) | **21 / 21** (`studio/tests/agent-dx.test.ts`) |

## License

MIT, inherited from the parent `marketing-cli` repo. Postiz (AGPL-3.0) is kept at arm's length via the network boundary; we never import `@postiz/*`.
