# Published Node binary

People who install with `npm i -g marketing-cli` do not run the TypeScript
source with Bun. They run the bundled `dist/cli.js` with Node, where every
`Bun.*` call goes through a compatibility shim in `src/core/runtime-compat.ts`.
A command can pass every test under Bun and still be broken for them, so
changes that touch file access, globbing or subprocesses are proven here.

## Sub-features

- `NODE-1` The bundle starts under Node and prints the package version.
- `NODE-2` `status` under Node returns the same shape as under Bun.
- `NODE-3` File counting works under Node: content files in the project are
  counted, not reported as zero.
- `NODE-4` `doctor` under Node completes and reports `passed`.

## How to get to it (user POV)

- `npm i -g marketing-cli`, then `mktg <command>`; the `mktg` binary is
  `dist/cli.js` with a Node shebang.
- From a checkout: `bun run build`, then `node dist/cli.js <command>`.

## Driving it with control-mktg

Preconditions: the project is set up
(`control-mktg cli --label init -- init --yes --json`), and the bundle is
current. Build it in the checkout first: `bun run build` (writes
`dist/cli.js`, which is ignored by git). Rebuild after every source
change; neither the harness nor doctor checks the bundle. To check an existing
bundle without rebuilding, run `find src -type f -newer dist/cli.js` in the
checkout: any output means it is stale. No output only means no source file is
newer; rebuild anyway if you switched branches since the build.

- **Start under Node (NODE-1):**
  `control-mktg node-cli --label node-version -- --version`
  → `{"version":"<version in package.json>"}`, exit 0.
- **Add a content file:**
  `mkdir -p <run>/project/marketing && echo "# Post" > <run>/project/marketing/post.md`
- **Status under Node (NODE-2, NODE-3):**
  `control-mktg node-cli --label node-status -- status --json --fields health,skills.installed,content.totalFiles`
  → exit 0, `skills.installed` equals the manifest count, and
  `content.totalFiles` is at least 1.
- **Same question under Bun, for comparison:**
  `control-mktg cli --label bun-status -- status --json --fields health,skills.installed,content.totalFiles`
  → the same values as the Node run.
- **Doctor under Node (NODE-4):**
  `control-mktg node-cli --label node-doctor -- doctor --json --fields passed`
  → `{"passed":true}`, and stderr has no `Bun is not defined` or
  `is not a function`.

## Gotchas

- `content.totalFiles` being 0 under Node while Bun reports files means a gap in
  the shim's `Bun.Glob`. It shipped that way in 0.7.0.
- The shim implements only `file`, `write`, `CryptoHasher`, `Glob`, `which`
  and `spawn`. A new `Bun.*` API used in `src/` works under Bun and throws
  under Node. Add it to the shim and to
  `tests/integration/node-runtime-compat.test.ts` in the same change.
- Commands that start a subprocess (`cmo`, `transcribe`, `verify`,
  `update --upgrade`) depend on `Bun.spawn` in the shim. Proving them needs
  the external tool they call; state it when you could not.
- This drives the bundle in place. It does not prove the npm tarball: what
  `files` in `package.json` includes is a separate check
  (`tests/e2e/release/tarball.test.ts` and
  `node scripts/check-installed-studio.mjs`).
- `control-mktg doctor` checks the Bun shim, not the bundle. A passing doctor
  says nothing about whether `dist/cli.js` is fresh.
