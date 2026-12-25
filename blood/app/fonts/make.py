# /// script
# dependencies = ["fonttools==4.60.1", "brotli==1.1.0", "skia-pathops==0.9.2"]
# ///
"""Cuts the still faces the window uses out of Studio's own Inter, and one of its signs.

Blood's ui takes a font file as it is: no weight on an axis, no letter spacing,
no line height. So each of the three is put into the file here.

It draws a letter in any size and colour, and a picture only in its own. So the
signs, which Studio draws as lines, become the letters of a font.

    uv run blood/app/fonts/make.py
"""

import re
from pathlib import Path

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Subsetter
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
UI = HERE.parents[2] / "studio/ui"
SOURCE = UI / "fonts/inter.woff2"
SMALLER = 0.975  # size-adjust in tokens.css

# name: weight, letter spacing in em, line height in em (tokens.css, home.css), and how
# much higher the letters stand in it, in em. The browser rounds the parts of a line to
# whole points and ui does not. These put both on the same pixel.
FACES = {
    "text": (380, 0, 1.4, 0.05),
    "strong": (460, 0, 1.4, 0.05),
    "mark": (600, 0, 1.4, 0),
    "hello": (480, -0.023, 1.2, 0.018),
    "title": (460, -0.026, 30 / 26, 0.018),
    "lead": (380, -0.01, 25 / 17, 0.03),
    "loud": (380, -0.02, 28 / 22, 0.02),
}


def cut(name: str, weight: int, spacing: float, line: float, lift: float) -> None:
    font = instantiateVariableFont(TTFont(SOURCE, recalcTimestamp=False), {"wght": weight})
    font.flavor = None
    em = font["head"].unitsPerEm = round(font["head"].unitsPerEm / SMALLER)
    hhea, os2 = font["hhea"], font["OS/2"]
    # The browser sets half of what is left of a line above the letters and half below.
    room = (line * em - hhea.ascent + hhea.descent) / 2
    up, down = round(hhea.ascent + room - lift * em), round(hhea.descent - room - lift * em)
    hhea.ascent, hhea.descent, hhea.lineGap = up, down, 0
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = up, down, 0
    os2.usWinAscent, os2.usWinDescent = up, -down
    if spacing:
        widths = font["hmtx"].metrics
        for glyph, (width, left) in widths.items():
            if width:
                widths[glyph] = (width + round(spacing * em), left)
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = f"InterStudio-{name}"
    font.save(HERE / f"{name}.ttf")


# What the table of the leads says where there is no answer. A browser slants the letters itself.
SLANTED = "No Not known Did not work With your CMO"
SLANT = 0.25


def slant() -> None:
    font = TTFont(HERE / "text.ttf", recalcTimestamp=False)
    few = Subsetter()
    few.populate(text=SLANTED)
    few.subset(font)
    letters = font.getGlyphSet()
    leaning = {}
    for name in font.getGlyphOrder():
        plain, pen = DecomposingRecordingPen(letters), TTGlyphPen(None)
        letters[name].draw(plain)
        plain.replay(TransformPen(pen, (1, 0, SLANT, 1, 0, 0)))
        leaning[name] = pen.glyph()
    for name, glyph in leaning.items():
        font["glyf"][name] = glyph
        font["hmtx"][name] = (font["hmtx"][name][0], getattr(glyph, "xMin", 0))
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = "InterStudio-slant"
    font.save(HERE / "slant.ttf")


# What nobody may read over a shoulder. The Mac's window has no field for it, so every letter is the same dot.
DOT = 0x2022


def hidden() -> None:
    font = TTFont(HERE / "text.ttf", recalcTimestamp=False)
    letters = [0x20, *range(0x21, 0x7F), *range(0xA1, 0x100)]
    few = Subsetter()
    few.populate(unicodes=[DOT])
    few.subset(font)
    dot = font.getBestCmap()[DOT]
    font["glyf"][".notdef"], font["hmtx"][".notdef"] = font["glyf"][dot], font["hmtx"][dot]
    for table in font["cmap"].tables:
        table.cmap = {letter: dot for letter in letters}
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = "InterStudio-hidden"
    font.save(HERE / "hidden.ttf")


# Where Studio draws them, and how thick the line is there on the 24 grid.
DRAWN = {"parts/icons.tsx": ("", 1.7), "parts/marks.tsx": ("", 2.0), "post/as-seen.tsx": ("Seen", 1.8)}
GRID, FINE = 24, 100
SOLID = {"Play": "M7 4v16l13-8z"}
# On a clip these are filled.
FILLED = ("Heart", "Comment", "Save", "Send")


def drawings() -> dict[str, tuple[str, float]]:
    found: dict[str, tuple[str, float]] = {}
    for file, (group, line) in DRAWN.items():
        text = (UI / file).read_text()
        for name, path in re.findall(r'^  (\w+): (?:\[(?:"[^"]*"), )?"(M[^"]+)"', text, re.M):
            found[group + name] = (path, 2.6 if name == "more" else line)
        if globe := re.search(r'^const GLOBE.*"(M[^"]+)"', text, re.M):
            found["web"] = (globe[1], line)
    return found | {name: (path, 0) for name, path in SOLID.items()} | {f"Full{name}": (found[f"Seen{name}"][0], 0) for name in FILLED}


def letter(path: str, line: float):
    shape = pathops.Path()
    # Down is up in a font.
    parse_path(path, TransformPen(shape.getPen(), (FINE, 0, 0, -FINE, 0, GRID * FINE)))
    if line:
        shape.stroke(line * FINE, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
        shape.convertConicsToQuads(0.5)
    shape.simplify(fix_winding=True)
    pen = TTGlyphPen(None)
    shape.draw(Cu2QuPen(pen, 1.0))
    return pen.glyph()


def signs() -> None:
    drawn = drawings()
    em, first = GRID * FINE, 0xE000
    font = FontBuilder(em)
    names = [f"sign.{name}" for name in drawn]
    font.setupGlyphOrder([".notdef", *names])
    font.setupCharacterMap({first + at: name for at, name in enumerate(names)})
    font.setupGlyf({".notdef": TTGlyphPen(None).glyph()} | {f"sign.{name}": letter(*how) for name, how in drawn.items()})
    left = font.font["glyf"]
    font.setupHorizontalMetrics({name: (em, getattr(left[name], "xMin", 0)) for name in [".notdef", *names]})
    font.setupHorizontalHeader(ascent=em, descent=0)
    font.setupOS2(sTypoAscender=em, sTypoDescender=0, sTypoLineGap=0, usWinAscent=em, usWinDescent=0)
    font.setupNameTable({"familyName": "InterStudio-signs", "styleName": "Regular"})
    font.setupPost()
    font.font.recalcTimestamp = False
    font.font["head"].created = font.font["head"].modified = 0
    font.save(HERE / "signs.ttf")
    rows = "\n".join(f'pub const {re.sub("(?<!^)(?=[A-Z])", "_", name).upper()}: str = "\\u{{{first + at:X}}}"' for at, name in enumerate(drawn))
    (HERE.parent / "signs.blood").write_text(f"/// The letters of `fonts/signs.ttf`. Written by `fonts/make.py`.\nnamespace studio.signs\n\n{rows}\n")


for name, how in FACES.items():
    cut(name, *how)
slant()
hidden()
signs()
