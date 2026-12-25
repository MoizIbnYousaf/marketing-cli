"""Change one box of a picture and leave every other pixel as it is.

An image model draws the whole picture again. So it gets a square around the box, and only the box
goes back onto the original. Needs Pillow:

  uv run --with pillow python scripts/change_box.py ask   photo.png --box 620,340,880,470
  uv run --with pillow python scripts/change_box.py paste photo.png edited.png --box 620,340,880,470 --out photo-new.png

ask   writes photo-ask.png, the square to send to the model with the instruction.
paste puts the box from the model's answer onto the original, checks that nothing outside it changed,
      and writes photo-new-seam.png, the box and its edge at full size, to look at.
The original is never written to.
"""

import argparse
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageOps


def opened(path):
    """The picture as it is seen: a phone photo may be stored on its side."""
    picture = ImageOps.exif_transpose(Image.open(path))
    return picture.convert("RGBA" if "A" in picture.getbands() or "transparency" in picture.info else "RGB")


def square_around(box, size):
    """Twice the longer side of the box, at least 512 pixels, moved to stay inside the picture."""
    x0, y0, x1, y1 = box
    width, height = size
    side = min(max(2 * max(x1 - x0, y1 - y0), 512), width, height)
    if side < max(x1 - x0, y1 - y0):
        sys.exit("The box is longer than the short side of the picture. Change it in two halves, or make a new picture.")
    left = min(max((x0 + x1 - side) // 2, 0), width - side)
    top = min(max((y0 + y1 - side) // 2, 0), height - side)
    return left, top, left + side, top + side


def soft_mask(box, size, soft):
    """White in the box, fading to black at its edge. Nothing outside it. No fade where the picture ends."""
    x0, y0, x1, y1 = box
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    for i in range(soft + 1):
        inner = (x0 + i * (x0 > 0), y0 + i * (y0 > 0), x1 - 1 - i * (x1 < size[0]), y1 - 1 - i * (y1 < size[1]))
        if inner[0] <= inner[2] and inner[1] <= inner[3]:
            draw.rectangle(inner, fill=round(255 * (i + 1) / (soft + 1)))
    return mask


def changed_outside(one, other, box):
    """The share of pixels outside the box that differ."""
    difference = Image.new("L", one.size, 0)
    for band in ImageChops.difference(one, other).split():
        difference = ImageChops.lighter(difference, band)
    difference.paste(0, box)
    outside = one.width * one.height - (box[2] - box[0]) * (box[3] - box[1])
    return (one.width * one.height - difference.histogram()[0]) / max(outside, 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=["ask", "paste"])
    parser.add_argument("original", type=Path)
    parser.add_argument("edited", type=Path, nargs="?")
    parser.add_argument("--box", required=True, help="left,top,right,bottom in pixels of the original")
    parser.add_argument("--soft", type=int, default=8, help="width of the soft edge inside the box, in pixels")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()

    original = opened(args.original)
    box = tuple(int(part) for part in args.box.split(","))
    if len(box) != 4 or not (0 <= box[0] < box[2] <= original.width and 0 <= box[1] < box[3] <= original.height):
        sys.exit(f"The box has to lie inside the picture, which is {original.width}x{original.height}.")
    square = square_around(box, original.size)

    if args.what == "ask":
        out = args.out or args.original.with_name(f"{args.original.stem}-ask.png")
        if out.resolve() == args.original.resolve():
            sys.exit("--out is the original. Choose another name.")
        original.crop(square).save(out)
        print(f"{out}: send this square to the model. Ask for a square picture back.")
        return

    if args.edited is None or args.out is None:
        sys.exit("paste needs the model's picture and --out.")
    if args.out.resolve() == args.original.resolve() or args.out.suffix.lower() != ".png":
        sys.exit("--out has to be a new .png file: a JPEG would change every pixel again.")
    edited = opened(args.edited).convert(original.mode)
    if abs(edited.width / edited.height - 1) > 0.02:
        sys.exit(f"The model's picture is {edited.width}x{edited.height}, not square, so nothing in it fits. Ask again for 1:1.")
    side = square[2] - square[0]
    whole = original.copy()
    whole.paste(edited.resize((side, side), Image.Resampling.LANCZOS), square[:2])
    result = Image.composite(whole, original, soft_mask(box, original.size, args.soft))
    result.save(args.out)

    left = changed_outside(opened(args.original), opened(args.out), box)
    seam = args.out.with_name(f"{args.out.stem}-seam.png")
    result.crop((max(box[0] - 60, 0), max(box[1] - 60, 0), min(box[2] + 60, original.width), min(box[3] + 60, original.height))).save(seam)
    print(f"{args.out}: {left:.2%} of the pixels outside the box changed. In the model's own picture it was {changed_outside(original, whole, box):.0%} of the whole outside.")
    print(f"Look at {seam} at full size.")
    if left > 0:
        sys.exit(1)


main()
