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
| `cmo` | `analytics` (earlier `analytics-tracking`; `references/analytics-guide.md`). Its list from `marketing-ideas` no longer ships |
| `conversion-tracking` | `conversion-tracking` (scripts, snippets, GTM recipes; paid-partner promos removed) |
| `reverse-engineer-marketing` | `reverse-engineer-marketing` (`scripts/teardown.mjs`, split into `scripts/teardown/`; references) |
| `marketing-loops` | `marketing-loops` |
| `ai-seo` | `ai-seo` (its check of AI crawlers, now `blood/core/aeo/readers.blood`) |
| `social-campaign` | `social` (`references/x-algorithm.md`) |
| `creative` | `ad-creative` (`assets/creative-review-template.html`) |
| `attribution` | `attribution` (adapted to `brand/*.md`; GitHub tool-registry links removed) |
| `ab-testing` | `ab-testing` (adapted to `brand/*.md`) |
| `ads` | `ads` (adapted to `brand/*.md`; AdPlug, Magister, Ploy promos and pt-BR medical CFM block removed) |

Twelve standalone zero-dependency Node CLIs from `tools/clis/` in the same MIT repository (`google-search-console.js`, `ga4.js`, `plausible.js`, `dub.js`, `beehiiv.js`, `kit.js`, `paddle.js`, `resend.js`, `google-ads.js`, `meta-ads.js`, `tolt.js`, `dataforseo.js`) are also covered by this MIT notice (`Copyright (c) 2025 Corey Haines`). See [tools/clis/LICENSE](tools/clis/LICENSE) and [tools/clis/manifest.json](tools/clis/manifest.json).

