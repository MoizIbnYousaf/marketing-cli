# Change only this

The person points at one thing: a cup that has to go, a sign that is out of date. An image model answers with a whole new picture in which faces, letters and shades have moved a little. So let it draw, and take only the one part from its answer.

## The box

1. Open the original and find the box around the thing, as left, top, right, bottom in pixels. Take in its shadow and reflection, and leave some even background at each side: the edge is softened inside the box.
2. Cut out the square the model gets:

```bash
uv run --with pillow python scripts/change_box.py ask photo.png --box 620,340,880,470
```

3. Send `photo-ask.png` with a short instruction and ask for a square picture (1:1): "Remove the cup and continue the wooden table. Change nothing else." Say the price first and wait for a yes.
4. Put the box back:

```bash
uv run --with pillow python scripts/change_box.py paste photo.png edited.png --box 620,340,880,470 --out photo-new.png
```

The script brings the answer to the right size, pastes the box with a soft edge that stays inside it, and counts what changed outside. That has to be 0.00%. It also says how much the model had changed out there.

5. Open `photo-new-seam.png` at full size. If you see where the box ends, take a larger box that ends on something even, or raise `--soft`. If light or grain do not fit, ask the model again. Do not paint over a seam.

The result is a `.png`. When a `.jpg` is needed, make it from that file at the very end, because saving a JPEG changes every pixel a little.

`scripts/change_box.py` is in this skill's folder. Without `uv`, any Python with Pillow runs it.

## Words, numbers and prices

A model writes "$4.05" where you asked for "$4.50", and it looks right at a glance. Set text with code:

```python
from PIL import Image, ImageChops, ImageDraw, ImageFont

FONT, OLD, NEW = "brand/fonts/Brand-Bold.ttf", "$4.50", "$5.25"
label = (730, 262, 990, 390)          # inside the label: one flat color, the old price, nothing else

picture = Image.open("photo.png").convert("RGB")
flat = picture.getpixel(label[:2])
color = "white"                      # the color of the old text
part = picture.crop(label)
old = ImageChops.difference(part, Image.new("RGB", part.size, flat)).convert("L").point(lambda v: 255 if v > 20 else 0).getbbox()

drawn = ImageFont.truetype(FONT, 200).getbbox(OLD)          # how large the old text was set
font = ImageFont.truetype(FONT, round(200 * (old[3] - old[1]) / (drawn[3] - drawn[1])))
was, now = font.getbbox(OLD), font.getbbox(NEW)
draw = ImageDraw.Draw(picture)
draw.rectangle(label, fill=flat)
middle = label[0] + (old[0] + old[2]) / 2                   # for text that starts at the left: keep old[0] instead
draw.text((middle - (now[0] + now[2]) / 2, label[1] + old[1] - was[1]), NEW, font=font, fill=color)
picture.save("photo-new.png")
```

- This takes the size and the place from the old text, and it only works on a flat color. On wood, fabric or a gradient, let the model empty the box first, as above, and then set the text.
- Use the font of the picture. If you do not have the file, ask for it, or set all the text on the picture again in one font you do have, so that nothing looks patched.
- Look at the label at full size, old and new side by side. Is a rest of an old letter left? Then read the new text letter by letter.
- A changed price is a promise. Ask where else the old one still stands: the website, the ads, the shop.
