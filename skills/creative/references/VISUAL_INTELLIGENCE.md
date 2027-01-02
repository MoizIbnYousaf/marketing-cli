# Visual Intelligence Reference

Core visual psychology, anti-AI-slop rules, and prompt discipline for every mode in `creative`.

## 1. What Makes People Stop Scrolling

1. **Pattern interrupt:** Contrast against the feed's dominant aesthetic (clean daylight against dark neon feeds, tight real UI against glossy stock photos, simple editorial type against loud banners).
2. **Instant subject clarity:** One unmistakable focal point readable in under 1 second at `390px` mobile width.
3. **Concrete specificity:** Real UI captures, real numbers with sources, and recognizable physical contexts outperform abstract metaphors (glowing brains, floating rocket ships, handshakes).
4. **Visual hierarchy:** Primary anchor (50%+ attention) -> supporting line -> quiet logo/CTA. If everything shouts, nothing reads.

## 2. Anti-AI-Slop Playbook

Remove every telltale marker of cheap generated creative:

| AI Slop Tell | Fix |
|---|---|
| Perfect bilateral symmetry & floating centered objects | Use rule of thirds, slight natural crop, grounded contact shadows |
| Purple/cyan glowing neon gradients & sci-fi grids | Pull exact palette from `brand/creative-kit.md`; prefer natural/editorial lighting |
| Plastic/waxy skin, dead-eyed smiles, extra fingers | Specify candid documentary light, skin pores/texture, natural posture; crop or regenerate defects |
| Garbled micro-text & redrawn logos | Never ask image models for body copy, charts, or brand logos; composite real SVG/fonts via `html` mode |
| Over-packed bento cards on dark canvas | One main idea per frame; full-bleed real UI beats tiny floating screenshots |
| Generic filler prompts ("stunning", "photorealistic", "masterpiece") | Specify lens (35mm/50mm/85mm), light direction, surface material, color temp, and explicit exclusions |

## 3. Prompt Formula

Build every image prompt with 6 concrete blocks:

1. **Subject + action:** Who or what, doing something specific (avoid vague nouns).
2. **Environment + props:** Real surface, architecture, or minimal backdrop anchored to buyer context.
3. **Lighting:** Source, direction, hardness, mood (`soft overcast window light from camera left`, `crisp afternoon rim light`).
4. **Composition + lens:** Framing, angle, depth of field (`4:5 vertical, eye-level 50mm, subtle foreground blur, negative space top-left for headline`).
5. **Color & texture:** Match `brand/creative-kit.md` hex/temperature, natural film/paper/matte finish, zero oversaturation.
6. **Exclusions:** No text, no watermarks, no redrawn logos, no fake UI overlays, no floating geometry.

## 4. Text & Brand Fidelity Rules

- **Exact brand assets stay untouched:** Always embed original SVG/PNG logos, wordmarks, product photos, and verified UI screenshots.
- **Keep generations on-brand across batches:** Reuse a locked Style Block (`palette`, `lighting`, `lens`, `material finish`, `don'ts`) across every prompt in a campaign.
- **Native aspect ratios always:** Generate/render directly for `1:1`, `4:5`, `9:16`, `16:9`, or `1.91:1` rather than letterboxing or aggressively cropping one master.

## 5. Final Quality Gate

- [ ] Reads clearly in 1.5 seconds at mobile thumbnail scale.
- [ ] Zero AI-slop tells (symmetry, neon soup, plastic texture, warped hands, garbled glyphs).
- [ ] Original brand logo, fonts, and palette preserved with proper clear space.
- [ ] Lighting, contact shadows, and reflections are physically consistent.
- [ ] Platform safe zones respected (especially Reels and Stories bottom 35%, TikTok bottom 20%, and right 15% on both).
- [ ] Claims and disclosures honest (`mktg brand claims` clean; `legalApproval: "not-claimed"`).
