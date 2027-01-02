# Talking Head Mode

Direct founder-led, UGC-style, and AI-presenter video scripts and production specs with clear authenticity and disclosure rules.

## Real vs AI Presenter Decision

- **Prefer real founder/customer footage** for high-trust B2B, thought leadership, and customer testimonials. Viewers spot synthetic faces fast.
- **Use AI presenters only when** speed/localization matters more than intimacy (e.g. multilingual product explainers, internal training, high-volume script tests), and disclose synthetic likeness where required by platform policy or FTC rules. Never fabricate fake customer testimonials with AI avatars.

## High-Retention Script Structures (20s to 60s)

### Structure A: Problem -> Mechanism -> Proof -> CTA (Default)
- **0 to 3s (Hook):** Specific pain or counterintuitive claim spoken mid-energy (no "Hey guys, today I want to talk about...").
- **3 to 12s (Problem + agitation):** Name the exact cost of the current workflow in plain words.
- **12 to 28s (Mechanism / Demo):** Show what changes; cut to real product UI or B-roll so the frame never goes stale.
- **28 to 40s (Proof):** One concrete number, timeframe, or real outcome.
- **40 to 45s (CTA):** Single calm next step.

### Structure B: "Mistake I Made" (Organic Social / Founder)
- Hook with the exact mistake -> quantify what it cost -> show the rule/system that fixed it -> 1-line takeaway.

## Audio, Voice, and Lip-Sync Rules

1. **Write for the ear:** Short sentences (8 to 14 words), contractions, natural pauses (`...` or line breaks), and spell out tricky acronyms/product names phonetically for TTS.
2. **Audio first:** Generate and approve voiceover audio in the brand's voice (`mktg voice say script.txt --out audio/vo.mp3`) before running lip-sync video generation so pacing and pronunciation are locked.
3. **Framing:** Eye-level camera, natural soft key light, shoulders visible, uncluttered real background (avoid overly glossy neon offices). Keep the face, text and logos out of the bottom 35% for Reels and Stories, 20% for TikTok: the captions and buttons of the app stand there.
4. **Captions:** Keep 1 to 2 lines, 4 to 6 words per phrase, high contrast, mobile-safe margins.

## Compliance & Disclosure

- **FTC / Truth in Advertising:** Material connections (paid creators, affiliates) must be clearly disclosed. Synthetic testimonials presented as real buyers are prohibited.
- **Voice/likeness consent:** Only clone or synthesize voices and faces with explicit documented permission.

## Post-QA Handoff

- Hand finished spoken clips to `mktg media loudnorm` (`-14 LUFS` / `-1.0 dBTP`), `mktg media encode` (`yuv420p`, `bt709`, `+faststart`, `<= 50 MiB`), and `mktg media sample` (check lip-sync, eye gaze, captions, and safe zones).
