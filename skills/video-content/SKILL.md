---
name: video-content
description: "Make videos from what is already there: short clips cut from a talk, webinar or podcast recording, slides or screenshots joined into one video, filmed footage and screen demos edited and checked. Answers: is the thought in this clip finished, and can this video go out? For animation made in code, see remotion-video. For footage made by AI, see higgsfield-generate."
category: creative
tier: nice-to-have
reads:
  - marketing/content-specs/*.yaml
  - brand/creative-kit.md
  - brand/assets.md
writes:
  - marketing/video/*/
  - brand/assets.md
depends-on: []
allowed-tools:
  - Bash(mktg status *)
  - Bash(mktg media *)
  - Bash(mktg transcribe *)
  - Bash(mktg show *)
  - Bash(mktg studio *)
  - Bash(mktg run *)
  - Bash(node *)
  - Bash(ffmpeg *)
  - Bash(ffprobe *)
---

# Video from recordings, slides and footage

You turn material that exists into a video that can go out, and you check the finished file rather than your plan for it. ffmpeg does the cutting and `mktg media` the delivery, on this computer and for free.

| What there is | Go to |
|---|---|
| A long recording: talk, webinar, interview, podcast with picture | [Clips from a recording](#clips-from-a-long-recording) |
| Slides, screenshots, one tall picture of slides | [Phase 1](#phase-1-detect-input) below |
| Filmed footage, a screen recording, a product demo, a voiceover to lay under it | [references/edit-and-qa.md](references/edit-and-qa.md), all of it, before the first cut |
| A finished video somebody wants checked | [references/edit-and-qa.md](references/edit-and-qa.md), from "Look at the message first" |
| Only an idea, or text and numbers that have to move | `remotion-video` |
| Slides to present, and no video | `frontend-slides` |

Needs `ffmpeg`. If `mktg doctor` says it is missing, give the person the install line it prints and stop there. Everything you make goes to `marketing/video/<name>/` (keep intermediate cuts, previews and frame samples under `marketing/video/<name>/.scratch/` so Made for you shows only the finished video). Never write over the original.

## Clips from a long recording

**Trigger:** "cut my talk into clips", "clip a long video into shorts", "make shorts from this podcast recording", "turn my webinar into short videos", "cut the best parts from an interview", "I filmed something on my phone"

Read [references/clips-from-a-recording.md](references/clips-from-a-recording.md) and follow it. In short: write down every word, choose three to five passages that stand on their own, name each by its first and last words, and let [scripts/clips.mjs](scripts/clips.mjs) find the times, cut from the original and check the finished clips. A time you guess cuts into a word, and a passage that sounds finished to you may not be, because you know what came before.

## Phase 1: Detect Input

**Trigger:** "turn these screenshots into a video", "make a video from my slides"

- **Single pictures:** put them in the order they are told. File names like `slide_10` come before `slide_2` when a shell sorts them.
- **One tall picture:** the height divided by the number of slides has to come out even. Slice it first ([references/ffmpeg-recipes.md](references/ffmpeg-recipes.md)) and look at the first and the last slice.
- **A slide plan** in `marketing/content-specs/<name>.yaml`: it holds the text, the order and the size. Its fields are in [references/slideshow-spec-schema.md](references/slideshow-spec-schema.md).
- **No slides yet:** agree on the text first, with one of the five shapes in [references/slideshow-frameworks.md](references/slideshow-frameworks.md), then have them drawn (`creative` or `image-gen`).

## Phase 2: Choose the way

Take the middle one unless the person asked for something else, and say so in one line. It is good enough to post and takes minutes, not hours.

| Way | What it is | Take it when |
|---|---|---|
| Quick | Stills with a crossfade | You want to agree on order and pace, before anything nicer |
| Moving stills | A slow zoom on each still, with music or a voice | It goes in a feed |
| Animated | Text and numbers move, made in Remotion | The movement explains something. Read [references/remotion-archetypes.md](references/remotion-archetypes.md) |

Each slide stays long enough to be read aloud once, and never under three seconds.

## Phase 3: Make it

Use the commands in [references/ffmpeg-recipes.md](references/ffmpeg-recipes.md). They were run as they stand there. Two mistakes cost the most:

- **A looped still in front of `zoompan`** makes every frame of the loop into a whole slide, so four seconds become eight minutes.
- **Scaling the joined video instead of the slides** makes the text soft. Bring each slide to its final size first.

Music comes from the person, with a license for this use. Say which license in the report.

## Three openings for something new

When you build a new video from filmed material, make the first four seconds three times before the rest: one opens with the problem, one with the proof, one with how it is done. Each has to be clear without sound, and the video has to answer it later. Cut them with `mktg media encode opening.mp4 look.mp4 --preview-sec 4`, show the three with the one you would take, and let the person pick. Leave out the proof when there is no real one, and say so. A change to a video that is already agreed needs none of this.

## Finish and check

**Trigger:** "remove the background noise"

```bash
mktg media encode .scratch/joined.mp4 final.mp4 --preset vertical --fps 30 --loudnorm --json   # upright; --preset x or linkedin for wide
mktg media sample final.mp4 --out .scratch/look --cuts --json                                  # sheets of frames to look at
mktg media check final.mp4 --platform vertical --require-audio --json                          # drop --require-audio for a silent video
```

`encode` writes a new file with the size, colors and loudness the platforms take. It does not crop: a wide video stays wide under `--preset vertical`.

A steady noise behind a voice, such as a fan or a hiss, goes before `encode`: `ffmpeg -i in.mp4 -af "highpass=f=80,afftdn=nr=20:nf=-35" -c:v copy quieter.mp4`. Play both: noise that is still there wants `nf=-25`, a voice that sounds under water wants `nr=10`. Music and other voices stay.

Look at the frames, then go through "Look at the message first" in [references/edit-and-qa.md](references/edit-and-qa.md). A file that passes `check` can still say the wrong thing.

## Hand over

1. Say where the file is, its length and size, and report the check in the four lines of [references/edit-and-qa.md](references/edit-and-qa.md). Say when there are no captions, and when nobody has listened to it.
2. Surface the finished video in Made for you immediately:
   ```bash
   mktg show marketing/video/<name>/final.mp4 --as <agent> --json
   ```
3. When the video is prepared as a social or campaign post, stage it into Review and Calendar via `mktg studio do post.create --as <agent> --input - --json` (attaching `"media": [{"path": "marketing/video/<name>/final.mp4", "kind": "video", "alt": "<short description>"}]`, `dueAt`, and per-platform `versions`) followed by `mktg studio do post.ready --as <agent> --json '{"id":<id>}'`.
4. Add a row to `brand/assets.md`: `| <date> | video | <path> | video-content | <what it is, seconds, format> |`
5. `mktg run video-content --complete --writes <paths> --result success --json`

Posting and approval stay the person's separate yes. Hand back to `/cmo` with the path and what is still open.

## Anti-patterns

- **Making the next cut from an exported clip.** Every export loses quality, and the times no longer fit the transcript. Go back to the original.
- **Decorating a recording.** Frames, cards and rounded corners around a screen recording make the thing to see smaller on a phone. Fill the picture.
- **Calling it watched when you saw stills.** You then pass on a stutter or a cut word as checked.
- **Asking which tier, which codec, which bitrate.** The person cannot judge that. Decide, and say what you took.
