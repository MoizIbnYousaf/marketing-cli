# Product Photo Mode

**Trigger:** "a nice photo of our product"

Direct product photography briefs and AI-assisted scenes that keep the real product exact and avoid stock-studio AI slop.

## Core Rules

1. **Preserve the real product:** Never let an image model hallucinate packaging, labels, logos, or ports. Start from a real product cutout or high-res photo and compose the scene around it (or attach the exact photo as a reference input).
2. **Explore style before batching:** Produce 2 to 3 distinct lighting/environment directions first, lock the winner in `brand/creative-kit.md`, then shoot the full set.
3. **Consistency lock:** Across a SKU set, hold lens feel (e.g. 50mm or 85mm), key-light angle, shadow softness, color temperature, and surface texture constant.

## Essential Shot Types

| Shot | Purpose | Framing |
|---|---|---|
| **Hero / Main** | Store listing / landing hero | Clean silhouette, 75 to 85% frame fill, pure white/neutral bg where marketplace requires |
| **Scale / In-Hand** | Instant size intuition | Real human hand or familiar desk object with natural contact shadows |
| **Detail / Macro** | Build quality proof | Stitching, finish, material grain, port tolerances, shallow DoF |
| **Lifestyle Context** | Emotional placement | Product in natural buyer habitat, natural window light, slight lived-in imperfection |
| **Flat Lay / Kit** | What's in the box | Overhead 90 deg, grid alignment, even diffused light |
| **Group / Variant** | Colorways or bundle | Consistent horizon line, uniform spacing |

## Lighting & Composition Cheat Sheet

- **Window side-light (45 deg):** Best default for warm, trustworthy DTC/editorial shots.
- **Softbox diffused wrap:** Best for glossy bottles, metal, electronics (prevents blown specular hotspots).
- **Hard directional sun + leaf shadow:** Best for skincare, beverages, summer lifestyle.
- **Composition:** Leave negative space for UI headline overlays when intended as a hero banner or paid ad; shoot native aspect ratios (`1:1`, `4:5`, `16:9`) instead of heavy post-cropping.

## Marketplace Compliance Checks

- **Main image:** Product only (no badges, promotional text, watermarks, or added props unless included in purchase). Check white-background (`#FFFFFF`) requirements for Amazon/Google Shopping.
- **Reflections & physics:** Verify ground contact shadows match light direction; reject floating objects, warped typography, and extra fingers.

## Output Brief Template

```markdown
### Shot: [Name]
- **Type:** hero | scale | detail | lifestyle | flat-lay
- **Aspect:** 1:1 | 4:5 | 16:9
- **Locked asset:** path/to/product-photo.png
- **Surface & backdrop:** [exact material and color]
- **Lighting:** [source, angle, hardness, Kelvin mood]
- **Camera feel:** [focal length, angle, depth of field]
- **Negative exclusions:** [no text overlays, no warped labels, no extra objects, no plastic glare]
```
