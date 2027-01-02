---
name: image-gen
description: "Generate on-brand still images (headers, heroes, banners, thumbnails) or edit one element while keeping the rest pixel-identical. Answers: does this fit our brand? For concepts, see creative. For AI video, see higgsfield-generate."
reads:
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/creative-kit.md
  - brand/landscape.md
writes:
  - brand/assets.md
depends-on: []
allowed-tools:
  - Bash(uv run *)
  - Bash(python3 *)
---

# Pictures for the brand

You decide what the picture shows, write the instruction for the model, and look at what comes back with the brand beside it. To change a picture that exists, go straight to [Image Editing](#image-editing).

**What is real stays real.** Never make up a product screen, a logo, a customer, a team member or a place that people will take for the real one. Take a screenshot, copy the logo file, ask for a photo. A made picture shows an idea or a mood.

## Which tool makes it

1. An image tool the agent app has, its own or a connected one.
2. The Gemini API, when `GEMINI_API_KEY` is set.
3. Neither: hand over the finished instruction and the size, so that the person can paste it into the tool they use. A key comes from https://aistudio.google.com/apikey. They put it in `.env.local` themselves. Never ask for it in the chat.

Pictures cost money. Check current pricing at https://ai.google.dev/gemini-api/docs/pricing (or the chosen tool's pricing page) first, say how many images, which tool, and the current estimated cost, and wait for a yes. One yes covers that number.

## Phase 1: Discovery

**Trigger:** "make a picture for the website", "draw a cover image"

Read what there is of `brand/creative-kit.md` (above all its "Visual Brand Style"), `voice-profile.md`, `positioning.md` and the claims to avoid in `landscape.md`. Without them it still works: take colors and style from the website or the logo, and say that you did.

Two things decide the picture. Ask only for what the request does not say, one at a time:

- **Where does it go?** That sets the shape.
- **What should somebody think or feel when they see it?**

| Goes to | Shape | Size |
|---|---|---|
| Blog header, thumbnail | 16:9 | 2K |
| Wide banner | 21:9 | 2K |
| Square post | 1:1 | 2K |
| Feed post | 4:5 | 2K |
| Story, cover of an upright video | 9:16 | 2K |
| Print, or a crop will be taken from it | as needed | 4K |

If a headline goes on top, keep that part of the picture empty and set the words with code. A model misspells words and prices.

## Phase 2: Write the instruction

Brief it like an art director, in full sentences. A list of keywords gives the picture everybody has.

Say in this order: what it is for, the scene, the one subject with its material and light, where it stands in the frame and where the empty space is, the mood, what must not be in it.

> A wide header for an article on coffee delivery. Early morning on a wet street, a paper bag stands on the step of a blue front door, still steaming. Low sun from the left, long shadow. The bag is in the right third, the left half is quiet gray pavement for a headline. Calm, awake. No people, no writing, no logo.

[references/prompt-patterns.md](references/prompt-patterns.md) has eight shapes of instruction, for photos, drawings and others. [references/visual-metaphors.md](references/visual-metaphors.md) helps when the subject is an idea such as trust or speed, and lists the pictures everybody is tired of.

### Brand Constraints (L3)

When the creative kit has a "Visual Brand Style", write its light, background, framing, mood and "avoid" list into the sentences. Its reference prompts are the frame, and you change the subject. A different style needs the person's word, and holds for this picture only.

## Phase 3: Make it

With Gemini, first look up the current supported image-generation model ID at https://ai.google.dev/gemini-api/docs/image-generation (or https://ai.google.dev/gemini-api/docs/models) and never guess a model name. Save as `make.py` and run with `uv run --with google-genai --with pillow python make.py`:

```python
import io, os
from pathlib import Path
from google import genai
from google.genai import types
from PIL import Image

to = Path("marketing/images/<slug>/header.png")
to.parent.mkdir(parents=True, exist_ok=True)  # before the request: the answer is paid for and comes once
client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
answer = client.models.generate_content(
    model=os.environ["GEMINI_IMAGE_MODEL"],  # verified current model ID from https://ai.google.dev/gemini-api/docs/image-generation
    contents=["<the instruction>"],  # to work from pictures, add them: Image.open("last.png")
    config=types.GenerateContentConfig(
        response_modalities=["TEXT", "IMAGE"],
        image_config=types.ImageConfig(aspect_ratio="16:9", image_size="2K"),
    ),
)
for part in answer.parts:
    if part.inline_data:
        Image.open(io.BytesIO(part.inline_data.data)).save(to)
    elif part.text:
        print(part.text)
```

Check the docs above for transparent-background support, higher-detail tiers, and per-resolution pricing before choosing a model. If an API call rejects a model ID, re-check https://ai.google.dev/gemini-api/docs/models instead of guessing.

**Look at it before you show it,** at full size and as small as it will be used: hands, faces, letters, things that melt into each other, the empty space, the colors of the brand. Throw away what is wrong and say so. Does it claim something the brand must not claim?

## Phase 4: Iterate

**Trigger:** "the picture does not look like our brand", "this blog image looks off brand"

Show the picture and ask for one change at a time. Name what is off in the words of the creative kit: "the kit says warm side light, this is flat and blue". For light, mood or framing, send the last picture again with the instruction. For a new idea, start a new instruction. After three tries that do not get closer, the idea is wrong, so change it.

## Image Editing

**Trigger:** "change one thing on this picture", "change the price on this picture", "remove something from this photo", "erase a person from the background", "make this photo brighter", "the photo is too dark"

Keep the original file. Every step writes a new one.

- **The whole look may change** (style, season, background): send the picture with the instruction, as in Phase 3.
- **Only one thing may change:** a model always draws the whole picture again, and small things shift that nobody asked for. Put only the changed part back. [references/change-only-this.md](references/change-only-this.md) has the steps and a script that checks the rest pixel by pixel.
- **Too dark or too bright:** no model. `ffmpeg -i photo.jpg -vf eq=gamma=1.4 -q:v 2 brighter.jpg` changes the light and nothing else. Under 1 it gets darker.
- **Words, numbers and prices:** set them with code on the original, never with the model. The same page shows how. If the file it was made from exists (HTML, a design file, an ad pack), change it there.

## Hand over

1. Save it where the project keeps its pictures, otherwise in `marketing/images/<slug>/`, as `.png`. Make smaller copies from that file.
2. Add a row to `brand/assets.md`: `| <date> | image | <path> | image-gen | <what it shows, for what> |`
3. `mktg run image-gen --complete --writes <paths> --result success --json`

Say what it cost and what you did not check. Hand back to `/cmo`.

## Anti-patterns

- **Starting before you know where it goes.** A square cut out of a wide picture loses its subject.
- **Leaving the brand's style quietly.** Every picture may be good, and together they look like five companies.
- **Ten variations at once.** They cost ten times as much and nobody can choose. Make one, look, change one thing.
- **Saying the rest stayed the same because it looks the same.** Compare the pixels.
