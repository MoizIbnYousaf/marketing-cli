# One film, several places

Use this when a finished film has to go to Instagram Reels, TikTok, YouTube Shorts, LinkedIn or X, and nobody should rebuild the ffmpeg by hand.

The command reads the delivery table in the program. The same facts for a person sit in the social-campaign skill, under `references/platform-specs.md`. The page where you post has the last word.

```bash
mktg media repurpose marketing/video/<name>/final.mp4 --platforms ig,tiktok,shorts,linkedin,x --dry-run --json
mktg media repurpose marketing/video/<name>/final.mp4 --platforms ig,tiktok,shorts,linkedin,x --json
```

`--dry-run` writes nothing. It refuses what the real run would refuse. Without it, each place gets a folder in the film's own `marketing/video/<name>/`. A film from anywhere else goes to `marketing/video/<file name>/`, and `--out` names another folder:

- `video.mp4`, H.264, yuv420p, bt709, faststart
- covers in the ratios that place uses
- `caption.txt`, the text of the post and nothing else. How people write there is `note` in the manifest: follow it, never paste it
- for Shorts, `title.txt` and `playlist.txt`

`--fit blur` (the default) fills a different shape with a blurred copy of the picture. `--fit crop` takes the middle. `--headline` draws at most 48 letters on the covers, on up to three lines inside the safe zone. It needs FFmpeg with `drawtext`: on a Mac that is `brew install ffmpeg-full`, first in `PATH`. `--caption` is the text of each `caption.txt`. `--playlist` writes a name you already chose; the command does not pick a playlist.

The original soundtrack is copied when it is already AAC. Any other soundtrack is re-encoded to AAC. Music is never added. A film from a phone is turned upright, and one with more frames a second than a place takes comes down to its limit. No file is ever overwritten, the source included: when one is there already, the run is refused.

A film too long or too short for one of the places is refused before anything is made. Cut it first, or leave that place out.

Then check and look:

```bash
mktg media check marketing/video/<name>/ig/video.mp4 --platform ig --json
mktg media sample marketing/video/<name>/ig/video.mp4 --out marketing/video/<name>/.scratch/look --json
```

Look at the covers and the first seconds of each export. A file that passes `check` can still say the wrong thing. Posting stays the person's yes.
