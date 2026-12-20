# Third-party notices

marketing-cli is MIT licensed (see [LICENSE](LICENSE)). Parts of it are derived
from other open-source work. The notices those licenses require are reproduced
here and ship in the npm package.

## Marketing Skills by Corey Haines

- Source: https://github.com/coreyhaines31/marketingskills
- License: MIT

Several skills began as adaptations of skills in this library and still contain
portions of its text, in the skill body or in files under `references/`:

| marketing-cli skill | Upstream skill it draws on |
|---|---|
| `churn-prevention` | `churn-prevention` |
| `pricing-strategy` | `pricing`, `offers` (`saas-offers.md`, `guarantee-design.md`, `scarcity-urgency.md`, value-equation/diagnostic loop) |
| `competitor-alternatives` | `competitors` |
| `referral-program` | `referrals` |
| `launch-strategy` | `launch` |
| `seo-audit` | `seo-audit`, `schema`, `site-architecture` |
| `free-tool-strategy` | `free-tools` |
| `page-cro` | `cro` (earlier `page-cro`) |
| `marketing-psychology` | `marketing-psychology` |
| `direct-response-copy` | `cold-email`, `copy-editing` |
| `seo-content` | `programmatic-seo` |
| `cmo` | `marketing-ideas` (`references/ideas-library.md`), `analytics` (earlier `analytics-tracking`; `references/analytics-guide.md`) |
| `conversion-tracking` | `conversion-tracking` (scripts, snippets, GTM recipes; paid-partner promos removed) |
| `reverse-engineer-marketing` | `reverse-engineer-marketing` (`scripts/teardown.mjs`, references) |
| `marketing-loops` | `marketing-loops` |
| `ai-seo` | `ai-seo` (`scripts/check-ai-crawlers.mjs`) |
| `social-campaign` | `social` (`references/x-algorithm.md`) |
| `creative` | `ad-creative` (`assets/creative-review-template.html`) |
| `attribution` | `attribution` (adapted to `brand/*.md`; GitHub tool-registry links removed) |
| `ab-testing` | `ab-testing` (adapted to `brand/*.md`) |
| `ads` | `ads` (adapted to `brand/*.md`; AdPlug, Magister, Ploy promos and pt-BR medical CFM block removed) |

Twelve standalone zero-dependency Node CLIs from `tools/clis/` in the same MIT repository (`google-search-console.js`, `ga4.js`, `plausible.js`, `dub.js`, `beehiiv.js`, `kit.js`, `paddle.js`, `resend.js`, `google-ads.js`, `meta-ads.js`, `tolt.js`, `dataforseo.js`) are also covered by this MIT notice (`Copyright (c) 2025 Corey Haines`).

The first nine are the entries marked `"source": "v1"` in `skills-manifest.json`.
The content has since been rewritten to this project's skill contract (brand
memory under `brand/`, no skill-to-skill calls) and has diverged from upstream.

```text
MIT License

Copyright (c) 2025 Corey Haines

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 5dive (`lodar/caveman-marketing`)

- Source: https://github.com/lodar/caveman-marketing (via `coreyhaines31/marketingskills` PR #893)
- License: MIT (Copyright (c) 2026 5dive)

`skills/page-cro/scripts/screen-counts.mjs` preserves the embedded MIT license notice from `lodar/caveman-marketing`.

## trx by Crafter Station

- Source: https://github.com/crafter-station/trx
- License: MIT (Copyright (c) 2026 Crafter Station)

`mktg transcribe` ports parts of trx. See
[src/commands/ATTRIBUTION.md](src/commands/ATTRIBUTION.md) for the file-level
mapping.

## ConversionKit

- Source: https://github.com/ConversionKit/conversion-tracking
- License: MIT

Detection snippets and GTM recipes under `skills/conversion-tracking/assets/` are adapted from ConversionKit (MIT).

## Exa agent skills by Exa Labs

- Source: https://github.com/exa-labs/agent-skills
- License: MIT (Copyright (c) 2026 Exa Labs, Inc.)

| marketing-cli skill | Upstream skill it draws on |
|---|---|
| `competitive-intel` | `references/exa.md` (distilled from Exa search/contents docs) |
| `lead-generation` | `skills/lead-generation` |

## Higgsfield skills by Higgsfield AI

- Source: https://github.com/higgsfield-ai/skills
- License: MIT (Copyright (c) 2026 Higgsfield AI)

| marketing-cli skill | Upstream skill it draws on |
|---|---|
| `higgsfield-generate` | `higgsfield-generate` (includes Soul photo/troubleshooting references) |

## Typefully agent skills by Typefully

- Source: https://github.com/typefully/agent-skills
- License: MIT (Copyright (c) 2025 Typefully)

| marketing-cli skill | Upstream skill it draws on |
|---|---|
| `typefully` | `skills/typefully` |

## ElevenLabs skills by ElevenLabs

- Source: https://github.com/elevenlabs/skills
- License: MIT (Copyright (c) 2024 ElevenLabs)

| marketing-cli skill | Upstream skill it draws on |
|---|---|
| `text-to-speech` | `text-to-speech` |

## Mirrored skills

Skills mirrored from other repositories record their source in an
`upstream.json` next to the skill and credit it in an attribution footer in
their `SKILL.md`.
