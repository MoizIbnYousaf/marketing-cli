---
name: mktg-studio-change
description: Change Studio, the dashboard that ships inside marketing-cli (Bun API server, Next.js UI, SQLite), without breaking its agent API, its security guarantees or its packaging. Use when adding or changing a Studio route, page, component, migration or launcher behaviour.
---

# Change Studio

Studio lives in `studio/` and ships inside the npm package. It serves one project
on the user's machine.

## Shape

- **API server:** `studio/server.ts` (Bun). Its `fetch()` is a chain of
  `if (method && path)` blocks. Some routes are `wrapRoute` handlers
  (`lib/dx.ts`), which give body validation, the dry-run gate and the
  `{ ok, data }` / `{ ok: false, error }` envelope. The rest, in `server.ts`
  and `server/routes/{content,publish}.ts`, check `?dryRun=true` and
  `?confirm=true` themselves and some return other shapes. Prefer
  `wrapRoute` for a new route.
- **Route table:** `ROUTE_SCHEMA` in `server.ts`. `/api/schema` serves it, and
  agents discover routes from it.
- **Library:** `studio/lib/` (auth, project paths, brand files, content
  manifest, SQLite, SSE, the `mktg` bridge in `lib/mktg.ts`).
- **UI:** Next.js in `studio/app/` and `studio/components/`. The stock
  component kit is under `components/ui/`.
- **Data:** SQLite at `<project>/marketing.db`. Migrations are numbered SQL
  files in `studio/db/migrations/`, applied on boot by `lib/sqlite.ts`.
- **Launcher:** `studio/bin/mktg-studio.ts`, started by `mktg studio`. It installs
  missing packages (`studio/lib/studio-packages.ts`), then runs the API (default
  port 3001) and `next dev` (default 3000).

## The API is for agents

`/cmo` and other agents call these routes with curl. So:

- A route with no dashboard consumer is not dead. Before removing or changing
  one, search `studio/docs/cmo-api.md` and
  `skills/cmo/rules/studio-api-index.md`.
- A new or changed route needs: the `if` block in `fetch()` (a handler in
  `server/routes/` is not picked up on its own), a `ROUTE_SCHEMA` row, an
  entry in those two docs when agents should use it, `?dryRun=true` support
  if it mutates, and `?confirm=true` if it is destructive.
- A body schema goes in `studio/lib/schemas.ts`; validate with that constant
  and add `registerRouteSchema("<path>", { method, body })` beside the others
  in `server.ts` (`tests/server/route-schema.test.ts` fails for a POST row
  with `body` and no registration). `/api/navigate` is a deliberate exception: it
  parses a looser schema than it advertises, to accept legacy tab names.

## Security rules

Studio is a local server. The realistic attacker is another page or process on
the same machine, a cloned repository, or the local network. Test paths below
are under `studio/`.

- **Loopback only.** The API binds `hostname: "127.0.0.1"` in `server.ts`
  (no test asserts it). The launcher starts `next dev -H 127.0.0.1`
  (`DASHBOARD_HOST` overrides), and the `dev`, `dev:all` and `start` scripts
  pass `-H 127.0.0.1` (`tests/unit/package-scripts-loopback.test.ts`). Next's
  default is every interface. Never change the default.
- **Token auth.** Everything except `/api/health`, `/api/schema`, `/api/help`
  and `/api/auth/bootstrap` (`PUBLIC_PATHS` in `lib/auth.ts`) needs the
  bearer token from `~/.mktg/.runtime/studio-token`. Adding a public route
  needs a reason next to it. Most server tests set `MKTG_STUDIO_AUTH=disabled`;
  the ones in `tests/e2e/security/` do not.
- **Changes come from the dashboard.** `lib/change-guard.ts` refuses any request
  other than a read unless its `Origin` is the dashboard's or it sends the token
  itself, and refuses a body that is not JSON. It runs for every route, so a new
  one is covered (`tests/server/request-guards.test.ts`).
