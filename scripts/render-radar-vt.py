"""Render a Rex VT capture for visual review with the system's Pango tools.

Usage: uv run --offline --no-project python scripts/render-radar-vt.py path/*.vt
Only printable text, CRLF, 24-bit foreground/background, reset and bold.
"""
import argparse
import html
from pathlib import Path
import re
import subprocess
import tempfile


def markup(vt):
    fg, bg, weight = "#ffffff", "#000000", "normal"
    spans = []
    for part in re.split(r"(\x1b\[[0-9;]*m)", vt.rstrip("\r\n")):
        if not part:
            continue
        if part.startswith("\x1b["):
            params = [int(s or 0) for s in part[2:-1].split(";")]
            if params == [0]:
                fg, bg, weight = "#ffffff", "#000000", "normal"
            elif params == [1]:
                weight = "bold"
            elif len(params) == 5 and params[:2] in ([38, 2], [48, 2]):
                color = "#" + bytes(params[2:]).hex()
                if params[0] == 38:
                    fg = color
                else:
                    bg = color
            else:
                raise ValueError("Unexpected SGR in capture")
        else:
            text = part.replace("\r\n", "\n")
            if re.search(r"[\x00-\x09\x0b-\x1f\x7f-\x9f]", text):
                raise ValueError("Unexpected control in capture")
            spans.append(f'<span foreground="{fg}" background="{bg}" weight="{weight}">'
                         f'{html.escape(text)}</span>')
    return "".join(spans)


def render(path, size):
    if path.suffix != ".vt":
        raise ValueError("Expected a .vt capture")
    with tempfile.TemporaryDirectory() as tmp:
        source = Path(tmp) / "capture.markup"
        source.write_text(markup(path.read_text(encoding="utf-8")), encoding="utf-8")
        subprocess.run(["pango-view", "--no-display", "--font=DejaVu Sans Mono " + str(size),
                        "--markup", "--pixels", "--margin=0", "--output", path.with_suffix(".png"),
                        source], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="+")
    parser.add_argument("--size", type=int, default=18)
    args = parser.parse_args()
    for path in args.files:
        render(path, args.size)
