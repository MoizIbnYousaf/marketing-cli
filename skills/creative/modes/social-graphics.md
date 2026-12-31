# Social Graphics Mode

Design platform-native static graphics, quote cards, announcements, and carousels that stay legible on a phone at arm's length.

## Core Rules

1. **HTML/SVG composite over AI text:** AI image models still misspell small type and redraw logos. For text-heavy graphics, charts, UI callouts, and quote cards, render HTML/CSS templates with Playwright, using real fonts and exact SVG logos. Reserve AI image generation for background textures or editorial art.
2. **One idea per slide/card:** If a viewer cannot parse the headline in 1.5 seconds on a `390px` phone screen, cut half the words.
3. **Typography & contrast:** Maintain strong foreground/background contrast (target >= 4.5:1 for body, >= 3:1 for display). Use 1 display face + 1 clean sans/mono; never stack 3+ decorative fonts.

## Platform Specs

| Platform / Format | Dimensions | Design Notes |
|---|---|---|
| Instagram / Threads / LinkedIn carousel | `1080x1350` (4:5) | Max 1 idea/slide, consistent footer progress cue, slide 1 = hook |
| Instagram Square / Feed | `1080x1080` (1:1) | Generous 80px safe padding |
| X / Twitter graphic | `1200x675` (16:9) | Avoid edge cropping; bold centerpiece legible in timeline preview |
| LinkedIn landscape / link | `1200x627` | Crisp diagram or benchmark chart beats stock faces |
| Stories / Reels cover | `1080x1920` (9:16) | Center critical text inside `1080x1080` middle crop |
| OG / Blog share card | `1200x630` | Title <= 8 words, product logo, clean domain/brand mark |

## High-Performing Graphic Templates

- **Quote / Insight Card:** 1 short contrarian line (10 to 18 words) + attribution/source + minimal brand mark.
- **Before / After Split:** Left muted/cluttered "Before" vs right crisp "After" with 1 measurable difference.
- **Comparison Table:** Max 3 columns x 4 to 5 rows; bold checkmark/contrast only where decisive.
- **Simple Metric Card:** Big number + timeframe + baseline/source footnote (never unattributed vanity stats).
- **Mini-Diagram / Framework:** 3 to 4 boxes with directional arrows; keep labels <= 4 words each.

## Quality Checklist

- [ ] Exact platform aspect ratio (never squeeze/stretch).
- [ ] Legible when zoomed down to phone width (~390px).
- [ ] Brand colors, real fonts, and exact logo clear space from `brand/creative-kit.md`.
- [ ] Zero clipped descenders, broken glyphs, or AI-garbled text.
- [ ] Claims checked against `brand/landscape.md` (`## Claims Blacklist`) / `mktg brand claims`.
- [ ] On-screen text checked with `mktg lint media <file> --json` against `brand/claims.md`.