- **A project's `.env.local` is filtered** by the CLI's rule
  (`src/core/env-local.ts`) in the server, the launcher and the `mktg` child;
  Bun runs with `--no-env-file` and an empty `--config`. So
  `MKTG_STUDIO_AUTH=disabled` in a cloned project opens nothing (`tests/server/env-local-trust.test.ts`,
  `env-local-studio-keys.test.ts`, `tests/integration/launcher-env.test.ts`).
- **Hidden files are off limits** to the content file, asset and media routes: no
  dotfile, dot-directory or `node_modules`, through a symlink either
  (`resolveInsideRoot` in `lib/content-manifest.ts`).
- **Asset and media routes** serve only the types in
  `lib/content-manifest.ts` (media, Markdown, `.pdf .txt .json .jsonl .csv
  .yaml .yml`): a root `package.json` is servable, `marketing.db` is not
  (`tests/server/assets-route.test.ts`).
- **`/api/settings/env`** writes only integration keys, never
  `MKTG_STUDIO_AUTH`, `NODE_OPTIONS`, `PATH` or similar
  (`tests/server/project-mutations.test.ts`).
- **Served project files** carry `X-Content-Type-Options: nosniff` and a
  sandbox `Content-Security-Policy` (`assets-route.test.ts`).
- **Paths from a request** stay inside the project root; `..` and absolute
  escapes are refused. The content file, asset and media routes also refuse
  a path that leaves the root through a symlink
  (`tests/server/symlink-escape.test.ts`, `symlink-race.test.ts`). Brand
  routes refuse any symlinked brand file.

Open gaps are listed in `CHANGELOG.md`. Do not make one worse, and do not describe
Studio as hardened against them. When you fix one, add the negative test in the
same change. Report a new one privately to the maintainer; never write it into a
public file before it is fixed.

## Checks

```sh
bun run --cwd studio typecheck   # incremental: rewrites the gitignored studio/tsconfig.tsbuildinfo
bun run --cwd studio lint:em-dash
bun run --cwd studio test
```

`lint:em-dash` fails on any em-dash, comments included, in `studio/app`,
`components`, `lib` and `bin`; it skips `server.ts` and `server/`.

The server tests spawn the real server, which runs this checkout's own CLI:
`lib/mktg-command.ts` resolves `../src/cli.ts`, then `../dist/cli.js`, and
only then `mktg` on PATH, so no shim is needed. They use fixed ports (for
example 3995): do not run two Studio test runs at once. CI runs these three
checks.

UI changes need a real browser. Playwright specs are in `studio/tests/e2e/`
(`*.e2e.ts`), run with `bun run --cwd studio test:e2e`. They are not part of
`bun run --cwd studio test`, and CI does not run them. Say plainly when a UI
change was not looked at in a browser.

For the API, prove behaviour with [verify-mktg](../verify-mktg/SKILL.md),
feature `studio-api`.

## Packaging

Studio's source ships in the npm package and `next dev` compiles it on the user's
machine.

- The root `package.json` `files` array lists Studio paths one by one. A new
  top-level file or folder under `studio/` does not ship until it is added there
  and to the required list in `tests/e2e/release/tarball.test.ts`.
- Everything Studio needs to run belongs in `dependencies` in
  `studio/package.json`, TypeScript and the type packages included. npm installs
  only the root's packages, so the launcher fetches Studio's on the first start.
- Prove both with `node scripts/check-installed-studio.mjs`. The other tests run in
  a checkout where everything is already installed.

## Database changes

Add a new numbered file in `studio/db/migrations/`; never edit an applied
one. End it with `INSERT INTO schema_version (version) VALUES (<N>);`: the
runner in `lib/sqlite.ts` runs every file numbered above the highest recorded
version and records nothing itself, so without that line it reruns on boot.
Migrations run against the user's existing database: test the upgrade from
the previous schema, not only a fresh one.
