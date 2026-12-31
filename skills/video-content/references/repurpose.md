# One film, several places

Use this when a finished film has to go to Instagram Reels, TikTok, YouTube Shorts, LinkedIn or X, and nobody should rebuild the ffmpeg by hand.

The command reads the delivery table in the program. The same facts for a person sit in the social-campaign skill, under `references/platform-specs.md`. The page where you post has the last word.

```bash
mktg media repurpose marketing/video/<name>/final.mp4 --platforms ig,tiktok,shorts,linkedin,x --dry-run --json
mktg media repurpose marketing/video/<name>/final.mp4 --platforms ig,tiktok,shorts,linkedin,x --json
```

`--dry-run` writes nothing. Without it, each place gets a folder under `marketing/video/<name>/`:

- `video.mp4`, H.264, yuv420p, bt709, faststart
- covers in the ratios that place uses
- `caption.txt`, a stub that follows that place's caption and hashtag norms
- for Shorts, `title.txt` and `playlist.txt`

`--fit blur` (the default) fills a different shape with a blurred copy of the picture. `--fit crop` takes the middle. `--headline` draws at most 48 letters on the covers, inside the safe zone. `--caption` fills the first line of each stub. `--playlist` writes a name you already chose; the command does not pick a playlist.

The original soundtrack is copied when it is already AAC. Any other soundtrack is re-encoded to AAC. Music is never added. The source file is never overwritten.

A film longer than a place allows is refused for that run. Cut it first.

Then check and look:

```bash
mktg media check marketing/video/<name>/ig/video.mp4 --platform ig --json
mktg media sample marketing/video/<name>/ig/video.mp4 --out marketing/video/<name>/.scratch/look --json
```

Look at the covers and the first seconds of each export. A file that passes `check` can still say the wrong thing. Posting stays the person's yes.
