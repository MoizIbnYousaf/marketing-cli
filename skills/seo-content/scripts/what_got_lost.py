#!/usr/bin/env python3
"""
What an update of an article lost: every link, picture, table, heading and
number that is in the old file and not in the new one, tables that lost rows,
and the words before and after. It lists. Whether a loss is right is for the
person who reads it.

Usage:
    python3 what_got_lost.py <old.md> <new.md>

A thing counts as kept when it stands anywhere in the new file: a link or a
picture by its address, a table by its header row, a heading by its words, a
number by its value ("1,200" and "1200" are the same). Numbers written as words
are not seen, and neither is anything inside a code block.

Exit code 0 when both files were compared, whatever was found.
Exit code 2 when a file cannot be read.
"""

import argparse
import re
import sys
from pathlib import Path

# An address may hold one pair of brackets of its own: /wiki/Crema_(coffee)
ADDRESS = r"<?((?:[^\s()<>]|\([^\s()]*\))+)>?"
TITLE = r"(?:\s+[\"'(][^)]*[\"')])?"

INLINE = re.compile(r"(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*" + ADDRESS + TITLE + r"\s*\)")
BY_NAME = re.compile(r"(!?)\[([^\[\]]+)\](?:\[([^\[\]]*)\])?(?!\()")
NAMED = re.compile(r"^ {0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+[\"'(].*)?$", re.M)
HTML_LINK = re.compile(r"<a\b[^>]*?\bhref=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", re.I | re.S)
HTML_PICTURE = re.compile(r"<img\b[^>]*>", re.I)
BARE = re.compile(r"<?(https?://(?:[^\s()<>\"'|]|\([^\s()]*\))+)>?")
NUMBER = re.compile(r"(?<![\w.,/-])[$€£]?\d+(?:[.,]\d+)*(?:[kKmMbB]\b|\s?%|\s?percent\b)?")
TABLE_RULE = re.compile(r"^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$")


def blank(match) -> str:
    """Take text out and keep its line breaks, so that line numbers stay right."""
    return "\n" * match.group(0).count("\n")


def plain(text: str) -> str:
    """The words of a piece of Markdown, in small letters, one space between them."""
    text = re.sub(r"<[^>]+>|[*_`#]|\{#[^}]*\}", " ", text)
    return " ".join(text.lower().split())


def value(number: str) -> str:
    number = re.sub(r"\s?percent$|\s%$", "%", number)
    return re.sub(r",(?=\d{3}(?!\d))", "", number).lower()


def cells(row: str) -> list:
    return [plain(cell) for cell in re.split(r"(?<!\\)\|", row.strip().strip("|"))]


