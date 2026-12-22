---
name: mktg-release
description: Prepare and cut a marketing-cli release safely, from "what is unreleased" through version bump, changelog, npm publish, tag and the website. Use when asked to release, ship a version, publish to npm, check what is on npm, or explain why npm is behind main.
---

# Release marketing-cli

Merging to `main`, publishing to npm and pushing a tag each need the
maintainer's explicit go-ahead in the current conversation. Preparing and dry
runs do not. A published version can never be reused.

## 1. What is unreleased

```sh
git fetch --tags origin
npm view marketing-cli version gitHead
git log --oneline "$(npm view marketing-cli gitHead)"..origin/main
```

Every user-visible change belongs in `CHANGELOG.md`. For a change that could
break a script, run the old and new versions side by side and write down what
differs. New commands, skills or agents make a minor; so does a changed output
or exit code while the version is below 1.0, with a note at the top.

## 2. Bump

On a branch from `main`:

- Turn `## Unreleased` into `## [<version>] - <date>`.
- Set the version in `package.json` and the manifests listed in
  `src/core/release-manifests.ts`.
- Find the places no script covers: `git grep -nF "<old version>"`. Skip
  history, such as old changelog entries.

`bun run src/cli.ts release <bump> --dry-run --json` shows the plan without
writing. `--skip-publish` instead of `--dry-run` runs the tests, bumps, commits
and tags locally in one step; use it when `main` takes direct commits.

## 3. Prove it

- [mktg-checks](../mktg-checks/SKILL.md): every check, both suites.
- [verify-mktg](../verify-mktg/SKILL.md): at least `init-and-health`,
  `node-binary` and `studio-api`.
- `node scripts/check-installed-studio.mjs`. Versions 0.7.0 and 0.9.0 passed
  every other test and shipped a Studio that could not start.
- An upgrade from the published version in a throwaway `HOME`:
  `mktg update`, then `mktg doctor`.
- CI green on the pull request.

## 4. Publish

Publish to npm first, then push the tag. The Release workflow
(`.github/workflows/release.yml`) sees the version on npm, skips its own publish
and creates the GitHub release.

```sh
git switch main && git pull --ff-only
npm publish --dry-run --ignore-scripts=false
npm publish --ignore-scripts=false
```

`--ignore-scripts=false` matters where npm is set to ignore scripts: without it
`dist/` is not rebuilt. npm can take a few minutes to show the new version, so
check again before publishing a second time.

```sh
git tag -a v<version> -m "marketing-cli <version>" && git push origin v<version>
```

Letting the workflow publish needs a trusted publisher on npmjs.com (GitHub
Actions, `MoizIbnYousaf/marketing-cli`, `release.yml`). It was not set up when
0.8.0 tried: npm answered E401. With it, the workflow stages the version and the
maintainer approves it on npmjs.com.

Never delete or move a pushed tag. A bad release is fixed by a new patch.

## 5. Confirm

- `npm view marketing-cli version gitHead` shows the version and the commit.
- `gh release view v<version>` exists.
- A clean install works. `HOME` must be set, because the install copies skills
  into it:

  ```sh
  T=$(mktemp -d) && mkdir "$T/home" "$T/project"
  HOME="$T/home" npm i -g --prefix "$T/prefix" marketing-cli@<version>
  cd "$T/project" && HOME="$T/home" "$T/prefix/bin/mktg" --version --json
  ```
- `npm pack marketing-cli@<version>`, then
  `node scripts/check-installed-studio.mjs <file>`.
- The website: its repository, `MoizIbnYousaf/mktg-site`, has a
  `mktg-site-sync` skill. That is a separate go-ahead.
