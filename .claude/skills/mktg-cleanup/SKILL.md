---
name: mktg-cleanup
description: Find and remove dead or stale code in marketing-cli without deleting anything that is still reached by a string, a doc, a test harness or the published package. Use when asked to clean up, remove unused code, find dead code, or prune stale files.
---

# Remove dead code safely

In this repo a lot of code is reached in
ways an import graph cannot see: by route path, by registry key, by a manifest,
by Markdown that tells an agent to call it. Static analysis produces leads.
Deleting needs a second, different check.

## 1. Collect leads

From the checkout root, with dependencies installed. Run the lines one at a time: knip (the dead-code analyser)
exits 1 whenever it has findings, which is normal, and prints "Saved lockfile"
for its own temporary install without touching the checkout's `bun.lock`.

```sh
OUT="$(mktemp -d)"
bunx knip@5 --config .claude/skills/mktg-cleanup/knip.json --no-progress --reporter compact > "$OUT/knip.out"
bun .claude/skills/mktg-cleanup/scripts/classify-unused-exports.ts . "$OUT/knip.out" "$OUT/unused-exports.json"
```

The config treats the CLI entry, `scripts/`, `studio/scripts/`, tests and
Playwright specs as entry points, so none of those is ever reported unused.

- **Unused files:** real leads.
- **Unused dependencies and devDependencies:** leads, with known false
  positives below.
- **Unlisted dependencies, Unresolved imports:** ignore. They resolve through
  another dependency (`playwright` via `@playwright/test`, `postcss` via
  `@tailwindcss/postcss`, `bun-types` via `@types/bun`).
- **Unused exports:** mostly noise. The classifier asks the TypeScript
  language service for real references, prints a count per verdict and the
  `dead` rows, and writes every row to the JSON file.
  - `dead`: no reference at all. A lead.
  - `local-use`: used in its own file; only `export` is unnecessary. Leave it.
  - `re-export`: an `export { X }` line. X is in use; the references point at
    X. If nothing imports X from this file, the line can go; X's declaration
    stays.
  - `used-elsewhere`: referenced from another file. Only seen in the
    test-only pass below.
  - `no-source`, `declaration-not-found`: check by hand.

Not analysed at all: everything under `skills/` (Markdown and code files),
shell scripts, docs and manifests. For those, and for whether a script is
still needed, search by name.

**Code used only by its own test** never shows up, because tests are entry
points. Rerun without them and list rows referenced only from tests:

```sh
node -e 'const c=require(process.argv[1]);for(const w of Object.values(c.workspaces))w.entry=w.entry.filter(e=>!/^tests|playwright/.test(e));c.workspaces.studio.project.push("!tests/**");require("fs").writeFileSync(process.argv[2],JSON.stringify(c,null,1))' .claude/skills/mktg-cleanup/knip.json "$OUT/knip-notests.json"
bunx knip@5 --config "$OUT/knip-notests.json" --no-progress --reporter compact > "$OUT/knip-notests.out"
bun .claude/skills/mktg-cleanup/scripts/classify-unused-exports.ts . "$OUT/knip-notests.out" "$OUT/notests.json"
node -e 'for(const r of require(process.argv[1]))if(r.refs.length&&r.refs.every(f=>/^(studio\/)?tests\//.test(f)))console.log(r.file+" :: "+r.name)' "$OUT/notests.json"
```

It is approximate (8 references kept per row), and many
are helpers exported for tests on purpose; read each before deleting.

## 2. Try to prove each lead is used

For every candidate, look for a use the import graph cannot show:

| Reached by | Where to look |
| --- | --- |
| Route path | `ROUTE_SCHEMA` in `studio/server.ts`, `studio/docs/cmo-api.md`, `skills/cmo/rules/studio-api-index.md` |
| Command or subcommand name | `src/core/command-registry.ts`, the help text in `src/cli.ts`, `CONTEXT.md` |
| Manifest | `skills-manifest.json` (including `redirects`), `agents-manifest.json`, `catalogs-manifest.json`, plugin manifests |
| Glob or directory scan | `Bun.Glob`, `readdir`, the installer copying a whole skill folder |
| Package contents | `files` in `package.json`, `tests/e2e/release/tarball.test.ts` |
| Instructions to an agent | any `SKILL.md`, `rules/`, `references/` or `modes/` file naming the file; `upstream.json` mirror lists |
| Import-time side effect | a module-level initialiser that runs when the file loads |
| Tests and CI | `tests/`, `studio/tests/`, `.github/workflows/` |
| Documented manual use | a `REPORT.md` or README that tells a maintainer to run it |

If you cannot establish that something is unused, keep it.

## Known false positives

These look dead and are not. Each was nearly deleted once.

- **Studio routes with no dashboard consumer.** The API is for agents; the
  routes are documented in the agent API docs and some read real tables.
- **`studio/app/dev-test/`.** The harness page two Playwright specs render.
- **`studio/tests/e2e/perf/run-lighthouse.ts` and the `lighthouse`
  devDependency.** Run by hand, as its report documents; it calls
  `node_modules/.bin/lighthouse` by path.
- **`tailwindcss`, `tw-animate-css`, `@tailwindcss/postcss`.** Used from CSS
  and PostCSS config, not from an import.
- **`typescript` and the type packages in Studio's `dependencies`.** `next dev`
  compiles Studio on the user's machine.
- **`src/` in the npm package.** Studio imports from `src/core/`.
- **Unused exports inside `studio/components/ui/` files.** Stock kit files.
  Unused parts of a file that is imported (`CardHeader`, `SheetFooter`,
  `SidebarMenuSub`) stay. A ui file with no importer at all is a real lead.
- **The `ai-agent-skills` delegation and the standalone `mktg-studio`
  fallbacks.** Opt-in or documented compatibility paths.
- **A count that looks wrong.** "N marketing skills" one below the number of
  skills in `skills-manifest.json` is the project's rule: the `/cmo`
  orchestrator is not counted. `scripts/derive-counts.cjs` computes both
  numbers; read it rather than trusting a figure.

## 3. Decide what kind of removal it is

- **Dead code:** unreferenced files, exports, imports, dependencies. Delete.
- **Stale reference:** code or docs naming something that no longer exists.
  Fix the reference.
- **Product surface:** a command in the registry, a documented route, a skill.
  Not yours to delete in a cleanup. Report it and let the maintainer decide.

A function referenced only by its own test is dead in the product. Delete the
function and that test together, and say so.

## 4. Remove and prove

- Delete whole files with `git rm`. For a symbol, remove the declaration and
  anything that existed only to serve it, then re-run step 1: removals expose
  more dead code.
- After each batch: `bun x tsc --noEmit`, `bun run --cwd studio typecheck`,
  `bun test tests`, the Studio suite, `bun run build`. Then run the changed test
  files on their own.
- When a dependency goes, run `bun install` so `bun.lock` follows, and remove
  its entries from config such as `optimizePackageImports` in
  `studio/next.config.ts`.
- When a shipped file goes, update `files` in `package.json` and the tarball
  test.
- Commit dead-code removal separately from behaviour changes, and list in the
  message what was kept on purpose.

## 5. Report

What was deleted and how it was shown to be unused; what looked dead and was
kept, with the use that was found; what is product surface and waits on a
decision; and which checks ran.
