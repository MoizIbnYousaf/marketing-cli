# Studio API

Studio's Bun server is the HTTP surface agents use to read and change a
project's marketing state: brand files, content, publishing, activity. The
dashboard is one client of it; `/cmo` driving it with curl is another. It
serves one project, binds to loopback, and requires a bearer token for
everything except a few bootstrap routes.

## Sub-features

- `API-1` `/api/health` answers without a token once the server is usable.
- `API-2` `/api/schema` lists every route without a token.
- `API-3` Every route except the four public ones (`/api/health`,
  `/api/schema`, `/api/help`, `/api/auth/bootstrap`, from `PUBLIC_PATHS` in
  `studio/lib/auth.ts`) returns 401 with a `fix` message when no token is
  sent.
- `API-4` `/api/brand/files` with the token lists the project's brand files.
- `API-5` The asset route refuses hidden files and non-content file types.
- `API-6` The settings route refuses environment keys that are not
  integration keys.

## How to get to it (user POV)

- `mktg studio` starts the API (default port 3001) and the dashboard (3000).
- An agent calls `http://127.0.0.1:<port>/api/...` with
  `Authorization: Bearer <token>`. The token is in
  `~/.mktg/.runtime/studio-token`.
- The dashboard calls the same routes through its own `/api` proxy.

## Driving it with control-mktg

Preconditions: the project is set up
(`control-mktg cli --label init -- init --yes --json`), so there are brand
files to read. Start the API with `control-mktg studio start`; it prints the
base URL.
`control-mktg studio curl` appends `# http <status>` as the last line.

- **Health (API-1):**
  `MKTG_VERIFY_NO_AUTH=1 control-mktg studio curl --label health /api/health`
  → body `{"ok":true,...}` and `# http 200`.
- **Route list (API-2):**
  `MKTG_VERIFY_NO_AUTH=1 control-mktg studio curl --label schema /api/schema`
  → `# http 200`; the body lists route objects with `method` and `path`,
  including `/api/brand/files`.
- **No token (API-3):**
  `MKTG_VERIFY_NO_AUTH=1 control-mktg studio curl --label brand-unauth /api/brand/files`
  → `# http 401`, `error.code` is `UNAUTHORIZED`.
- **Brand files (API-4):**
  `control-mktg studio curl --label brand-files /api/brand/files`
  → `# http 200`, `"ok":true`, and `data` has one entry per file in `brand/`
  (the ten memory files plus `SCHEMA.md`, so 11 on a fresh project), each with
  `name`, `path`, `freshness` and `skill`. `skill` is `null` for files no
  skill owns (`stack.md`, `assets.md`, `learnings.md`, `SCHEMA.md`).
- **Hidden file refused (API-5):** write a marker first:
  `echo 'SECRET=marker-value' > <run>/project/.env.local`, then
  `control-mktg studio curl --label asset-dotfile '/api/assets/file?path=.env.local'`
  → `# http 400`, and the body does not contain `marker-value`.
- **Database refused (API-5):**
  `control-mktg studio curl --label asset-db '/api/assets/file?path=marketing.db'`
  → `# http 400`, message `marketing.db is not a servable content type`.
- **Content file served (control for API-5):**
  `mkdir -p <run>/project/marketing && echo "# Post" > <run>/project/marketing/post.md`, then
  `control-mktg studio curl --label asset-ok '/api/assets/file?path=marketing/post.md'`
  → the file's text and `# http 200`. Without this, a 400 above does not show
  the route serves anything.
- **Non-integration key refused (API-6):**
  `control-mktg studio curl --label env-refused '/api/settings/env?confirm=true' -X POST -H 'content-type: application/json' -d '{"NODE_OPTIONS":"x"}'`
  → `# http 400`, the message names `NODE_OPTIONS`, and
  `<run>/project/.env.local` is unchanged.

Stop the server with `control-mktg studio stop`, or let `cleanup` do it.

## Gotchas

- The server shells out to the CLI, but not through `mktg` on PATH. It runs
  `MKTG_CLI_ROOT` if that is set, otherwise the CLI beside it
  (`../src/cli.ts`, else `../dist/cli.js`) with its own Bun
  (`studio/lib/mktg-command.ts`). PATH `mktg` is only the fallback for a
  standalone Studio with no CLI next to it. The harness unsets
  `MKTG_CLI_ROOT`, so a run always drives this checkout.
- Routes with no dashboard consumer are still product surface: agents call
  them. Check `studio/docs/cmo-api.md` before deciding a route is unused.
- `MKTG_STUDIO_AUTH=disabled` turns the token check off. The harness removes
  it from the environment so recipes always run with auth on. Studio's own
  server tests set it deliberately; do not copy that into a proof.
- The health body's `version` is the marketing-cli `package.json` version
  (`studio/lib/studio-version.ts`), not
  `studio/package.json`. Compare it with the checkout, not a number here.
- `marketing.db` appears in the project root when the server boots. That is
  expected, and the asset route must refuse to serve it.
- This file covers the API only. The dashboard is started by `mktg studio`
  through `next dev`, which writes a `.next` directory inside the checkout;
  it is verified by the Playwright specs, not here.
