# Editing footage, and checking any video

Read this before the first cut of filmed footage, and before you call any video finished.

## Before you cut

- **Work from the original recording.** An export has lost quality already, and every further one loses more.
- **Write down what the video has to say**, in one sentence, and what it must not leave out: a price's condition, "in Canada only", "from March". You check against this sentence at the end.
- **Show a short piece before a long one.** `mktg media encode cut.mp4 look.mp4 --preview-sec 8` takes seconds. A new video gets three openings to choose from, as the skill page says.
- **Keep what made it** in `project/` beside the export: the list of cuts, captions, sound files. The next change then starts there and not at zero.

## The picture

- **Fill it.** Footage and screens go to the edge. No cards, tiles, rounded frames or side-by-side boxes around a recording: on a phone they make the thing to see smaller. `mktg media readability` finds borders.
- **Little text.** One opening line. More only when the person asks, or when the video has to work without sound.
- **Every format by itself.** Look at the first and last frame of each pan, zoom and crop in 16:9, 9:16 and 4:5. Labels, faces and the last line get cut there first.
- **Different sizes.** Wide, middle, close. Cut on a movement. Let the sound of the next shot begin a little before its picture when the change feels hard.

## Recording a demo

- Check the window, the account and the size of the window before you record. Make a ten-second test for picture and sound.
- **Look for what is private, before and after:** notifications, bookmarks, mail previews, keys, file paths, customers' names, other tabs. `mktg media sample demo.mp4 --out look --count 24 --json` makes `privacy-sheet.png`. It shows single frames, so a notification between two of them stays unseen. Say that.
- Show the real mouse pointer of the computer. An agent's drawn pointer and click rings tell the viewer that nobody used the product.
- Rest a moment on each important click, and hold the result long enough to read it once.

## Voice and sound

- `mktg voice --json` shows the brand's voice and what is left on the account. Which voice and how it reads belong to `text-to-speech`. Try names in one short line before the whole text: every try uses the person's characters.
- Music sits under the voice and gets quieter when somebody speaks. The recipe is in [ffmpeg-recipes.md](ffmpeg-recipes.md).
- Never cut inside a sentence, and cut the empty seconds at the end.
- **Effects without music:** a mouse press, a key and a window that settles weigh differently, with quiet between them. The effects track is as long as the video, within 0.05 seconds. This takes out all the old sound and lays the track under it:

```bash
mktg media encode source.mov social.mp4 --audio-file effects.wav --dry-run --json
mktg media encode source.mov social.mp4 --audio-file effects.wav --json
mktg media check social.mp4 --require-audio --json
```

## Look at the message first

A video can pass every technical check and still do harm. So look at what it says before you measure it. Write down the words that are heard (`mktg transcribe final.mp4 --words --json`), look at the frames at every cut (`mktg media sample final.mp4 --out look --cuts --json`), and put both beside the sentence you agreed on.

Four things stop a video. Each finding has a time and says what is there:

1. **It says something else than agreed,** or a limit was cut away. "0:14, 'free delivery' stands alone, the 'over 30 dollars' is gone."
2. **Something stands there as proof and is none.** A number without a source, a made screen shown as the real product, a quote nobody said, an "after" that is only a drawing.
3. **Captions change the meaning or cover the thing to see.** A missing "not", a wrong price or name, a line over the button or the face.
4. **Sound and picture are apart, or a cut falls inside a word.**

Give at most three fixes, the worst first, then look again at the new file. More than three at once hides the one that matters. Give no score: a video with one false claim is not "8 out of 10", it stays here.

What looks odd and stops nothing goes in one line at the end, for the person to decide. Rights to music, faces and brands are the person's to confirm. Never say that something is legally fine.

Record the finished file before it is staged:

```bash
mktg rights add marketing/video/<name>/final.mp4 --input '{"audio":"sfx-only","people":"none","clearedPlatforms":["instagram","tiktok"],"clearedBy":"<who>"}' --dry-run --json
mktg rights check marketing/video/<name>/final.mp4 --platform instagram --caption "<the caption>" --json
```

`audio` is `music`, `sfx-only`, `voice`, `none` or `unknown`. Name each third-party element with its license and credit line, whether people appear, the places it is cleared for, and any hold with its reason and owner. A new export is a new hash: record it again. `mktg publish` and the outbox refuse a file that is missing from `marketing/assets/rights.json`, on hold, not cleared for that place, or whose credit is not in the caption. YouTube long-form and YouTube Shorts are different places.

## Measure it

```bash
mktg media probe final.mp4 --json
mktg media check final.mp4 --platform both --check-audio --json
mktg media readability final.mp4 --json
```

`--platform` is `x`, `linkedin`, `vertical`, `both` (X and LinkedIn), `master`, `ig`, `tiktok` or `shorts`. `encode` and `loudnorm` aim at -14 LUFS with peaks under -1 dBTP and at most 50 MiB. A phone video in HDR needs `encode --tonemap`, or its colors turn gray. For several places from one film, see [repurpose.md](repurpose.md).

## Report in four lines

Say what you looked at and how. Findings stand on the line that found them, with their time.

1. **The file:** what `probe` and `check` say: size, format, length, frames a second.
2. **Loudness:** the measured LUFS and peak, or "not measured".
3. **Stills and transcript:** which frames and which words you looked at, and what they showed about the message.
4. **Watched:** "from start to end, with sound" or "nobody has watched it at full speed". Stutter, timing and tone are only seen here.

Never write line 4 from what you know of line 3. If you cannot watch or listen, ask the person for the seconds that matter: "Please watch 0:12 to 0:20 with sound, the voice and the click meet there."
