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

`mktg transcribe` ports parts of trx into `blood/core/transcribe/`.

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

## Marketing Studio Screens

Built into `studio/dist` and served by Studio itself. The texts of the Apache,
Open Font and ISC licenses are [at the end](#license-texts). The MIT text under
[Marketing Skills](#marketing-skills-by-corey-haines) applies word for word to
the MIT parts, with the copyright lines below:

| Part | Source | License | Copyright |
|---|---|---|---|
| Inter 4.001, cut down to one variable `woff2` (Latin, weights 300 to 600, optical size 20) | https://github.com/rsms/inter | SIL Open Font License 1.1 | Copyright 2016 The Inter Project Authors |
| ui-sdk 0.1.0-beta.26 (`@ui-sdk/core`, `@ui-sdk/react`), unchanged, only the parts in use | https://github.com/vercel-labs/ui | Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0 | The license file names no copyright holder. Published by Vercel Labs. |
| Preact 11 | https://github.com/preactjs/preact | MIT | Copyright (c) 2015-present Jason Miller |
| Zod 4 (in `studio/dist/launch.js`) | https://github.com/colinhacks/zod | MIT | Copyright (c) 2025 Colin McDonnell |
| Icon shapes, some drawn after Lucide | https://github.com/lucide-icons/lucide | ISC, with portions from Feather under MIT | Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026. |

## Slop Sans (`context-dot-dev/slopsans`)

- Source: https://github.com/context-dot-dev/slopsans
- License: SIL Open Font License 1.1, in full in `blood/core/words/OFL.txt` (and `data/slop-sans/OFL.txt`)
- Slop Sans by Context.dev, based on Inter. Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter)

`blood/core/words/slop-sans.woff2` (and `data/slop-sans/slop-sans.woff2`) is a changed version of their font: cut to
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
| `blood/core/seo/indexnow.blood` | IndexNow key verification statuses, endpoint list, and fallback order (`IndexNowService.ts`), in Blood |
| `blood/core/sources/searches.blood` | The questions to DataForSEO (including `cpc`, `keyword_overview/live`, and `serp_competitors/live`), and how its answers are read, in Blood |
| `blood/core/sources/ai_answers.blood` | The answers of AI engines and their sources, in Blood |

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
| `blood/core/aeo/fixes.blood` | The reasons for a loss, and fixes in the order of how many questions they move |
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
being looked at, its layout audit, its attachments and its server, rewritten in TypeScript and
changed. The test pages are unchanged:

| Here | There | What |
|---|---|---|
| `src/core/page-check/in-page/selector.ts` | `src/artifact-sdk.js` | The selector that finds one element and no other |
| `studio/in-page/spot.ts` | `src/artifact-sdk.js` | The words that were marked |
| `studio/lib/clip.ts` | `src/artifact-sdk.js` | Cutting a text without cutting a sign |
| `studio/in-page/main.ts` | `src/artifact-sdk.js` | How a press is caught before the page has it, and which click ends a marking |
| `studio/in-page/marks.ts` | `src/artifact-sdk.js` | Outlines in a closed shadow root at the end of the page |
| `src/core/page-check/in-page/` | `src/artifact-sdk.js` | What counts as cut off, covered, too wide or out of reach, with the limits and the exceptions, the waits before it measures, and measuring twice |
| `tests/fixtures/page-check/lavish/` | `test/fixtures/layout-audit/` | Its test pages, unchanged |
| `tests/page-check/lavish.test.ts`, `geometry.test.ts` | `test/layout-audit-browser.test.js`, `test/artifact-sdk.test.js` | How many faults each page has, and the hard cases |
| `studio/lib/made/files.ts` | `src/artifact-path.js`, `src/server.js` | A page has to be HTML by its name and by its real path. A file is checked by its path first and by its real path after that, and the real path is what is opened |
| `studio/server/made.ts` | `src/server.js` | One policy with `sandbox` on every answer |
| `studio/ui/parts/paste.ts`, `pictures.tsx` | `src/artifact-sdk.js` | How a paste and a drop are read: also from the list of items, words that are only the name of the copied file, and every kind that cannot go along is named |
| `studio/lib/posts/pictures.ts`, `src/core/talk-pictures.ts` | `src/attachment-store.js` | A file named after its content, judged by its first bytes, readable by its owner alone, and which ones go when the room is used up |
| `studio/tests/unit/paste.test.ts` | `test/artifact-sdk-attachments.test.js` | The hard cases of its tests for a paste and a drop |
| `studio/tests/unit/made.test.ts` | `test/` | The hard cases of its tests for paths and links |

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

### Apache License 2.0

For ui-sdk.

```text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2026 Vercel, Inc.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```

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
