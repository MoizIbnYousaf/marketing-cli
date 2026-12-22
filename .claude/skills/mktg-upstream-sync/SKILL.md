---
name: mktg-upstream-sync
description: Check the parts of marketing-cli that depend on other projects, which are the Postiz and OpenSEO catalog pins, skills ported from other libraries, and API or model names quoted in skills. Use when asked whether a pin is current, to bump one, or after a vendor ships a breaking change.
---

# Keep upstream facts current

No skill is a verbatim mirror today, so there is no drift detector. If one is
added, `CLAUDE.md` ("Upstream-Mirrored & Clean-Room Delegated Skills") has the
contract.

## Catalog pins

`catalogs-manifest.json` pins `version_pinned` for Postiz and OpenSEO. Compare:

```sh
gh api repos/gitroomhq/postiz-app/releases/latest --jq .tag_name
gh api repos/every-app/open-seo/releases/latest --jq .tag_name
```

A bump claims that our client works with that release. Read the notes between the
two versions for the endpoints we call (`src/core/publish/postiz/` for Postiz,
`skills/openseo/` for OpenSEO), run the adapter tests, then change the pin here
and in the `CLAUDE.md` table together. Postiz is AGPL: raw HTTP only, never its
npm package.

## Ported skills

`THIRD_PARTY_NOTICES.md` names each source and licence. It ships in the package,
so add a section when you port from a new source. Do not carry over sponsor or
affiliate recommendations.

## Names quoted in skills

Skills quote model IDs, commands, endpoints, prices and platform limits, and
nothing detects when one retires. When a vendor announces a change:

```sh
grep -rn "<name>" skills src studio --include="*.md" --include="*.ts"
```

Prefer wording that survives the next change: name the capability and point at
the vendor's current list.

Finish with step 4 of [mktg-skill-change](../mktg-skill-change/SKILL.md) and a
`CHANGELOG.md` entry.
