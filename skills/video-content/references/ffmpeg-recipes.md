# ffmpeg recipes

Every command here was run on ffmpeg 9.1 with three slides of 1080x1920. Change the numbers, keep the shape. `ffprobe -v error -show_entries format=duration -of csv=p=0 file.mp4` prints the length: compare it with the one you expect after each step.

## Slice one tall picture

Three slides, each 3840 high, brought to 1080x1920:

```bash
for i in 0 1 2; do
  ffmpeg -i tall.png -vf "crop=iw:3840:0:$((i * 3840)),scale=1080:1920" -frames:v 1 "slide_$((i + 1)).png"
done
```

## Quick: stills with a crossfade

Each still is there for 3.5 seconds and the fade takes 0.5. Fade number n starts at `n x (3.5 - 0.5)`: 3, 6, 9 and so on.

```bash
ffmpeg -loop 1 -t 3.5 -i slide_1.png -loop 1 -t 3.5 -i slide_2.png -loop 1 -t 3.5 -i slide_3.png \
  -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.5:offset=3[a];[a][2:v]xfade=transition=fade:duration=0.5:offset=6[v]" \
  -map "[v]" -r 30 -c:v libx264 -crf 18 -pix_fmt yuv420p joined.mp4
```

## Moving stills

One part for each slide, then the join. There is no `-loop` before the picture: `zoompan` makes the 120 frames (4 seconds) out of the one it gets. Scaling up first keeps the zoom from shaking.

```bash
# zoom in, for slides 1, 3, 5
ffmpeg -i slide_1.png -vf "scale=4320:-2,zoompan=z='1+0.12*on/120':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=120:s=1080x1920:fps=30" \
  -c:v libx264 -crf 16 -pix_fmt yuv420p part_1.mp4

# zoom out, for slides 2, 4, 6: only z changes
#   z='1.12-0.12*on/120'

ffmpeg -i part_1.mp4 -i part_2.mp4 -i part_3.mp4 \
  -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.5:offset=3.5[a];[a][2:v]xfade=transition=fade:duration=0.5:offset=7[v]" \
  -map "[v]" -c:v libx264 -crf 16 -pix_fmt yuv420p joined.mp4
```

Three parts of 4 seconds give 11 seconds. The zoom takes the outer 6% of the picture on each side, so keep text away from the edge.

## Sound

Music alone, 11 seconds long, faded out over the last two:

```bash
ffmpeg -i joined.mp4 -stream_loop -1 -i music.wav \
  -filter_complex "[1:a]volume=0.2,afade=t=out:st=9:d=2[m]" \
  -map 0:v -map "[m]" -t 11 -c:v copy -c:a aac -b:a 192k with_sound.mp4
```

A voice with music under it. The music gets quieter while somebody speaks. `normalize=0` matters: without it ffmpeg makes the voice half as loud.

```bash
ffmpeg -i joined.mp4 -i voice.wav -stream_loop -1 -i music.wav \
  -filter_complex "[1:a]aresample=48000,apad,asplit[v1][v2];[2:a]aresample=48000,volume=0.3[m];[m][v1]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[d];[d][v2]amix=inputs=2:normalize=0,afade=t=out:st=9:d=2[a]" \
  -map 0:v -map "[a]" -t 11 -c:v copy -c:a aac -b:a 192k with_sound.mp4
```

When a platform refuses a file without a sound track, give it a silent one:

```bash
ffmpeg -i joined.mp4 -f lavfi -i anullsrc=r=48000:cl=stereo -map 0:v -map 1:a -shortest -c:v copy -c:a aac with_sound.mp4
```

## Cover and preview

```bash
ffmpeg -ss 1.2 -i final.mp4 -frames:v 1 cover.png
ffmpeg -t 3 -i final.mp4 -vf "fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" preview.gif
```

Choose the time of the cover by looking. The first frame of a video that fades in is often empty.

The final file always comes from `mktg media encode`, which sets the size, the colors and the loudness and checks them.