The first nine rows above are the entries from `coreyhaines31/marketingskills` marked `"source": "v1"` in `skills-manifest.json` (`remotion-video` also carries `"source": "v1"` in the manifest, but is an original clean-room skill in this repository, not derived from Corey Haines' library).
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

`mktg transcribe` ports parts of trx into `blood/core/film/transcribe.blood`.

## ConversionKit

- Source: https://github.com/ConversionKit/conversion-tracking
- License: MIT

Detection snippets and GTM recipes under `skills/conversion-tracking/assets/` are adapted from ConversionKit (MIT).

## Exa agent skills by Exa Labs

- Source: https://github.com/exa-labs/agent-skills
- License: MIT (Copyright (c) 2026 Exa Labs, Inc.)

| marketing-cli skill | Upstream skill it draws on |
|---|---|
| `lead-generation` | `skills/lead-generation` (its first version; since rewritten for Firecrawl) |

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

## Compound Engineering Plugin (Architectural Inspiration)

- Source: https://github.com/everyinc/compound-engineering-plugin
- License: MIT

Compound Engineering Plugin informed architectural patterns in `marketing-cli`, including Compound Pack frontmatter headers (`applies_when`, `status`, `evidence`) and compounding knowledge workflows documented in `brand/SCHEMA.md`. No source code is vendored from that repository.

## Marketing Studio Fonts and Icons

Bundled in `blood/app/fonts/` (and `Resources/fonts/` in release archives and platform npm packages) for the native Studio window. The texts of the Open Font and ISC/MIT licenses are [at the end](#license-texts):

| Part | Source | License | Copyright |
|---|---|---|---|
| Inter 4.001, cut into static faces (`blood/app/fonts/{text,strong,mark,hello,title,lead,loud,slant,hidden}.ttf`) | https://github.com/rsms/inter | SIL Open Font License 1.1 | Copyright 2016 The Inter Project Authors |
| Icon shapes (`blood/app/fonts/signs.ttf`), some drawn after Lucide | https://github.com/lucide-icons/lucide | ISC, with portions from Feather under MIT | Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026. |

## Slop Sans (`context-dot-dev/slopsans`)

- Source: https://github.com/context-dot-dev/slopsans
- License: SIL Open Font License 1.1, in full in `blood/core/words/OFL.txt`
- Slop Sans by Context.dev, based on Inter. Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter)

`blood/core/words/slop-sans.woff2` is a changed version of their font: cut to
Latin letters and to the rules that underline phrases. Its score of a whole text
is left out, with the models it is made from. The repository names no license
for its code, so none of it is here: `blood/core/words/stock.blood` was written for
this project and reads the rules from the font file.

## Find References by Julien Thibeaut

- Source: https://github.com/ibelick/skills (`find-references`)
- License: MIT (Copyright (c) 2026 Julien Thibeaut)

The canvas of `mktg teardown` and the way the `marketing-teardown` skill chooses its pictures follow the idea of this skill: columns by what the pieces have in common, each piece chosen by eye and linked to its source. The code is our own.

## OpenSEO (`every-app/open-seo`)

- Source: https://github.com/every-app/open-seo (v0.1.37)
- License: MIT

These files follow OpenSEO's source, rewritten for a command that runs on the
person's own computer:

| File | What it follows |
|---|---|
| `blood/core/site/address.blood` | How addresses are compared, and which private ones are refused, in Blood |
| `blood/core/site/visit.blood` | Reading a page, with each redirect checked, in Blood |
| `blood/core/site/page.blood` | What is read from a page (including separate HTML vs header canonicals, outgoing/nofollow links, Open Graph tags, and `hreflang`), in Blood |
| `blood/core/seo/checks.blood`, `faults.blood` | Which faults are looked for (including `canonical-conflict`, `canonicalized-page`, `no-outgoing-links`, `broken-page`, `rate-limited-page`, and `redirect-loop`), and which keeps quiet when another says the same, in Blood |
| `blood/core/seo/report.blood`, `report_html.blood`, `look.blood` | How its reports are laid out: the first change comes first, at most three steps, each page counted once by its worst fault, closed tables open on paper, the day beside each number, and a list of what nobody established, in Blood |
| `blood/core/seo/indexnow.blood` | IndexNow key verification statuses, endpoint list, and fallback order (`IndexNowService.ts`), in Blood |
| `blood/core/sources/searches.blood` | The questions to DataForSEO (including `cpc`, `keyword_overview/live`, and `serp_competitors/live`), and how its answers are read, in Blood |
| `blood/core/sources/ai_answers.blood` | The answers of AI engines and their sources, in Blood |
| `blood/core/aeo/engines.blood` | The countries Claude can search the web from (`prompt-search-countries.ts`), in Blood |
| `blood/core/aeo/trend.blood` | When two checks can be compared at all, and how much has to be there for it (`aiVisibilityTrend.ts`), in Blood |

```text
MIT License

Copyright (c) 2026 Ben Senescu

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

## openaeo (`wespreadjam/openaeo`)

- Source: https://github.com/wespreadjam/openaeo
- License: MIT
- Copyright (c) 2026 openaeo contributors

The MIT text under [OpenSEO](#openseo-every-appopen-seo) applies word for word,
with this copyright line. None of its Python ships. These files follow it:

| File | What it follows |
|---|---|
| `blood/core/aeo/text.blood`, `score.blood` | `score_answers.py`: names matched by whole words with links blanked first, place by first mention, and brands nobody follows |
| `blood/core/aeo/score.blood` | Also: who is recommended first, who each answer picks, and answers that pick nobody |
| `blood/core/aeo/fixes.blood` | The reasons for a loss, and fixes in the order of how many questions they move |
| `blood/core/aeo/own.blood`, `paste.blood` | Asking Claude Code from an empty folder, and one file of questions to ask in an app by hand |
| `blood/core/aeo/readers.blood`, `look.blood` | Which readers of AI fetch for answers and which collect to learn, and what became of the pages that answers cite |
| `blood/core/aeo/report.blood` | `audit-report-founders-can-act-on.md`: the order of the report, what to do before the numbers, and what was not checked at the end |
| `skills/ai-seo/references/evidence.md` | `jam-data.md`, `site-readiness.md` and `engines-and-collection.md`: the figures of Jam's audits, each named as Jam's |
| `skills/ai-seo/references/developer-tools.md` | `devtools.md`: the tests with coding agents |
| `skills/ai-seo/references/visits.md` | `measure.md`: what counts as a visit from AI, and where to see it |
| `skills/ai-seo/` | How to write the questions, ask Claude from an empty folder, and correct a wrong fact |

## AI Marketing Skills by Single Grain

- Source: https://github.com/ericosiu/ai-marketing-skills
- License: MIT
- Copyright (c) 2026 Single Grain

The MIT text under [OpenSEO](#openseo-every-appopen-seo) applies word for word,
with this copyright line. The ideas below follow its skills, in our own words.
None of its text or scripts ship.

| File | Follows its skill | The idea |
|---|---|---|
| `skills/seo-content/references/serp-analysis-format.md` | `page-gap-rebuild` | One table of who covers what, filled in before the own page is read, and rows chosen by who has them |
| `skills/seo-content/SKILL.md` (Content Refresh Mode), `skills/seo-content/scripts/what_got_lost.py` | `page-gap-rebuild` | The old page stays beside the new one, and everything that is gone is listed |
| `skills/cmo/rules/grow.md`, `skills/cmo/rules/studio-posts.md` | `packaging-youtube-thumbnails` | A post is compared with the middle of earlier ones before anything is said about it, and recent posts are read before a new one is written |
| `skills/create-skill/` | `reimagine-work` | A new agent tries a skill it has never seen |

## lavish-axi (`kunchenguid/lavish-axi`)

- Source: https://github.com/kunchenguid/lavish-axi (0.1.103)
- License: MIT
- Copyright (c) 2026 Kun Chen

The MIT text under [OpenSEO](#openseo-every-appopen-seo) applies word for word,
with the copyright line above. These files follow its script for a page that is
being looked at, its layout audit, its attachments and its server, rewritten for
Blood and its browser scripts:

| Here | There | What |
|---|---|---|
| `blood/core/page/look.js` | `artifact-sdk.js` | Unique element selector and layout audit checks (cut off, covered, too wide, out of reach, wait until settled, double measurement) |
| `blood/server/in-page.js` | `artifact-sdk.js` | In-page word and element marking, grapheme-safe clipping, click interception, and closed shadow root outlines |
| `blood/core/made/files.blood` | `artifact-path.js`, `server.js` | HTML extension check and real-path validation before opening a file |
| `blood/server/made.blood`, `blood/server/shut.blood` | `server.js` | Sandboxed Content-Security-Policy serving for generated pages |
| `blood/core/requests_pictures.blood`, `blood/core/posts_media.blood` | `attachment-store.js` | Content-addressed picture attachments, magic-byte sniffing, owner-only permissions, and storage cap eviction |

## libjpeg-turbo and ICU (Linux static link)

Linux release binaries statically link these libraries so one build runs on
current Debian and Ubuntu without distro-specific `libjpeg` or ICU sonames.
The archives are built from pinned upstream sources by `blood/prepare-portable-libs.sh`.

- libjpeg-turbo 3.1.2: https://github.com/libjpeg-turbo/libjpeg-turbo
  - License: BSD-style libjpeg-turbo license (IJG, Modified BSD, and zlib terms)
- ICU 76.1: https://github.com/unicode-org/icu
  - License: Unicode License V3 (Copyright (c) 1991-2026 Unicode, Inc.)

## blood-browser (`context-dot-dev/blood-browser`)

- Source: https://github.com/context-dot-dev/blood-browser (`v0.1.14`, commit `f0302b6f00984a7d9acc06bffe0abf56ca9d5ffa`)
- License: MIT (Copyright (c) 2026 Context.dev and Blood Browser contributors), with component-level notices below
- Integration Boundary: Pinned prebuilt companion binary downloaded on demand and SHA-256 verified against `blood/core/page/blood-browser.pin.json` into `~/.local/share/marketing-cli/bin/blood-browser`. Zero upstream source files are vendored into `marketing-cli`.

When the optional prebuilt `blood-browser` companion binary is downloaded or distributed alongside `marketing-cli`, it carries the following third-party components and licenses documented in upstream `NOTICES.txt` (SHA-256 recorded in `blood/core/page/blood-browser.pin.json`):

| Component in `blood-browser` | Upstream Path | License / Terms |
|---|---|---|
| Core browser engine and CLI | `pkg/*` | MIT License (Copyright (c) 2026 Context.dev and Blood Browser contributors) |
| Public Suffix List | `pkg/net/suffixes.blood` | Mozilla Public License 2.0 (MPL-2.0; file-level copyleft remains MPL-2.0, https://mozilla.org/MPL/2.0/) |
| Built-in fallback font (renamed subset of Liberation Sans) | `pkg/fonts/fallback_data.blood` | SIL Open Font License 1.1 (full text reproduced under [SIL Open Font License 1.1](#sil-open-font-license-11)) |
| CSS counter styles | `pkg/layout/counter_sets.blood` | W3C Software and Document License (2023) |
| WHATWG encoding tables, named character entities, and web-platform-tests IDL bindings | `pkg/html/encoding_tables.blood`, `pkg/html/entities_table.blood`, `tools/idl/*.idl` | BSD 3-Clause (Copyright WHATWG: Apple, Google, Mozilla, Microsoft; web-platform-tests contributors; W3C and WHATWG specification terms) |
| Unicode character data, CLDR names and formats, ICU4X calendar data, and ICU word lists (Thai, Khmer, Burmese) | `pkg/fonts/unidata.blood`, `pkg/unorm`, `pkg/engine/js/intl_data.blood`, `temporal_data.blood`, `date_names.blood`, `pkg/layout/thai_data.blood`, `sea_words_data.blood` | Unicode License V3 (Copyright (c) 1991-2026 Unicode, Inc.) |
| MinGW-w64 runtime (Windows upstream executable only; not fetched by `marketing-cli`) | Windows executable | Public domain and ZPL-2.1 |
| AV1 numeric tables | `pkg/avif` | Alliance for Open Media (AOM) notice |
| WebCrypto adaptation and standard library runtime | `pkg/webcrypto`, compiled runtime | MIT License (Copyright 2026 Anomaly) |
| `pow` math routine, fdlibm elementary functions, and WebGL names | `pkg/engine/js/num_pow.blood`, `num_math.blood`, `pkg/engine/web/webgl_names.blood` | MIT (Copyright 2018 Arm Limited), Sun fdlibm notice, and Khronos Group notice |

```text
MIT License

Copyright (c) 2026 Context.dev and Blood Browser contributors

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

## Remotion (Clean-Room Workflow & Runtime License Note)

- Source: https://github.com/remotion-dev/remotion

`skills/remotion-video/` is an original clean-room marketing workflow skill licensed under this repository's MIT License. It does not vendor Remotion API documentation and does not add `remotion` or `@remotion/*` packages as dependencies of `marketing-cli`.

The Remotion runtime software itself is governed by Remotion's own license (not MIT): free for individuals and teams up to 3 people, with a paid company license required for organizations of 4 or more people. Review Remotion's license terms before running production renders in larger organizations.

## External Runtime Catalogs (Not Vendored)

These upstream projects are integrated over HTTP/MCP APIs, and none is an npm dependency:

| Catalog | Source | License | Integration Boundary |
|---|---|---|---|
| `postiz` | https://github.com/gitroomhq/postiz-app | AGPL-3.0 | AGPL-firewalled raw HTTP `fetch` API only (`POSTIZ_API_KEY` / `POSTIZ_API_BASE`). Zero `@postiz/*` packages installed or vendored. |
| `openseo` | https://github.com/every-app/open-seo | MIT | The person's own OpenSEO account, over HTTP/MCP (`OPENSEO_MCP_URL` / `OPENSEO_API_KEY`). Some of its source is adapted, see [OpenSEO](#openseo-every-appopen-seo). |

## Proprietary Content Exclusion

Zero OpenAI Proprietary content, skills, or plugin source code is claimed, vendored, or included in `marketing-cli`. All bundled skills, personas and commands are either original MIT-licensed work in this repository or attributed MIT adaptations listed above.

## License texts

### SIL Open Font License 1.1

For Inter. Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter).

```text
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### ISC, and MIT for the parts from Feather

For the icon shapes drawn after Lucide.

```text
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The MIT License (MIT) (for portions derived from Feather)

Copyright (c) 2013-2026 Cole Bemis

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

---

### blood-web

- **Repository:** https://github.com/anomalyco/blood-web
- **Branch / Commit:** `dev` @ `0cad9e775519704e4b986a0b8c9a15ffa6078bd4`
- **Vendored Path:** `blood/web/` (pure Blood core and unmodified `blood-dom.min.js`)
- **License:** MIT

MIT License

Copyright (c) 2026 Anomaly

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
