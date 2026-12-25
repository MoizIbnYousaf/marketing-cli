# Animated slides in Remotion

Six kinds of slide that move. Take the kind from the slide's `type` in the slide plan, or from what is on it: a number, one word, a list. For a film that is not made of slides, use `remotion-video`.

Start the project and add what the slides need:

```bash
mkdir -p marketing/video/{name} && cd marketing/video/{name}
npx create-video@latest --yes --blank --no-tailwind project
cd project && npx remotion add @remotion/transitions @remotion/google-fonts @remotion/layout-utils @remotion/media @remotion/sfx
```

Remotion is free for a person and for companies of up to three people. A larger company needs a license: say so before you start.

Render a still of each slide, look at it, then show the person the stills before the whole render:

```bash
npx remotion still <id> out/slide-3.png --frame=200
npx remotion render <id> out/raw.mp4
```

## Spring Presets

```typescript
const SPRINGS = {
  bouncy:  { damping: 12, stiffness: 150 },        // Numbers, logos: overshoot
  smooth:  { damping: 200 },                         // Transitions, subtle: no bounce
  heavy:   { damping: 15, stiffness: 80, mass: 2 }, // Anchor words: dramatic weight
  snappy:  { damping: 10, stiffness: 150 },          // Pop reveals: sharp overshoot
};
```

## 1. LogoIntroSlide

**Content spec type:** `logo_intro`
**Spring:** bouncy
**SFX:** `uiSwitch`

```
Logo springs in with bounce → soft glow in the accent color grows behind it
```

**Key patterns:**
- `spring()` for logo scale (0 → 1)
- `interpolate()` for glow opacity (0 → 0.15 → 0.05)
- Use `<Img src={staticFile("logo.png")}>`

## 2. StatSlide

**Content spec type:** `stat`
**Spring:** bouncy
**SFX:** `whoosh`

```
Giant number springs up with scale → divider wipes in → label fades up with Y translation
Optional: counter tick animation (0 → target number over 1 second)
```

**Key patterns:**
- `fitText()` for the hero number (fills container width)
- Counter tick: `Math.round(interpolate(frame, [start, end], [0, targetNumber]))`
- Divider: width interpolation (0% → 100%)
- `extrapolateRight: "clamp"` everywhere

## 3. AnchorWordSlide

**Content spec type:** `anchor_word`
**Spring:** heavy OR snappy (depending on word energy)
**SFX:** `whoosh`

```
One massive word fills the slide → optional radial glow behind → label small above → body below
Heavy spring for dramatic words ("wait.", "remember.")
Snappy spring for action words ("opens.", "done.")
```

**Key patterns:**
- `fitText()` to fill 80% of slide width
- `textShadow` in the accent color for a glow
- Body text: fade in with slight Y offset after main word lands

## 4. EmotionalPivotSlide

**Content spec type:** `emotional_pivot`
**Spring:** smooth
**SFX:** `pageTurn`
**Light leak:** possible, after the text has landed

```
Centered text with generous whitespace → glow pulse on key word → typewriter character reveal for body
```

**Key patterns:**
- Typewriter: `text.slice(0, Math.floor(interpolate(frame, [start, end], [0, text.length])))`
- Glow pulse: `textShadow` opacity oscillates via sine wave
- Light leak: the `lightLeak()` effect from `@remotion/effects` (Remotion 4.0.500 or newer). Read https://www.remotion.dev/docs/light-leaks for the call. One in a video is enough
- Generous padding (15-20% from edges)

## 5. CascadeSlide

**Content spec type:** `cascade`
**Spring:** smooth
**SFX:** `whoosh`

```
Lines reveal sequentially with 0.3s stagger → each line slides up from below → optional scale on key word
```

**Key patterns:**
- `lines.map((line, i) => spring({ delay: i * 0.3 * fps }))`
- Each line: `translateY` interpolation (40px → 0px) + opacity (0 → 1)
- Key word (e.g., "breath"): scale from 80% → 100% for emphasis
- Left-aligned text with clear vertical rhythm

## 6. CTASlide

**Content spec type:** `cta`
**Spring:** smooth
**SFX:** `uiSwitch`

```
Ornament draws in (two lines + dot) → tagline fades up → URL appears → handle last
Sequential fade-in with 0.4s delays between elements
```

**Key patterns:**
- Ornament: width interpolation for lines, opacity for dot
- URL: slightly larger, in the accent color
- Handle: muted/secondary color, appears last
- All centered, generous vertical spacing

Two more types use these with other content: `comparison` is a CascadeSlide in two columns, `question` an AnchorWordSlide with the question on it.

## Sounds

```tsx
import { pageTurn, uiSwitch, whoosh } from "@remotion/sfx";
import { Audio } from "@remotion/media";

<Audio src={whoosh} />
```

Place one where a slide changes, and not on every change. The package has more: https://www.remotion.dev/docs/sfx.

## In every slide

- `interpolate()` with `extrapolateLeft: "clamp"` and `extrapolateRight: "clamp"`, or values run on past the end
- `spring()` with the `fps` from `useVideoConfig()`
- Fonts through `@remotion/google-fonts` or a local file, so that the render waits for them
- Files from `public/` through `staticFile()`, pictures through `<Img>`
- `calculateMetadata` for the length, from the number of slides

Read colors and fonts from `brand/creative-kit.md` and keep them in one file, `src/brand.ts`. Without that file take them from the logo or the website, and show them to the person with the first still.
