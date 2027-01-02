# Clips from a long recording

You end with three to five short clips, a caption file for each, and `cuts.json`, the list of cuts that made them. When the person wants one clip longer, you change a line in that list and cut again from the original.

Use recordings the person made or may use. When somebody else speaks in it, ask whether they agreed to be shown.

## 1. Write down every word

```bash
mktg transcribe talk.mp4 --words --output marketing/video/harbor-talk --json
```

This runs on the person's computer and gives two files: `talk.txt`, the sentences to read, and `talk.wav.srt`, every word with its time. If whisper is missing, the command says how to install it. `--with elevenlabs` does the same without whisper, costs money and asks for a yes first.

A pause with loud noise in it, such as music or a full hall, can put the words beside it seconds off. Steps 3 and 5 find that.

## 2. Choose the passages

Read the whole text once before you choose. Take a passage when all of this is true:

- **It starts by itself.** Nobody needs what came before. "That is why it failed" does not start by itself.
- **It ends.** The thought is complete, and so is its limit. When the speaker goes on with "but only for small shops", that belongs in the clip or the clip is out. Without it you change what they said.
- **There is one thing in it to tell somebody else:** a number, a story, a mistake, a step to copy, an opinion some people will not share.
- **It opens with that thing,** or comes to it within a few seconds. Throat clearing, thanks and "so, yeah" stay out.

Twenty to sixty seconds is usual. Shorter is fine when the thought is whole. Three good ones are better than five with two weak ones, and it is a real answer to say that a recording holds only two.

Leave out customers' names, figures and stories that were told to a closed room, unless the person says yes to exactly those.

## 3. Name each passage by its words

Write `cuts.json` in the same folder. You give words and never times:

```json
{
  "source": "/full/path/to/talk.mp4",
  "words": "talk.wav.srt",
  "clips": [
    { "name": "call-who-left", "from": "If you remember one", "to": "what to fix.", "speaker": 0.7 },
    { "name": "cheaper-is-wrong", "from": "Here is what we did", "to": "not cheaper." }
  ]
}
```

The recording stays where it is, so give its full path. A short path counts from the folder of `cuts.json`. Copy `from` and `to` out of the transcript, three to five words each. Then look at the plan:

```bash
node scripts/clips.mjs plan marketing/video/harbor-talk/cuts.json
```

`scripts/clips.mjs` is in this skill's folder. The transcript tells it about where the first and the last word are, and it finds the pause beside them in the sound. It leaves up to 0.3 seconds of air, never more than half of that pause, so the next word stays out. It prints the words of each clip and the ten seconds after it. A line with `LOOK` says that no pause can be heard at that edge, because the next word follows at once or something loud is under it: begin or end at another sentence. A sentence of one word, such as "Yes.", that runs into the next one can land on the wrong side without a `LOOK`. Step 5 finds it.

## 4. Make it upright

A clip for a phone is upright, and a talk is filmed wide. Look where the speaker is:

```bash
ffmpeg -ss 64 -i talk.mp4 -frames:v 1 frame.png
```

`speaker` is the middle of the face as a share of the width: 0.5 is the centre, 0.7 is right of it. The crop has the full height and no black bars. Leave `speaker` out and the clip stays wide. Do that when a slide or a screen has to be read, or when the speaker walks through the picture.

## 5. Cut, then check what came out

```bash
node scripts/clips.mjs cut marketing/video/harbor-talk/cuts.json
node scripts/clips.mjs check marketing/video/harbor-talk/cuts.json -- --language en
```

`cut` writes `clips/<name>.mp4`, `.srt` and `.png`. Open every `.png`: it shows start, middle and end, and the face has to be whole in all three.

`check` writes each finished clip down again and compares its first and last words with the plan. Name the language of the recording, because a few seconds are too short to guess it from. Read the two texts when it says `LOOK`. "8" for "eight" is fine. A word too many or too few is a wrong cut: move that edge and cut again.

**Then ask somebody who did not choose the cuts.** You know the whole talk, so every clip sounds finished to you. Give a helper agent, or the person, only what `plan` printed for one clip, the words in it and the ten seconds after it, and ask two things: is the thought finished, and does what follows change its meaning? On a "no", move the edge or drop the clip. When nobody else could look, say that in the report.

Listen to the first and the last second of each clip. If you cannot hear, say so.

## 6. Captions

**Trigger:** "add subtitles to a clip", "put captions on this video"

The `.srt` beside each clip holds captions of one short line each. Put names and numbers right in it, because whisper guesses at both. Where a platform takes a caption file, it is uploaded with the clip.

Captions inside the picture need more. Some builds of ffmpeg cannot draw text. This shows whether yours can:

```bash
ffmpeg -hide_banner -filters | grep -E " (subtitles|drawtext) "
```

No line means no. Then `remotion-video` draws them from the same `.srt`. Somebody who scrolls with the sound off gets nothing from a clip without captions, so say it plainly when one goes out that way.

## 7. Hand over

```bash
mktg media encode clips/call-who-left.mp4 final/call-who-left.mp4 --preset vertical --fps 30 --loudnorm --json
```

Use `--preset x` or `linkedin` for a wide clip, and the frame rate of the recording. Then look at the message, as [edit-and-qa.md](edit-and-qa.md) says, and report:

| Clip | In the recording | Seconds | It says | Captions | Read by somebody else |
|---|---|---|---|---|---|
| call-who-left | 1:04 to 1:09 | 5.7 | Call the people who left | file beside it, not in the picture | yes, finished |

Add one line on what you left out and why, so that the person can bring it back.