def read(text: str) -> dict:
    """Everything the comparison needs, each thing as key -> (line, how to show it)."""
    text = text.replace("\r\n", "\n")
    text = re.sub(r"\A---\n.*?\n---(?=\n|\Z)", blank, text, flags=re.S)
    text = re.sub(r"<!--.*?-->", blank, text, flags=re.S)
    text = re.sub(r"^([ \t]*)(`{3,}|~{3,})[^\n]*\n.*?^[ \t]*\2[`~]*[ \t]*$", blank, text, flags=re.S | re.M)

    found = {"links": {}, "pictures": {}, "tables": {}, "headings": {}, "numbers": {}}
    names = {plain(name): address for name, address in NAMED.findall(text)}
    text = NAMED.sub("", text)

    def add(kind: str, key: str, at: int, show: str) -> None:
        found[kind].setdefault(key, (text.count("\n", 0, at) + 1, " ".join(show.split())))

    def keep(picture: bool, address: str, words: str, at: int) -> None:
        add("pictures" if picture else "links", address.rstrip("/") or "/", at, f'{address} "{words}"' if words.strip() else address)

    # A picture can sit inside a link, so pictures go first.
    def take(match, pictures_only: bool) -> str:
        picture = match.group(1) == "!"
        if pictures_only and not picture:
            return match.group(0)
        words = re.sub(r"<[^>]+>", "", match.group(2))
        keep(picture, match.group(3), words, match.start())
        return blank(match) if picture else match.group(2)

    def take_named(match) -> str:
        address = names.get(plain(match.group(3) or match.group(2)))
        if address is None:
            return match.group(0)
        keep(match.group(1) == "!", address, match.group(2), match.start())
        return blank(match) if match.group(1) else match.group(2)

    def take_html_picture(match) -> str:
        tag = {name.lower(): said for name, said in re.findall(r"\b(src|alt)=[\"']([^\"']*)[\"']", match.group(0), re.I)}
        if tag.get("src"):
            keep(True, tag["src"], tag.get("alt", ""), match.start())
        return blank(match)

    def take_html_link(match) -> str:
        keep(False, match.group(1), re.sub(r"<[^>]+>", "", match.group(2)), match.start())
        return match.group(2)

    def take_bare(match) -> str:
        address = match.group(1).rstrip(".,;:!?*_")
        keep(False, address, "", match.start())
        return ""

    # Each step replaces text on the same line only, so later line numbers hold.
    for pattern, how in (
        (HTML_PICTURE, take_html_picture),
        (INLINE, lambda m: take(m, True)),
        (INLINE, lambda m: take(m, False)),
        (BY_NAME, take_named),
        (HTML_LINK, take_html_link),
        (BARE, take_bare),
    ):
        text = pattern.sub(how, text)

    lines = text.split("\n")
    table_rows = 0
    for i, line in enumerate(lines):
        after = lines[i + 1] if i + 1 < len(lines) else ""
        heading = re.match(r"^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$", line) or re.match(r"^\s*<h[1-6][^>]*>(.*?)</h[1-6]>", line, re.I)
        if heading is None and line.strip() and "|" not in line and re.match(r"^ {0,3}(=+|-{2,})\s*$", after):
            heading = re.match(r"^\s*(.+?)\s*$", line)
        if heading and plain(heading.group(1)):
            found["headings"].setdefault(plain(heading.group(1)), (i + 1, heading.group(1)))
        if table_rows > 0:
            table_rows -= 1
        elif "|" in line and "|" in after and TABLE_RULE.match(after):
            rows = 0
            while i + 2 + rows < len(lines) and "|" in lines[i + 2 + rows]:
                rows += 1
            table_rows = rows + 1
            head = " | ".join(cells(line))
            if head not in found["tables"] or rows > found["tables"][head][2]:
                found["tables"][head] = (i + 1, f"{head} ({rows} rows)", rows)

    for i, line in enumerate(lines):
        said = re.sub(r"<[^>]+>", " ", re.sub(r"^\s*(?:>\s*)*\d+[.)]\s", "", line))
        for match in NUMBER.finditer(said):
            around = said[max(0, match.start() - 40):match.end() + 40].strip(" |#*")
            found["numbers"].setdefault(value(match.group(0)), (i + 1, f"{match.group(0).strip()} in: {' '.join(around.split())}"))

    found["words"] = len(re.findall(r"[^\W_][\w'\u2019-]*", re.sub(r"<[^>]+>", " ", "\n".join(lines))))
    return found


def compare(old: dict, new: dict) -> list:
    out = [f"words: {old['words']} before, {new['words']} after"]
    for kind in ("links", "pictures", "tables", "headings", "numbers"):
        lost = [(line, show) for key, (line, show, *_) in old[kind].items() if key not in new[kind]]
        if kind == "tables":
            for key, (line, show, rows) in old[kind].items():
                if key in new[kind] and new[kind][key][2] < rows:
                    lost.append((line, f"{show} has {new[kind][key][2]} rows now"))
        gone = "missing or shorter" if kind == "tables" else "missing"
        out.append("")
        if lost:
            out.append(f"{kind}: {len(lost)} of {len(old[kind])} {gone} in the new one")
        else:
            out.append(f"{kind}: all {len(old[kind])} still there" if old[kind] else f"{kind}: none in the old one")
        out += [f"  line {line}: {show}" for line, show in sorted(lost)]
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="List what the old article has and the new one does not.")
    parser.add_argument("old", type=Path, help="The article as it was, as Markdown")
    parser.add_argument("new", type=Path, help="The article as it is now, as Markdown")
    args = parser.parse_args()
    texts = []
    for path in (args.old, args.new):
        try:
            texts.append(path.read_text(encoding="utf-8-sig"))
        except (OSError, UnicodeDecodeError) as problem:
            print(f"cannot read {path}: {problem}", file=sys.stderr)
            return 2
    print("\n".join(compare(read(texts[0]), read(texts[1]))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
