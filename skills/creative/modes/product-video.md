# Product Video Mode

Plan and direct short product reveals, showcases, and video ads. Prefer image-to-video (I2V) from approved hero stills over pure text-to-video (T2V) for consistent product geometry.

## Core Principles

1. **Image-first wins:** Lock an approved product keyframe first (real photo or exact-asset composite), then animate subtle camera/subject motion. Pure T2V mutates logos, labels, and form factors.
2. **One motion per clip:** Combine at most one camera move (e.g. slow push-in, gentle orbit) with one environmental cue (steam, fabric sway, light sweep). Stacked directions warp frames.
3. **Muted-first hook:** First 1 to 2 seconds must communicate the subject visually with zero audio dependency.
4. **Cost discipline:** Draft at low resolution / short duration (3 to 5s) before rendering final masters. Check exact model pricing before running batch calls.

## Camera Motion Vocabulary

| Move | Effect | Best For |
|---|---|---|
| Slow push-in (dolly in) | Builds tension and focus | Hero reveal, detail emphasis |
| Slow pull-out | Reveals context and scale | Opening establishing shot |
| Lateral slide / truck | Crisp editorial polish | Flat-lays, side-by-side SKUs |
| Gentle 15-30 deg orbit | Shows 3D form safely | Hardware, bottles, industrial design |
| Rack focus | Directs eye between layers | Packaging to texture transition |
| Locked-off tripod | Zero warp risk | UI demos, steam/liquid accents, loop ads |

## Multi-Clip Structure (15s to 30s)

| Clip | Window | Role |
|---|---|---|
| 1. Hook | 0 to 3s | Immediate visual contrast or problem state |
| 2. Reveal | 3 to 7s | Hero product shot with clean slow push-in |
| 3. Proof / Detail | 7 to 14s | 2 to 3 fast cuts of texture, mechanism, or real use |
| 4. Outcome / Close | 14 to 20s | Calm end card with logo, offer/benefit, and CTA (hold >= 2.5s) |

Cut on motion or beat; match color temperature across clips; add subtle J/L audio overlaps and room-tone continuity so stitches feel intentional.

## Post-Production & QA Handoff

- For programmatic React/text motion graphics overlays, hand off to **remotion-video**.
- For final encoding, loudness normalization (`-14 LUFS`), `bt709` color tagging, `+faststart`, `<= 50 MiB` cap, and privacy/mobile frame sampling, run `mktg media encode|loudnorm|sample|check`.
- Reject clips with morphing logos, flickering text, rubbery physics, or uncanny hand movement.
