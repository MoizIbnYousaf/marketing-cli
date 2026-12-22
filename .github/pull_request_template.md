## What

<!-- Brief description of the change -->

## Checklist

- [ ] `bun run build` succeeds (run before `bun test`)
- [ ] `bun test` and `node --test tests/assets/creative-review-images.test.node.cjs` pass
- [ ] `bun x tsc --noEmit` clean
- [ ] Hygiene checks pass (`check-versions.mjs`, `check-em-dash.mjs`, `check-json-duplicates.mjs`, `check-hidden-content.mjs`, `derive-counts.cjs --check`, `verify-bundle.mjs`)
- [ ] Studio checks pass (`bun run --cwd studio test`, `bun run --cwd studio typecheck`, `bun run --cwd studio lint:em-dash`)
- [ ] `mktg doctor --json` passes
- [ ] No hardcoded skill/agent counts (read from manifest)
- [ ] Skill changes: `mktg skill validate <path> --json` and `bun scripts/check-brand-io.ts` pass
- [ ] `--dry-run` output attached (if applicable)
