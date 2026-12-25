# /// script
# requires-python = ">=3.10"
# dependencies = ["python-pptx"]
# ///
"""Read a PowerPoint file: texts, tables, chart numbers, pictures and speaker notes, slide by slide.

  uv run scripts/extract-pptx.py talk.pptx old-deck

Writes old-deck/slides.json and the pictures into old-deck/pictures/. The .pptx is only read.
What it cannot read (SmartArt, video, drawings) stands in "not_read" of its slide.
"""

import json
import sys
from pathlib import Path

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE


def every_shape(shapes):
    """Shapes from top to bottom, also those inside groups."""
    for shape in sorted(shapes, key=lambda s: (s.top or 0, s.left or 0)):
        if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from every_shape(shape.shapes)
        else:
            yield shape


def picture_in(shape):
    try:
        return shape.image
    except (AttributeError, ValueError):  # no picture, or one that is only linked
        return None


def chart_numbers(chart):
    plot = chart.plots[0]
    return {
        "type": "chart",
        "kind": str(chart.chart_type).split(" ")[0].lower(),
        "categories": [str(c) for c in plot.categories],
        "series": [{"name": s.name, "values": list(s.values)} for s in plot.series],
    }


def read_slide(number, slide, out):
    title = slide.shapes.title
    found = {"number": number, "title": title.text_frame.text if title is not None else "", "content": [], "notes": "", "not_read": []}
    if slide._element.get("show") == "0":
        found["hidden"] = True
    pictures = 0
    for shape in every_shape(slide.shapes):
        if title is not None and shape.shape_id == title.shape_id:
            continue
        image = picture_in(shape)
        if image is not None:
            pictures += 1
            path = out / "pictures" / f"slide{number}-{pictures}.{image.ext}"
            path.write_bytes(image.blob)
            found["content"].append({"type": "picture", "path": str(path.relative_to(out)), "alt": shape._element._nvXxPr.cNvPr.get("descr", "")})
        elif getattr(shape, "has_table", False) and shape.has_table:
            found["content"].append({"type": "table", "rows": [[cell.text for cell in row.cells] for row in shape.table.rows]})
        elif getattr(shape, "has_chart", False) and shape.has_chart:
            try:
                found["content"].append(chart_numbers(shape.chart))
            except (IndexError, KeyError, ValueError, NotImplementedError):
                found["not_read"].append(f"chart: {shape.name}")
        elif shape.has_text_frame:
            lines = [{"level": p.level, "text": p.text} for p in shape.text_frame.paragraphs if p.text.strip()]
            if lines:
                found["content"].append({"type": "text", "lines": lines})
        else:
            found["not_read"].append(shape.name)
    if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
        found["notes"] = slide.notes_slide.notes_text_frame.text
    return found


def main():
    if len(sys.argv) != 3:
        sys.exit("Usage: uv run scripts/extract-pptx.py <talk.pptx> <folder to write into>")
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    if source.suffix.lower() != ".pptx":
        sys.exit("Only .pptx can be read. Ask for the deck saved as .pptx, or as a PDF.")
    (out / "pictures").mkdir(parents=True, exist_ok=True)
    slides = [read_slide(i, slide, out) for i, slide in enumerate(Presentation(str(source)).slides, 1)]
    (out / "slides.json").write_text(json.dumps(slides, indent=2, ensure_ascii=False), encoding="utf-8")
    for s in slides:
        kinds = ", ".join(c["type"] for c in s["content"]) or "nothing but the title"
        missed = f"  NOT READ: {', '.join(s['not_read'])}" if s["not_read"] else ""
        print(f"{s['number']}. {s['title'] or '(no title)'}{' (hidden)' if s.get('hidden') else ''}: {kinds}{missed}")
    print(f"{len(slides)} slides in {out / 'slides.json'}")


main()
