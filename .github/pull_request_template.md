## What

<!-- Brief description of the change -->

## Checklist

- [ ] `(cd blood && blood pkg fetch)` (on fresh clone) and `./blood/check.sh` pass (`blood check`, `./blood/lint.sh`, `blood test`, and binary builds)
- [ ] Hygiene guards pass (`check-versions.mjs`, `check-em-dash.mjs`, `check-json-duplicates.mjs`, `check-hidden-content.mjs`, `derive-counts.cjs --check`, `verify-bundle.mjs --source-only`, `bun scripts/check-brand-io.ts`)
- [ ] Blood asset stamps and script checks pass (`sh blood/pack-stamps.sh`, `sh -n scripts/install-linux.sh`, `node --check rex/mktg-radar-open`)
- [ ] Rex SHM C tests pass under ASan/UBSan (`clang -Iblood/app -Wall -Wextra -Werror -fsanitize=address,undefined scripts/test-rex-shm.c -lz -o /tmp/test-rex-shm && /tmp/test-rex-shm`)
- [ ] `./blood/bin/mktg doctor --json` passes
- [ ] No hardcoded skill counts (read from `skills-manifest.json` or sync with `node scripts/derive-counts.cjs`)
- [ ] Skill changes: `mktg skill validate <path> --json` and `bun scripts/check-brand-io.ts` pass
- [ ] `--dry-run` output attached (if applicable)
