---
name: text-to-speech
description: "Give the brand one spoken voice and make voiceovers and narration in it with ElevenLabs. Answers: which voice fits this brand, does the script work for the ear, which names and numbers will be misread, and is no voice better? For cutting audio into a video, see video-content or remotion-video. For writing the script first, see creative."
reads:
  - brand/voice-profile.md
writes:
  - brand/assets.md
---

# Text to speech

`mktg voice` makes the audio. You decide what a command cannot: whether there should be a voice at all, which one, and how the script reads aloud.

Adapted from ElevenLabs' own skill (MIT). Facts about ElevenLabs are from its docs, read on 22 December 2026.

## 1. Is a voice better than none?

Say so and stop when it is not:

- **Most people will watch it muted.** A feed video has to work with text on screen first. A voice then repeats the screen, or gets in its way.
- **The person's own voice is the point.** A founder's story, an apology or a customer's words lose their worth when a machine says them. Ask for a phone recording. `mktg transcribe` turns it into captions.
- **It would pass for a real customer.** Never make a testimonial with a made voice.

A voice earns its place when the viewer looks at something else while listening: a product demo, an explainer, a walkthrough, an audio version of an article.

## 2. Which way in

Use the agent app's own ElevenLabs connection when it has one that can list voices, make speech and transcribe; use `mktg voice` when it has none, or when the work must run with no app open.

Both use up the person's ElevenLabs characters, and both end the same way: the audio file is in the project, in the brand's voice, and the work is logged (step 6).

```bash
mktg voice --json    # connected or not, characters left, and the brand's voice
```

Not connected and no connection in the app: show the person what the command says about making a key. They put the key in `.env.local` themselves. Never ask for it in chat. ElevenLabs' free plan does not allow commercial use, and marketing is commercial, so say that before they spend time on it.

## 3. The brand's one voice

The brand keeps one voice in `brand/spoken-voice.json`. If it is there, use it and skip this step. With the app's connection too: take the id, the model and the settings from `mktg voice --json`.

If it is not there, the person chooses. You bring two or three that fit:

1. Read `brand/voice-profile.md`, if there is one (`brand-voice` writes it). Turn its personality into things you can hear: pace, warmth, age, accent, how sure it sounds. Without that file, ask who is speaking to whom.
2. Search with those words: `mktg voice list --find "calm british" --json`.
3. Leave out voices that act. A voice sold for characters or trailers tires people in a two-minute demo.
4. Give the person the sample links, with one line each on why it fits.
5. Save the one they pick: `mktg voice use <voice id> --json`. If it came from the app's connection and there is no key, add `--name "<name>"`.
6. Let them hear it say one line of the brand's own words. If it is wrong, save the next one with `--confirm`.

Start without settings. Change one at a time, and only for something you heard:

| You hear | Change |
|---|---|
| Flat, the same on every line | Lower `--stability`, for example 0.4 |
| Uneven, or a different person in each part | Higher `--stability` |
| Not like the sample | Higher `--similarity` |
| Too fast or slow | Rewrite first: shorter sentences slow it down. Eleven v4 has no speed setting; `eleven_multilingual_v2` takes `--speed` from 0.7 to 1.2 |

**Copying a real voice is not part of this.** Only the person's own voice, or one they have the rights to, and they do it themselves in their ElevenLabs account. Then it is in the list like any other.

## 4. Write for the ear

Keep the script in a `.txt` file with nothing in it but the words to speak. No headings, no Markdown.

- One idea a sentence, 8 to 14 words. The listener cannot go back.
- Use contractions, and put the important word last.
- About 150 words is one minute. Count before you promise a length.
- Say what is on screen only when it adds something the picture does not show.
- Punctuation is the direction. A comma is a breath, a full stop is a rest, `...` is a wait. Capitals stress a word.
- Eleven v4 follows directions in square brackets: `[whispers]`, `[laughs]`, `[measured]`. One in a script is often right, five sound like a radio play. It does not know `<break>`. Older models know `<break time="1s" />` and not the brackets.

## 5. What gets misread

Read the script once only for these, and write them as they are said:

| Written | Said |
|---|---|
| $1.5M | one and a half million dollars |
| 10:30 | ten thirty |
| 03/04 | the third of April, or March fourth. Ask which |
| 416-555-0123 | four one six, five five five, zero one two three |
| acme.com/start | acme dot com slash start |
| v2, 3x, Q3, 24/7 | version two, three times, the third quarter, all day, every day |
| Cmd+K | command K |
| Chapter IV | chapter four |

Names are what a brand cannot get wrong. Before the whole script, make one line with the brand, product and people's names, and let the person hear it. If one is wrong, spell it the way it sounds. Eleven v4 also reads IPA between slashes. Keep the approved spelling with the script for next time.

The captions hold exactly what was sent, so put the real spelling and the digits back in the `.srt`.

## 6. Make it, listen, log it

**Trigger:** "make a voiceover", "read this script aloud", "a voiceover for a video"

```bash
mktg voice say script.txt --out audio/launch.mp3 --captions --dry-run --json   # characters it uses, characters left
mktg voice say script.txt --out audio/launch.mp3 --captions --json
```

When the dry run lists something under `needsConfirm`, show it to the person first. A file that would be replaced needs `--confirm`. More than 5,000 characters, or more than are left, needs their yes: the command answers `NEEDS_YES` and says how to pass it on. With the app's connection, count first (`wc -m script.txt`) and ask above 5,000 characters. Save the file into the project.

Somebody listens to all of it before it is done: for names, numbers, the end of each sentence, and a change of tone where a long text was joined. If you cannot hear audio, say so and ask the person.

Then log it:

1. Add a row to `brand/assets.md`: `| <date> | audio | <path> | text-to-speech | <what it is, which voice, seconds> |`
2. `mktg run text-to-speech --complete --writes <paths> --result success --json`

`video-content` or `remotion-video` puts the audio under a video. Hand back to `/cmo` with the path, the length, the characters used and what the person still has to hear.

## Anti-patterns

- **Picking the voice yourself.** People hear the voice as the brand, so the owner has to choose it.
- **A new voice for each video.** Nobody learns to know a brand that sounds different each time.
- **Making the whole script to test one name.** Every try costs characters. Test with one line.
- **Fixing the sound with settings when the sentence is the problem.** A long sentence stays hard to follow in any voice.
- **Writing your own script against the ElevenLabs API.** `mktg voice` already does the limits, the long texts and the captions.
