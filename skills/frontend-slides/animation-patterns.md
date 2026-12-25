# Animation Patterns Reference

Read this when the look asks for more than the quiet entrance `deck.html` has.

## Effect-to-Feeling Guide

| Feeling | Animations | Visual Cues |
|---------|-----------|-------------|
| **Dramatic / Cinematic** | Slow fade-ins (1-1.5s), large scale transitions (0.9 to 1), parallax scrolling | Dark backgrounds, spotlight effects, full-bleed images |
| **Techy / Futuristic** | Neon glow (box-shadow), glitch/scramble text, grid reveals | Particle systems (canvas), grid patterns, monospace accents, cyan/magenta/electric blue |
| **Playful / Friendly** | Bouncy easing (spring physics), floating/bobbing | Rounded corners, pastel/bright colors, hand-drawn elements |
| **Professional / Corporate** | Subtle fast animations (200-300ms), clean slides | Navy/slate/charcoal, precise spacing, data visualization focus |
| **Calm / Minimal** | Very slow subtle motion, gentle fades | High whitespace, muted palette, serif typography, generous padding |
| **Editorial / Magazine** | Staggered text reveals, image-text interplay | Strong type hierarchy, pull quotes, grid-breaking layouts, serif headlines + sans body |

## Entrance animations

`deck.html` lets every element with the class `in` rise and fade in, one after the other. To change the kind for the whole deck, change the two `.moves` rules in its MOTION block, so that print, screenshots and people who switched motion off still get the full slide:

```css
.moves .in { opacity: 0; transform: scale(.94); transition: opacity .6s, transform .6s cubic-bezier(.16, 1, .3, 1); }   /* grows */
.moves .in { opacity: 0; transform: translateX(-2rem); transition: opacity .6s, transform .6s; }                         /* from the left */
.moves .in { opacity: 0; filter: blur(10px); transition: opacity .8s, filter .8s; }                                      /* out of the blur, then: .moves .seen .in { filter: none } */
```

One kind for the whole deck. Motion that shows something, such as a bar that grows to its value, is worth more than motion on every line.

## Background Effects

```css
/* Gradient mesh: layered radial gradients for depth */
.gradient-bg {
    background:
        radial-gradient(ellipse at 20% 80%, rgba(120, 0, 255, 0.3) 0%, transparent 50%),
        radial-gradient(ellipse at 80% 20%, rgba(0, 255, 200, 0.2) 0%, transparent 50%),
        var(--ground);
}

/* Noise texture, for grain */
.noise-bg {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.8' numOctaves='3'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.18'/%3E%3C/svg%3E");
}

/* Grid pattern: subtle structural lines */
.grid-bg {
    background-image:
        linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px);
    background-size: 50px 50px;
}
```
