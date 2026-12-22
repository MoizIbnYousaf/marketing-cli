# Video Editing, Demo Recording & QA Guide

Clean-room craft and verification contract for non-slideshow video editing, product demos, and final delivery. Pair with `mktg media` commands (`probe`, `check`, `encode`, `loudnorm`, `sample`, `readability`).

## 1. Source Discipline

- **Cut fresh from source footage.** Edit from original recordings whenever available; avoid repeatedly re-encoding already compressed exports.
- **Estimate before heavy renders.** Before long encodes or paid voiceover/video runs, state expected duration/cost and offer a short test snippet first (`mktg media encode --preview-sec 8`).
- **Keep editable project files.** Save timeline scripts, Remotion source, captions, and audio stems under `project/` alongside rendered outputs so future revisions do not start over.

## 2. Visual Composition & Text Restraint

- **Full-frame composition (no bento cards).** Product demos and footage fill the frame edge-to-edge. Do NOT wrap recordings inside decorative cards, tiles, rounded bezels, or bento grids. Verify with `mktg media readability` (`cropdetect` border check flags accidental padding/letterboxing).
- **Intro text only by default.** Include an introductory title card or opening line only unless the user explicitly asks for subtitles, section headers, or callouts (or muted-feed accessibility requires captions).
- **Aspect-ratio safety.** Check the start and end frame of every pan, zoom, and crop in every target aspect ratio (16:9, 9:16, 4:5) so UI labels, faces, and CTAs never clip.

## 3. Demo Recording Hygiene

- **Confirm the target app/browser first.** Verify the exact window, account, and clean viewport before capturing.
- **Privacy sweep (before AND after recording).** Check for desktop notifications, browser bookmarks, email previews, API keys/tokens, personal file paths, customer names, and private tabs. Re-check exported frames via `mktg media sample --count 12` (`privacy-sheet.png`).
- **Real OS mouse pointer only.** Show the real OS cursor moving naturally. Disable synthetic agent/computer-use cursor overlays, glowing pointers, and artificial click rings.
- **Pace for comprehension.** Pause briefly on key clicks and hold on the final result state long enough for a first-time viewer to read it. Capture a short test clip first to verify framing and audio before full takes.

## 4. Voiceover & Audio Craft

- **Check available voices first.** Inspect installed local voices or configured ElevenLabs presets (`text-to-speech`) before promising a voice.
- **VO pronunciation test (mandatory before full render).** Render a short test line containing unfamiliar brand names, product terms, and acronyms first. Fix phonetic spelling in the narration script while keeping the canonical spelling on screen. Carry approved pronunciations across revisions.
- **Editorial polish.** Open with the strongest hook first. Vary shot framing (wide / medium / close-up), match on action, use J/L cuts for smooth transitions, duck background music gently under speech, never clip mid-sentence, and trim dead tail.
- **Two-pass loudness normalization.** Target `-14 LUFS`, `-1.0 dBTP` true peak, 48 kHz stereo AAC via `mktg media loudnorm <in> <out>`.

## 5. Delivery & Automated Checks

```bash
mktg media probe <file> --json
mktg media encode <in> <out> --preset x --fps 60 --loudnorm --dry-run --json
mktg media sample <file> --count 12 --cuts --mobile-width 390 --json
mktg media readability <file> --mobile-width 390 --json
mktg media check <file> --platform both --check-audio --json
```

- Use H.264 High with the level selected for the actual dimensions and frame rate, `yuv420p`, even dimensions, `-movflags +faststart`, and verified `bt709` color tags (never stamp `bt709` blindly onto HDR sources; use `--tonemap`).
- Upload target cap: `<= 50 MiB` for X/LinkedIn/vertical presets (two-pass bitrate targeting if needed).

## Effects without music

Fit the sounds to the action. A mouse press, a key return and a window settling should have different weight. Leave quiet space between gestures. Supply a full-length effects track within 50 ms of the video and preview the mapping first.

```bash
mktg media encode source.mov social.mp4 --audio-file effects.wav --dry-run --json
mktg media encode source.mov social.mp4 --audio-file effects.wav --json
mktg media check social.mp4 --require-audio --json
```

Use a fresh output path. Replacement maps only the supplied audio. A finite measurement establishes that the track carries sound. Listen to check that it contains the intended effects and no other audio.

## 6. Honest Verification Reporting

Never imply continuous full-playback review from static checks or stills. Report verification in four separate lines:
1. **File/container measurements:** exact output of `mktg media probe` / `check` (codec, pix_fmt, dimensions, fps, duration, bytes, faststart, color tags).
2. **Loudness measurements:** measured integrated LUFS and true peak (`ebur128` / `loudnorm` pass), or `not measured`.
3. **Sampled-frame visual check:** `verificationScope: "sampled-frames-only"` (`privacy-sheet.png`, cut-adjacent frames, `mobile-sheet.png` at 390px).
4. **Full-speed playback QA:** explicitly state `watched end-to-end with audio` OR `not performed (sampled frames only)`.

Flag copyright, trademark, music-license, or likeness items for human sign-off. Never claim legal approval.
