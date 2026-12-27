"""Run with uv run --no-project --offline in an empty network namespace with lo up.

An independent terminal for Studio. Rebuild the visible framebuffer only from
the PTY and its Kitty uploads. No display server, image packages or accounts.
"""

import argparse
import base64
from contextlib import closing
from datetime import datetime, timedelta, timezone
import errno
import fcntl
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import select
import signal
import sqlite3
import struct
import subprocess
import tempfile
import termios
from time import monotonic as now, sleep
import zlib

ROOT = Path(__file__).resolve().parents[1]
BEGIN, END = b"\033[?2026h", b"\033[?2026l"
ST = b"\033\\"
DARK = ("d9e4eb", "12171f", "73dcc5")
DUSK = ("e1dded", "241b30", "d4c2fe")
DAY = ("222527", "fafaf7", "146647")
DESKTOP = (128, 45, 1280, 900)
PHONE = (42, 42, 1260, 2520)
SPLIT = (49, 66, 882, 2640)
MAC = (252, 66, 4536, 2640)
SHORT = (76, 17, 1064, 476)


def png(path, width, height, rgb):
    assert len(rgb) == width * height * 3

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    stride = width * 3
    rows = b"".join(b"\0" + rgb[i:i + stride] for i in range(0, len(rgb), stride))
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
                     chunk(b"IDAT", zlib.compress(rows, 3)) + chunk(b"IEND", b""))


def seed_harbor_coffee(project, token):
    """Seed Harbor Coffee sample posts directly into <project>/marketing.db using blood/core/tables/*.sql."""
    now_dt = datetime.now(timezone.utc)
    iso = lambda dt: dt.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    seal = lambda parts: hmac.new(
        token.encode(),
        json.dumps(["studio-post-seal", *parts], separators=(",", ":"), ensure_ascii=False).encode(),
        hashlib.sha256,
    ).hexdigest()
    at_time = lambda days, hour, minute=0: (now_dt + timedelta(days=days)).replace(hour=hour, minute=minute, second=0, microsecond=0)
    posted = lambda days, title, why, copy, replies=None: dict(
        title=title, status="posted", due=min(at_time(-days, 9), now_dt - timedelta(minutes=30)),
        why=why, copy=copy, replies=replies or {},
    )
    samples = [
        posted(40, "Why we roast on Tuesdays", "People ask when the beans are freshest.", {"linkedin": "We roast on Tuesdays, so the beans you buy on Thursday have had two days to rest. That is when they taste best."}),
        posted(35, "What a rested bean is", "A follow-up to the Tuesday roast.", {"linkedin": "Fresh coffee needs two days before it tastes like itself. Here is what happens in the bag."}),
        posted(30, "The one thing we clean every hour", "It shows the care behind the counter.", {"linkedin": "The steam wand. Every hour, all day. Milk is the first thing you taste when we forget."}),
        posted(26, "Meet Ana, who opens at five", "People posts get kind replies.", {"linkedin": "Ana unlocks the door at five so the first cup is ready at six. Say hello if you are early."}),
        posted(21, "How long an open bag lasts", "Customers ask this at the counter.", {"linkedin": "Three weeks, if you close it well and keep it out of the fridge."}),
        posted(18, "Why our cups are smaller this year", "Two customers noticed and asked.", {"linkedin": "Same shot, less milk. More people finished the smaller cup, so we kept it."}),
        posted(12, "Gift boxes are here", "The boxes arrived.", {"linkedin": "Gift boxes are here: two bags, one mug and a card you can write on.", "x": "Gift boxes are here."}, {"linkedin": 4, "x": 2}),
        posted(9, "New winter hours", "The hours changed on the first.", {"linkedin": "We open at six and close at five until March.", "x": "New winter hours: six to five until March."}, {"linkedin": 5, "x": 4}),
        posted(5, "Do you sell the mugs?", "The question came up four times in a week.", {"linkedin": "Do you sell the mugs? People ask while holding one. Yes, they are next to the till.", "threads": "Do you sell the mugs? Yes. Next to the till."}, {"linkedin": 29, "threads": 12}),
        posted(1, "Meet the farm behind the winter blend", "It introduced the winter blend.", {"linkedin": "Meet the farm behind our winter blend.", "instagram": "The farm behind the winter blend."}, {"linkedin": 11, "instagram": 6}),
        posted(0, "Is dark roast stronger? A short answer", "Customers ask this most weeks.", {
            "x": "Is dark roast stronger? Not in caffeine. In taste, yes.",
            "threads": "Is dark roast stronger? Not in caffeine.",
            "linkedin": "Is dark roast stronger? Customers ask us most weeks. Not in caffeine. In taste, yes.",
        }, {"x": 14, "threads": 9, "linkedin": 25}),
        dict(title="Last day to order a gift box", status="scheduled", due=at_time(1, 17), why="Orders close tomorrow night.", handed_over=["x", "threads"], copy={
            "x": "Gift boxes: order by tonight and we will have yours ready in the morning.",
            "threads": "Tonight is the last night to order a gift box.",
            "instagram": "Last night to order a gift box.",
        }),
        dict(title="Sunday cinnamon buns, first tray", status="scheduled", due=at_time(5, 10), why="Photos are saved more often on Sundays.", copy={"instagram": "First tray is out at 10. They go fast."}),
        dict(title="What a good roast costs, line by line", status="scheduled", due=at_time(8, 9), why="It explains your prices before the January change.", handed_over=["linkedin"], copy={"linkedin": "What goes into the price of one bag, line by line."}),
        dict(title="Why our espresso tastes different in January", status="needs_you", due=at_time(1, 9),
             why="Three customers asked this at the counter last week, and question posts get the most replies.",
             say="Three customers asked this at the counter last week, so I wrote it up for each platform.",
             copy={
                 "linkedin": "People keep asking why our espresso tastes different in January.\n\nThe beans are the same. The air is colder and drier, and that changes how they grind.\n\nSo every winter we grind a little finer and pull the shot two seconds longer.\n\nCome in and taste it.",
                 "x": "Same beans, different January.\n\nCold, dry air changes how coffee grinds. So every winter we go a little finer and pull the shot two seconds longer.",
                 "threads": "Does your coffee taste different in winter?\n\nOurs did, until we started grinding finer in January.",
             }),
        dict(title="The 6 a.m. roast in 20 seconds", status="needs_you", due=at_time(2, 12),
             why="You filmed four clips on Saturday. This one shows the beans dropping, the part people replay.",
             say="I cut one of the clips you filmed on Saturday to 20 seconds. The beans drop at second four.",
             copy={"instagram": "What 6 a.m. sounds like here. Sound on for the drop.", "tiktok": "pov: you roast coffee before the sun is up", "youtube": "The 6 a.m. roast at Harbor Coffee, start to finish"}),
        dict(title="Opening hours on December 26", status="needs_you", due=at_time(3, 16),
             why="People search for your hours around the holidays, and your website does not say.",
             question={"text": "People are searching for your holiday hours and your website does not say. Are you open on December 26?", "choices": ["Closed", "Open 9 to 2"]},
             copy={"instagram": "Our hours on December 26: waiting for your answer.", "facebook": "Our hours on December 26: waiting for your answer."}),
        dict(title="Three grinders we tested so you can skip two", status="working", due=at_time(7, 9),
             why="It answers the most searched question in your keyword plan.",
             working={"agent": "cmo", "doing": "Writing the LinkedIn version"},
             copy={"linkedin": "We tested three grinders at the shop for a month.", "bluesky": "We tested three grinders for a month."}),
        dict(title="Newsletter: the January menu", status="working", due=at_time(9, 8),
             why="The new menu starts on January 4.",
             working={"agent": "Reviewer", "doing": "Checking facts"},
             copy={"email": "The January menu starts on the 4th. Here is what is new."}),
        dict(title="How we pick a new farm", status="idea", due=None,
             why="A follow-up to the farm behind the winter blend.",
             copy={"linkedin": "How we pick a new farm.", "youtube": "How we pick a new farm"}),
    ]
    checks = ["Sounds like you", "Facts checked", "Fits each platform"]
    names = {"x": "X", "threads": "Threads", "linkedin": "LinkedIn", "instagram": "Instagram", "tiktok": "TikTok", "youtube": "YouTube", "facebook": "Facebook", "bluesky": "Bluesky", "email": "Email"}
    now_iso = iso(now_dt)
    migrations = sorted((ROOT / "blood/core/tables").glob("*.sql"))
    with closing(sqlite3.connect(project / "marketing.db")) as db:
        db.execute("PRAGMA journal_mode = WAL")
        db.execute("PRAGMA foreign_keys = ON")
        for sql_file in migrations:
            db.executescript(sql_file.read_text(encoding="utf-8"))
        with db:
            db.execute(
                "INSERT INTO learnings (headline, changes, created_at) VALUES (?, ?, ?)",
                ("Posts that open with a customer question got the most replies", json.dumps([
                    "The next three LinkedIn posts now start with a question customers ask at the counter.",
                    "Product photos moved from Tuesday to Sunday, when they were saved more often.",
                ]), now_iso),
            )
            for platform in sorted({p for s in samples for p in s["copy"]}):
                db.execute(
                    "INSERT OR REPLACE INTO post_rules (platform, mode, adapter, per_day, seal, updated_at) VALUES (?, 'ask', 'none', NULL, ?, ?)",
                    (platform, seal(["rule", platform, "ask", "none"]), now_iso),
                )
            for sample in samples:
                status, due = sample["status"], sample["due"]
                decided = status in ("scheduled", "posted")
                written = (due - timedelta(hours=26)) if (decided and status == "posted") else (now_dt - timedelta(minutes=180))
                step = lambda minutes: iso(written + timedelta(minutes=minutes))
                finished = status not in ("idea", "working")
                due_iso = iso(due) if due else None
                approved_at = step(40) if decided else None
                question = sample.get("question")
                working = sample.get("working")
                cur = db.execute(
                    "INSERT INTO posts (title, status, due_at, rev, agent, skill, doing, why, say, question, choices, checks, media, approved_at, approved_rev, leaves_at, undo, seal, created_at, updated_at) "
                    "VALUES (?, ?, ?, 1, ?, NULL, ?, ?, ?, ?, ?, ?, '[]', ?, ?, NULL, NULL, NULL, ?, ?)",
                    (sample["title"], status, due_iso, working["agent"] if working else "cmo",
                     working["doing"] if working else None, sample["why"],
                     sample.get("say") or (question["text"] if question else None),
                     question["text"] if question else None,
                     json.dumps(question["choices"] if question else []),
                     json.dumps(checks if (finished and not question) else []),
                     approved_at, 1 if decided else None, step(0), step(40 if finished else 10)),
                )
                post_id = cur.lastrowid
                entries = list(sample["copy"].items())
                handed_over = sample.get("handed_over") or []
                for pos, (platform, text) in enumerate(entries):
                    state, adapter, detail, d_at = "none", None, None, None
                    if status == "posted":
                        state, detail, d_at = "sent", "Sample post", due_iso
                    elif status == "scheduled":
                        if platform in handed_over:
                            state, adapter, detail, d_at = "handed_over", "typefully", "Sample post: nothing is scheduled on Typefully", step(45)
                        else:
                            state, d_at = "no_account", step(45)
                    db.execute(
                        "INSERT INTO post_versions (post_id, platform, position, text, options, edited_by, delivery_state, delivery_adapter, delivery_detail, delivery_url, delivery_at, delivery_ref, delivery_needs, delivery_readings, leaves_as, updated_at) "
                        "VALUES (?, ?, ?, ?, '{}', 'agent', ?, ?, ?, NULL, ?, NULL, NULL, 0, NULL, ?)",
                        (post_id, platform, pos, text, state, adapter, detail, d_at, step(10)),
                    )
                if decided:
                    parts = ["approval", post_id, 1, due_iso, approved_at, [], [[p, t] for p, t in sorted(entries, key=lambda kv: kv[0])]]
                    if any(p == "youtube" for p, _ in entries):
                        parts.append(sample["title"])
                    db.execute("UPDATE posts SET seal = ? WHERE id = ?", (seal(parts), post_id))
                say_ev = lambda who, kind, text, minutes: db.execute(
                    "INSERT INTO post_events (post_id, who, kind, text, change, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
                    (post_id, who, kind, text, step(minutes)),
                )
                say_ev("cmo", "created", "saved the idea" if status == "idea" else "wrote the post", 0)
                if working:
                    say_ev(working["agent"], "action", "started working on it" if working["agent"] == "cmo" else "is checking the facts", 10)
                if finished and not question:
                    say_ev("Reviewer", "action", "checked your voice, the facts and each platform", 20)
                if question:
                    say_ev("cmo", "question", question["text"], 25)
                elif sample.get("say"):
                    say_ev("cmo", "message", sample["say"], 25)
                elif finished:
                    say_ev("cmo", "action", "marked it ready for you", 25)
                if decided and due:
                    say_ev("you", "approved", f"approved it for {due.strftime('%b')} {due.day}", 40)
                if handed_over:
                    joined = " and ".join(names.get(p, p) for p in handed_over)
                    say_ev("Studio", "delivered", f"handed the {joined} version to Typefully, which has it scheduled", 45)
                if status == "posted":
                    say_ev("cmo", "delivered", "reports it is out", int((due - written).total_seconds() // 60))
                for platform, value in (sample.get("replies") or {}).items():
                    db.execute(
                        "INSERT INTO post_results (post_id, platform, metric, value, measured_at, auto) VALUES (?, ?, 'replies', ?, ?, 0)",
                        (post_id, platform, value, now_iso),
                    )
                if working:
                    db.execute(
                        "INSERT OR REPLACE INTO agent_presence (agent, doing, post_id, listening, last_seen_at, app) VALUES (?, ?, ?, 0, ?, NULL)",
                        (working["agent"], working["doing"], post_id, now_iso),
                    )


def fixture(folder, binary, port=43263, *, seed=True):
    """Only offline, user-owned throwaway data. No inherited service settings."""
    assert set(os.listdir("/sys/class/net")) == {"lo"} or {
        line.split(":")[0].strip() for line in Path("/proc/net/dev").read_text().splitlines()[2:]
    } == {"lo"}, "This proof requires an isolated network namespace"
    assert folder.resolve().is_relative_to("/tmp") and folder.stat().st_uid == os.getuid()
    project = folder / "Harbor Coffee"
    project.mkdir()
    if seed:
        (project / "brand").mkdir()
        (project / "marketing").mkdir()
        (project / "brand/brand.md").write_text("# Harbor Coffee\n\nFresh coffee for people who brew at home.\n")
    home = folder / "home"
    runtime = home / ".mktg/.runtime"
    runtime.mkdir(parents=True, mode=0o700)
    stub = secrets.token_hex(32)
    (runtime / "studio-token").write_text(stub)
    env = dict(HOME=str(home), PATH=f"{binary.parent}:" + os.environ["PATH"],
               TERM="xterm-256color", COLORTERM="truecolor", TZ="UTC", LANG="C.UTF-8",
               MKTG_BROWSER="none", MKTG_STUDIO_OPEN="false", STUDIO_PORT=str(port),
               MKTG_PROJECT_ROOT=str(project), MKTG_STUDIO_UNDO_SECONDS="10")
    if not seed:
        return project, env
    seed_harbor_coffee(project, stub)
    return project, env


def size(fd, dims):
    cols, rows, w, h = dims
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, w, h))


def color_reply(colors):
    return b"".join(b"\033]" + k + b";rgb:" + b"/".join(bytes.fromhex(v)[i:i+1].hex().encode()
                    for i in range(3)) + ST for k, v in zip((b"10", b"11", b"4;4"), colors))


def kitty_ack(image, placement, ok=True):
    part = f",p={placement}" if placement else ""
    return f"\033_Gi={image}{part};".encode() + (b"OK" if ok else b"ENOTSUP:medium") + ST


class Terminal:
    def __init__(self, binary, folder, dims, rtt, medium="s", page="/", *, seed=True):
        self.binary = binary
        self.project, self.env = fixture(folder, binary, seed=seed)
        self.frames, self.status, self.resume, self.probes = [], [], [], []
        self.placement, self.images = {}, {}
        self.names = set()
        self.frame = None
        self.pending = []
        self.peak = 0
        self.credits = 1
        self.dims, self.rtt, self.medium, self.page = dims, rtt, medium, page
        self.flag = "--tui" if medium == "tui" else "--rex"
        self.colors = DARK
        self.raw = self.text = b""
        self.buffer = b""
        self.eof = False
        self.cursor = 0
        self.column = 0
        self.token = secrets.token_urlsafe(24)

    def __enter__(self):
        self.master, self.slave = os.openpty()
        self.attrs = termios.tcgetattr(self.slave)
        size(self.slave, self.dims)
        self.start = now()
        self.pid = os.fork()
        if not self.pid:
            os.setsid()
            fcntl.ioctl(self.slave, termios.TIOCSCTTY, 0)
            for fd in range(3):
                os.dup2(self.slave, fd)
            os.close(self.master)
            os.close(self.slave)
            os.chdir(self.project)
            os.execve(self.binary, ["mktg", "studio", self.flag, "--project", str(self.project),
                                    "--page", self.page], dict(self.env, OSC7577_TOKEN=self.token))
        os.close(self.slave)
        return self

    def __exit__(self, kind, value, traceback):
        status = None
        try:
            if not kind:
                self.write(b"\x03")
                self.wait(lambda: self.eof, 5, "terminal cleanup")
                assert self.status[-1] == "clear"
                assert self.resume == ["argv", "clear"]
                assert not self.images and not self.placement
                assert b"\033[?1049l" in self.raw
                assert termios.tcgetattr(self.master) == self.attrs
        finally:
            if not self.eof:
                try:
                    os.kill(self.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            _, status = os.waitpid(self.pid, 0)
            os.close(self.master)
        if not kind:
            assert status == 0, status
            assert not list(Path("/dev/shm").glob(f"mktg-rx-{self.pid}-*"))
            assert not list(Path("/tmp").glob(f"tty-graphics-protocol-mktg-{self.pid}-*"))

    def write(self, data):
        assert os.write(self.master, data) == len(data)

    def cli(self, *args, expect=0):
        p = subprocess.run([self.binary, *args], env=self.env, cwd=self.project,
                           capture_output=True, timeout=30)
        assert p.returncode == expect, (args[0:3], p.returncode, "command failed")
        return json.loads(p.stdout or p.stderr)

    def screen(self):
        screen = self.cli("studio", "read", "screen", "--json")
        return boxes(screen)

    def snapshot(self, path):
        assert self.frames and not self.frame
        width, height = self.frames[-1]["size"]
        out = bytearray(3 * width * height)
        # Complete has verified exact coverage of every column. Reassemble
        # the actual uploaded RGB rectangles, independent of their order.
        for left, top, high, source, image in self.placement.values():
            span, data = self.images[image]
            stride = 3 * span
            rect = memoryview(data)[source * stride:(source + high) * stride]
            assert len(rect) == stride * high
            if span == width:
                out[top * stride:(top + high) * stride] = rect
            else:
                for row in range(high):
                    start = ((top + row) * width + left) * 3
                    out[start:start + stride] = rect[row * stride:(row + 1) * stride]
        if path:
            png(path, width, height, out)
        return bytes(out)

    def defer(self, ack):
        assert len(self.pending) < self.credits, "frame credit exceeded"
        self.pending.append((now() + self.rtt / 1000, ack))
        self.peak = max(self.peak, len(self.pending))

    def upload(self, opts, payload):
        name = base64.b64decode(payload, validate=True).decode("ascii")
        assert name not in self.names, "terminal already consumed this name"
        self.names.add(name)
        if opts["t"] == "s":
            assert re.fullmatch(f"/mktg-rx-{self.pid}-[0-9a-f]+", name)
            path = Path("/dev/shm") / name[1:]
        else:
            assert opts["t"] == "t"
            assert re.fullmatch(f"/tmp/tty-graphics-protocol-mktg-{self.pid}-[A-Za-z0-9]+", name)
            path = Path(name)
        n = int(opts["S"])
        assert path.stat().st_uid == os.getuid() and not path.is_symlink()
        with path.open("rb") as f:
            payload = f.read(n)
        path.unlink()
        assert n == len(payload) and opts["f"] == "24"
        if opts.get("o") == "z":
            stream = zlib.decompressobj()
            payload = stream.decompress(payload)
            assert stream.eof and not stream.unused_data, "S includes padding"
        assert len(payload) == int(opts["s"]) * int(opts["v"]) * 3
        return payload

    def graphic(self, body):
        fields, _, payload = body.partition(b";")
        opts = dict(x.split("=", 1) for x in fields.decode().split(","))
        op, image, place = opts["a"], int(opts["i"]), int(opts.get("p", 0))
        if image == 7098:
            if op == "t":
                assert opts["f"] == "24" and opts["s"] == "1" and opts["v"] == "1"
                return
            if op == "f":
                assert opts.get("r") == "1" and opts.get("X") == "1"
                if self.medium != "silent" and opts.get("q", "0") == "0":
                    self.write(kitty_ack(image, 0, False))
                return
            if op == "d":
                self.images.pop(image, None)
                return
        if op == "q":
            assert image == 7099 and opts["q"] == "0"
            self.probes.append(opts["t"])
            self.upload(opts, payload)
            if self.medium != "silent":
                self.defer(kitty_ack(image, 0, opts["t"] == self.medium))
            return
        if op == "d":
            if opts["d"] == "I":
                self.images.pop(image, None)
                for key in list(self.placement):
                    if key[0] == image:
                        del self.placement[key]
            else:
                assert opts["d"] == "i"
                del self.placement[image, place]
            return
        assert self.frame is not None and len(self.pending) < self.credits
        assert opts["C"] == "1" and not {"r", "c"} & opts.keys()
        assert opts["q"] in ("0", "2") and not self.frame["ack"]
        if opts["q"] == "0":
            self.frame["ack"] = (image, place)
        if op == "T":
            assert image not in self.images
            rgb = self.upload(opts, payload)
            width, high, source = int(opts["s"]), int(opts["v"]), 0
            self.images[image] = (width, rgb)
            self.frame["bytes"] += int(opts["S"])
            self.frame["new_pixels"] += width * high
            self.frame["uploads"] += 1
            self.frame["compressed"] += int(opts.get("o") == "z")
        else:
            assert op == "p" and not payload
            width, high, source = int(opts["w"]), int(opts["h"]), int(opts["y"])
            assert self.images[image][0] == width
            assert (source + high) * width * 3 <= len(self.images[image][1])
            assert int(opts["x"]) == 0
            self.frame["reused_pixels"] += width * high
        assert 0 < width <= self.dims[2] and 0 < high <= self.dims[3], (width, high, self.dims)
        assert int(opts["X"]) == 0 and (image, place) not in self.placement
        left = self.column * self.dims[2] // self.dims[0]
        origin = self.cursor * self.dims[3] // self.dims[1]
        top = origin + int(opts["Y"])
        assert origin <= top < (self.cursor + 1) * self.dims[3] // self.dims[1]
        assert 0 <= top <= self.dims[3] - high and 0 <= left <= self.dims[2] - width
        self.placement[image, place] = left, top, high, source, image
        # Count each affected screen row once even across adjacent strips.
        self.frame["new" if op == "T" else "reused"] |= ((1 << high) - 1) << top

    def complete(self):
        if self.frame is None:
            return
        frame, self.frame = self.frame, None
        assert frame["ack"] and frame["uploads"] <= 16
        sources = {}
        rows = left_edge = span = 0
        for left, top, high, y, image in sorted(self.placement.values()):
            if left != left_edge:
                assert rows == self.dims[3], "incomplete column"
                assert left == left_edge + span, "horizontal gap or overlap"
                rows, left_edge = 0, left
            if not rows:
                span = self.images[image][0]
            assert rows == top, (rows, top, "gap or overlap")
            assert self.images[image][0] == span
            for start, end in sources.setdefault(image, []):
                assert start >= y + high or y >= end, "a row was placed twice"
            sources[image].append((y, y + high))
            rows += high
        assert self.images.keys() == sources.keys(), "hidden image retained"
        width = left_edge + span
        assert (width, rows) == self.dims[2:], (width, rows, self.dims)
        assert frame["new_pixels"] + frame["reused_pixels"] <= width * rows
        for key in ("new", "reused"):
            frame[key] = frame[key].bit_count()
        frame.update(size=[width, rows], end=now(), placements=len(self.placement))
        self.frames.append(frame)
        self.defer(kitty_ack(*frame.pop("ack")))

    def osc(self, body):
        code, _, value = body.partition(b";")
        if code == b"7501":
            self.status.append(value.split(b":")[0].split(b"=")[1].decode())
        elif code == b"7577":
            report, _, mac = value.rpartition(b":mac=")
            assert hashlib.sha256(report + b":" + self.token.encode()).hexdigest().encode() == mac
            assert report.startswith(f"pid={self.pid}:".encode())
            if b":argv=" in report:
                argv = [base64.b64decode(word).decode() for word in report.split(b":argv=")[1].split(b",")]
                assert argv[:5] == ["mktg", "studio", "--rex", "--project", str(self.project)]
                self.resume.append("argv")
            else:
                assert report.endswith(b":clear=1")
                self.resume.append("clear")
        elif code == b"11" and value == b"?":
            self.write(color_reply(self.colors))

    def receive(self, data):
        self.buffer += data
        self.raw = (self.raw + data)[-131072:]
        assert self.token.encode() not in self.raw
        while self.buffer:
            chunk = self.buffer
            if chunk[0] != 27:
                stop = chunk.find(b"\x1b")
                if stop < 0:
                    stop = len(chunk)
                self.text = (self.text + chunk[:stop])[-16384:]
                self.buffer = chunk[stop:]
                continue
            if len(chunk) < 2:
                return
            if chunk[1:2] in (b"_", b"]"):
                stop = chunk.find(ST)
                if stop < 0:
                    return
                self.buffer = chunk[stop+2:]
                if chunk.startswith(b"\033_G"):
                    self.graphic(chunk[3:stop])
                else:
                    self.osc(chunk[2:stop])
                continue
            csi = re.match(rb"\033\[[0-?]*[ -/]*[@-~]", chunk)
            if not csi:
                if chunk.startswith(b"\033["):
                    return
                raise AssertionError("unexpected PTY command")
            code = csi.group()
            self.buffer = chunk[len(code):]
            if code == BEGIN and self.medium in ("s", "t"):
                assert self.frame is None and len(self.pending) < self.credits, "began frame without credit"
                self.frame = dict(new=0, reused=0, new_pixels=0, reused_pixels=0,
                                  bytes=0, ack=None, uploads=0, compressed=0, began=now())
            elif code == END:
                self.complete()
            elif code.endswith(b"H"):
                row, _, col = code[2:-1].partition(b";")
                self.cursor, self.column = int(row or b"1") - 1, int(col or b"1") - 1

    def step(self, until):
        while self.pending and now() >= self.pending[0][0]:
            self.write(self.pending.pop(0)[1])
        deadline = min(until, self.pending[0][0]) if self.pending else until
        if select.select([self.master], [], [], max(0, deadline - now()))[0]:
            try:
                data = os.read(self.master, 65536)
            except OSError as e:
                if e.errno != errno.EIO:
                    raise
                data = b""
            if data:
                self.receive(data)
            else:
                self.eof = True

    def wait(self, predicate, timeout=4, label="frame"):
        end = now() + timeout
        while not predicate():
            assert now() < end and not self.eof, (label, self.eof, len(self.frames), self.status, self.probes)
            self.step(end)

    def settle(self, duration=.15):
        end = now() + duration
        while now() < end or self.frame or self.pending:
            assert not self.eof and now() < end + 3
            self.step(max(end, now() + .002))

    def change(self, data, label):
        was = len(self.frames)
        self.write(data)
        self.wait(lambda: len(self.frames) > was, label=label)
        self.settle()
        return self.frames[was:]

    def set_theme(self, colors):
        self.colors = colors
        mode = b"2" if colors == DAY else b"1"
        self.change(b"\x1b[?997;" + mode + b"n" + color_reply(colors), "theme")

    def resize(self, dims):
        # Finish any bytes already in the PTY on their original grid.
        # After TIOCSWINSZ even the very next upload must fit the new one.
        end = now() + 3
        while self.frame or select.select([self.master], [], [], 0)[0]:
            assert not self.eof and now() < end
            self.step(end)
        old = len(self.frames)
        self.dims = dims
        size(self.master, dims)
        self.wait(lambda: len(self.frames) > old and self.frames[-1]["size"] == list(dims[2:]), label="resize")
        self.settle()


def boxes(screen):
    """Studio reports each node relative to its parent, in logical points."""
    seen = {}
    for n in screen["nodes"]:
        if n["parent"] in seen:
            for axis in "xy":
                n[axis] += seen[n["parent"]][axis]
        seen[n["id"]] = n
    return screen


def center(node, dpr=1):
    return tuple(round((node[a] + node[b] / 2) * dpr) for a, b in (("x", "w"), ("y", "h")))


def mouse(x, y, button=0, down=True):
    return f"\x1b[<{button};{x + 1};{y + 1}".encode() + (b"M" if down else b"m")


def click(x, y):
    return mouse(x, y) + mouse(x, y, down=False)


def run(binary, output, rtt, medium, page="/"):
    with tempfile.TemporaryDirectory(dir="/tmp") as temp, Terminal(
            binary, Path(temp), DESKTOP, rtt, medium, page) as t:
        if medium not in ("s", "t"):
            t.wait(lambda: b"Harbor" in t.text, label="text fallback")
            assert t.probes == {"tui": [], "silent": ["s"], "reject": ["s", "t"]}[medium]
            t.wait(lambda: b"needs you" in t.text or b"need you" in t.text, label="queue count")
            t.settle()
            assert not t.frames and "blocked" in t.status
            t.text = b""
            t.write(b"\x1b[106;1u\r")
            t.wait(lambda: b"IN PROGRESS" in t.text, label="second queue")
            t.text = b""
            t.write(b"\x1b[103;1u\r")
            t.wait(lambda: b"NEEDS YOU" in t.text, label="back to first queue")
            t.text = b""
            size(t.master, SHORT)
            t.wait(lambda: b"Harbor" in t.text, label="short pane")
            t.text = b""
            t.colors = DAY
            t.write(b"\x1b[?997;2n" + color_reply(DAY))
            t.wait(lambda: b"Harbor" in t.text, label="light palette")
            t.text = b""
            t.write(b"\x1b[108;5u")
            t.wait(lambda: b"Harbor" in t.text, label="refresh")
            print("PASS text fallback", medium)
            return
        t.wait(lambda: t.frames, 7, "first frame")
        t.settle(.5)
        assert t.probes == (["s", "t"] if medium == "t" else ["s"])
        assert t.status[-1] == "blocked"
        initial = t.frames[0]
        print("First image", medium, round((initial["end"] - t.start)*1000, 2), "ms", initial["bytes"], "bytes")
        t.snapshot(output / "home-dark.png")
        screen = t.screen()
        print("Screen", screen.get("page"), len(screen.get("nodes", [])))
        for n in screen.get("nodes", []):
            if n.get("role") == "field" or n.get("name", "").startswith(("Tell", "Review", "Approve", "Copy")):
                print(n["role"], n["name"][:42], [int(n[k]) for k in "xywh"])
        field = next(n for n in screen["nodes"] if n["role"] == "field" and n["name"].startswith("Tell"))
        t.change(click(*center(field)), "click in the CMO box")
        before = t.snapshot(None)
        key = t.change(b"\033[104;1u", "type h")
        assert before != t.snapshot(output / "key.png")
        print("Key", [(f["bytes"], f["new"], f["reused"]) for f in key])
        print("Field", [(n["name"], n["value"]) for n in t.screen()["nodes"] if n["role"] == "field"])
        t.change(b"\033[200~arbor Coffee\033[201~", "paste")
        print("After paste", [(n["name"], n["value"]) for n in t.screen()["nodes"] if n["role"] == "field"])
        t.write(b"\033[27;1u")
        t.settle()
        t.set_theme(DUSK)
        dusk = t.snapshot(output / "home-dusk.png")
        t.set_theme(DAY)
        assert t.snapshot(output / "home-day.png") != dusk
        t.resize(PHONE)
        t.snapshot(output / "phone-day.png")
        t.set_theme(DARK)
        t.snapshot(output / "phone-dark.png")
        t.resize(SPLIT)
        t.snapshot(output / "split-dark.png")
        t.resize(SHORT)
        t.snapshot(output / "short-dark.png")
        t.set_theme(DAY)
        t.snapshot(output / "short-light.png")
        t.set_theme(DARK)
        t.resize(MAC)
        t.snapshot(output / "mac-dark.png")
        t.set_theme(DAY)
        t.snapshot(output / "mac-light.png")
        t.resize(DESKTOP)
        t.change(mouse(750, 500, 65), "scroll before cell reflow")
        before = t.snapshot(None)
        assert len(t.placement) > 3
        # The same 1280x900 framebuffer now has cells of 5x18 instead of
        # 10x20. Every preexisting cursor position would refer elsewhere.
        t.resize((256, 50, 1280, 900))
        assert t.frames[-1]["new_pixels"] == DESKTOP[2] * DESKTOP[3]
        assert before == t.snapshot(None)
        print("PASS cell reflow at constant pixel size")
        # Both sizes in each pair lay out the same whole points. The smaller
        # backing viewport must be an exact top-left crop, with every pixel
        # covered and no stretching or padding in the transmitted strips.
        for cols, rows, width, height, scale in (
                (85, 33, 1445, 1089, 2), (42, 42, 1261, 2521, 3)):
            sw = width + (-width % scale)
            sh = height + (-height % scale)
            t.resize((cols, rows, sw, sh))
            full = t.snapshot(None)
            t.resize((cols, rows, width, height))
            crop = b"".join(full[y*sw*3:(y*sw+width)*3] for y in range(height))
            assert t.snapshot(output / f"partial-{scale}x.png") == crop
            t.change(mouse(width*2//3, height//2, 65), "scroll on a partial point")
            moved = t.snapshot(None)
            t.change(b"\033[108;5u", "repaint the partial point")
            assert t.snapshot(None) == moved
        print("PASS exact 2x and 3x crops and dirty rows on partial points")
        print("Frames", len(t.frames), "status", t.status, "peak in flight", t.peak)

    # The second scroll can be staged while the first waits for its ACK.
    # A wheel over the fixed sidebar then moves nothing. It must not erase
    # the staged image or require a new post to make it appear.
    with tempfile.TemporaryDirectory(dir="/tmp") as temp, Terminal(
            binary, Path(temp), DESKTOP, rtt, medium) as t:
        t.wait(lambda: t.frames, 7, "scroll fixture")
        t.settle(.4)
        t.credits = 2
        t.rtt = 200
        for button in (65, 64):
            t.write(mouse(750, 500, button))
            t.wait(lambda: len(t.pending) == 1, label="scroll credit")
            first = t.snapshot(None)
            t.write(mouse(750, 500, button))
            sleep(.006)
            t.write(mouse(0, 0, button))
            t.settle(.3)
            visible = t.snapshot(None)
            assert visible != first and t.peak <= 2 and not t.pending
            t.change(b"\033[108;5u", "repaint after the last wheel")
            assert visible == t.snapshot(None)
        print("PASS final scroll survives a wheel over the sidebar")

    # A shell can start at a provisional size while Rex places the split.
    # Change it after the resume report, before accepting the first image.
    with tempfile.TemporaryDirectory(dir="/tmp") as temp, Terminal(
            binary, Path(temp), PHONE, rtt, medium, "/accounts/youtube") as t:
        t.wait(lambda: t.resume, 7, "initial resume")
        # Let Cairo queue its initial resize. Hold the probe reply until
        # Rex has sized the split so no old-grid frame is in the PTY.
        sleep(.035)
        t.resize(SHORT)
        assert t.frames[0]["size"] == list(SHORT[2:])
        reference = t.snapshot(None)
        t.resize(PHONE)
        # Start a full compression and immediately shrink the pane. Never
        # consume an upload intended for a different cell grid.
        t.write(b"\033[108;5u")
        t.resize(SHORT)
        assert t.snapshot(None) == reference
        t.change(b"\033[108;5u", "after resize")
        assert t.snapshot(None) == reference
        print("PASS resize during startup and forced paint")

    # No new post or theme change should be needed to refresh click targets.
    # Check both sides of the phone breakpoint, then use the new Chat button.
    with tempfile.TemporaryDirectory(dir="/tmp") as temp, Terminal(
            binary, Path(temp), PHONE, rtt, medium) as t:
        t.wait(lambda: t.frames, 7, "phone screen")
        t.cli("cmo", "take", "--as", "codex", "--json")
        t.settle(.6)

        def chat_button():
            nodes = {n["id"]: n for n in t.screen()["nodes"]}
            return next((nodes[n["parent"]] for n in nodes.values()
                         if n["name"] == "Chat" and 740 < n["y"] < 840), None)

        assert chat_button()["x"] < 420
        t.resize((56, 42, 1681, 2520))
        assert chat_button() is None
        t.resize((56, 42, 1679, 2520))
        chat = chat_button()
        assert chat["role"] == "button" and chat["x"] > 420 and chat["h"] >= 44
        t.change(click(*center(chat, 3)), "chat after resize")
        focused = t.screen()
        assert any(n["id"] == focused["focus"] and n["role"] == "field"
                   and n["name"].startswith("Tell") for n in focused["nodes"])
        field = next(n for n in focused["nodes"] if n["id"] == focused["focus"])
        t.change(mouse(820, 1280, 65), "scroll the focused form")
        moved = next(n for n in t.screen()["nodes"] if n["id"] == field["id"])
        assert moved["y"] < field["y"] and chat_button()["y"] == chat["y"]
        print("PASS phone resize, current Chat hit target, CMO focus and scroll")

    # Verify the actual write and its reply through Studio in a fresh fixture.
    with tempfile.TemporaryDirectory(dir="/tmp") as temp, Terminal(
            binary, Path(temp), DESKTOP, rtt, medium) as t:
        t.wait(lambda: t.frames, 7, "message fixture")
        t.cli("cmo", "take", "--as", "codex", "--json")
        t.settle(.6)
        field = next(n for n in t.screen()["nodes"] if n["role"] == "field" and n["name"].startswith("Tell"))
        t.change(click(*center(field)), "CMO focus")
        t.change(b"\033[104;1u", "typed prefix")
        assert next(n for n in t.screen()["nodes"] if n["id"] == field["id"])["value"] == "h"
        t.change(b"\033[200~arbor Coffee 93\033[201~", "pasted suffix")
        assert next(n for n in t.screen()["nodes"] if n["id"] == field["id"])["value"] == "harbor Coffee 93"
        t.change(b"\033[13;1u", "send to the local CMO")
        t.settle(.5)
        item, = t.cli("cmo", "listen", "--as", "codex", "--json")["said"]
        saved, = t.cli("studio", "read", "home", "--json")["asked"]
        assert saved["id"] == item["id"] and saved["text"] == item["text"] == "harbor Coffee 93"
        answer = "The coffee note arrived exactly once."
        t.cli("studio", "do", "talk.answer", "--as", "codex", "--json",
              json.dumps({"to": item["id"], "text": answer}))
        t.wait(lambda: answer in json.dumps(t.screen()), label="visible reply")
        t.settle()
        print("PASS typed prefix, bracketed paste, one stored message and matching CMO reply")


def live(binary, rex, radar=None, native=False, mirror=None):
    from rex_lab import Lab, NOTE, REPLY, SECOND, RETURN, REVISED, until
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="mktg-rex-lab.") as scratch:
        root = Path(scratch)
        project, env = fixture(root, binary)
        if radar:
            from rex_radar_lab import RadarLab
            lab = RadarLab(root, project, env, binary, rex)
            lab.configure(radar, native, mirror)
        else:
            lab = Lab(root, project, env, binary, rex)
        success = False
        try:
            lab.start()
            print("PASS scratch Studio, agent and explicit Rex listener. Self approval refused.", flush=True)
            lab.wait_for_words("Listening for your next word")
            assert "4 posts need you" in json.dumps(lab.call(lab.studio, "program_status"))
            assert len(list(Path("/dev/shm").glob("mktg-rx-*"))) == 16
            records = lab.call(lab.studio, "program_resume_records")["records"]
            assert any(r["chosen"] and r["command"][:3] == ["mktg", "studio", "--rex"] for r in records)
            print("PASS draft changed Studio status from three to four. Signed resume command received.", flush=True)
            for i, (note, answer) in enumerate([(NOTE, REPLY), (SECOND, RETURN)], 1):
                field = next(n for n in boxes(lab.screen())["nodes"]
                             if n["role"] == "field" and n["name"].startswith("Tell"))
                begin = now()
                lab.input(click(*center(field)))
                lab.input(b"\x1b[200~" + note.encode() + b"\x1b[201~")
                lab.input(b"\x1b[13;1u")
                until(lambda: f"WRITEBACK {i} " in lab.capture(lab.receiver), "reply in Rex", 10)
                lab.wait_for_words(answer)
                assert lab.capture(lab.receiver).count("WRITEBACK ") == i
                print(f"PASS message {i} round trip {1000 * (now() - begin):.1f} ms", flush=True)
            saved = lab.cmd("studio", "read", f"posts/{lab.post}")
            assert saved["versions"][0]["text"] == REVISED and saved["status"] == "needs_you"
            assert not saved["approvedAt"]
            feedback(lab, lab.wait_for_count if radar else None)
            lab.stop_listening()
            again = lab.listen()
            assert not again["owed"] and not again["new"]
            lab.wait_for_words("Listening for your next word")
            assert lab.capture(lab.receiver).count("WRITEBACK ") == 6
            print("PASS revised draft waiting for Yes and no duplicate reply after listener restart.")
            if radar:
                lab.close_radar()
            success = True
        except BaseException:
            if lab.studio and lab.ready():
                screen = boxes(lab.screen())
                print("Labels", [n["name"][:27] for n in screen["nodes"] if n["name"]][-18:])
                print("Focus", [(n["role"], n["name"][:32]) for n in screen["nodes"] if n["id"] == screen["focus"]])
                print("State", screen["page"], [(n["name"][:26], int(n["x"]), int(n["y"])) for n in screen["nodes"] if n["role"] == "field"])
            if getattr(lab, "receiver", None):
                print("Stand-in", [s[:90] for s in lab.capture(lab.receiver).splitlines()
                                   if s.startswith(("WRITEBACK", "DRAFT", "AssertionError:", "KeyError:", "FileNotFound"))])
            if lab.listener:
                print("Listener status", lab.listener.poll())
                if lab.listener.poll() is not None:
                    print("Notices", [json.loads(s).get("kind") for s in lab.listener.stdout.readlines()])
            raise
        finally:
            lab.stop(success)
    assert not root.exists()



def brand(binary, output):
    with tempfile.TemporaryDirectory(dir="/tmp") as room:
        t = Terminal(binary, Path(room), DESKTOP, 0)
        t.env.pop("MKTG_BROWSER")
        for key in ("PLAYWRIGHT_BROWSERS_PATH", "MKTG_BROWSER"):
            if key in os.environ:
                t.env[key] = os.environ[key]
        base = Path("marketing/brand")
        store = t.project / base
        store.mkdir(exist_ok=True)
        sources = {"logo.png": "assets/icon.png", "head.woff2": "blood/core/words/slop-sans.woff2",
                   "text.ttf": "blood/app/fonts/text.ttf"}
        for name, path in sources.items():
            (store / name).write_bytes((ROOT / path).read_bytes())
        kit = {
            "positioning.md": "# Positioning\n\n## Core Positioning\n\n"
                              "- **Name:** Harbor Coffee (from: harbor.example)\n"
                              "- **One line:** Fresh coffee for people who brew at home. (from: harbor.example)\n",
            "creative-kit.md": "# Creative Kit\n\n## Brand Colors\n\n"
                               "- **Primary:** #155f4c (from: harbor.example)\n"
                               "- **Accent:** #a85026 (from: harbor.example)\n\n## Typography\n\n"
                               "- **Headings:** Slop Sans (from: harbor.example)\n"
                               "- **Body:** Inter (from: harbor.example)\n\n## Logo\n\n"
                               "- **Logo:** marketing/brand/logo.png (from: harbor.example)\n"
                               "- **Icon:** marketing/brand/logo.png (from: harbor.example)\n",
        }
        assert len(t.cli("brand", "update", "--input", json.dumps(kit), "--json")["written"]) == 2
        for name in sources:
            slug = name.split(".")[0]
            args = ("brand", "refs", "add", slug, "--title", name, "--category", "brand-design",
                    "--source", str(base / name), "--when", "Studio preview",
                    "--idempotency-key", "smoke-" + slug, "--json")
            assert t.cli(*args)["targetExists"]
            assert t.cli(*args)["replayed"]
        check = ("brand", "refs", "verify", "--strict", "--json")
        assert t.cli(*check) == {"verified": True, "count": 3, "issues": []}
        moved = (store / "head.woff2").rename(store / "moved")
        assert t.cli(*check, expect=1)["error"]["code"] == "REFS_VERIFY_FAILED"
        moved.rename(store / "head.woff2")
        assert t.cli(*check)["verified"]
        print("PASS refs add, replay, strict, missing font, restored")
        with t:
            t.wait(lambda: t.frames, 7)
            t.settle(.4)
            data = t.cli("studio", "read", "brand", "--json")
            assert data["name"] == "Harbor Coffee"
            assert data["icon"] == data["logo"] == "marketing/brand/logo.png"
            card = {field["field"]: field["text"] for part in data["parts"] for field in part["card"]}
            assert card["type.headings"] == "Slop Sans" and card["type.body"] == "Inter"
            print("PASS Studio Brand fields, logo, icon, headings, body")

            def show(path, dry=True, expect=0):
                args = ["show", str(path), "--as", "codex", "--json"]
                if dry:
                    args.append("--dry-run")
                result = t.cli(*args, expect=expect)
                if not expect:
                    assert result["shown"] != dry
                    print("Show", path, "dry" if dry else "open", result["look"]["state"],
                          len(result["look"]["faults"]), (result["look"].get("why") or "")[:130])
                return result

            assert not show(base / "logo.png")["shown"]
            assert show(base / "head.woff2", expect=2)["error"]["code"] == "BAD_INPUT"
            for inline in (False, True):
                def url(name, mime):
                    if inline:
                        return "data:" + mime + ";base64," + base64.b64encode((store / name).read_bytes()).decode()
                    return str(base / name)
                doc = f"""<!doctype html><html lang="en"><meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1"><title>Harbor Coffee</title>
                <style>@font-face{{font-family:Harbor;src:url("{url('head.woff2', 'font/woff2')}")}}
                body{{padding:18px;background:#fff8ee;color:#155f4c;font:16px sans-serif}}
                h1{{font:36px Harbor,sans-serif}}</style>
                <img src="{url('logo.png', 'image/png')}" width="72" height="72" alt="Harbor Coffee">
                <h1>Harbor Coffee</h1><p>Fresh coffee for people who brew at home.</p></html>"""
                path = "inline.html" if inline else "relative.html"
                (t.project / path).write_text(doc)
                result = show(path)
                assert result["look"]["state"] == "clean"
                assert show(path, dry=False)["shown"]
                # A clean inspection does not show that the pane drew the logo.
                t.settle(.6)
                surface = next(n for n in t.screen()["nodes"] if
                               (n["name"] or n["value"]) == "What your CMO made")
                x, y = round(surface["x"]), round(surface["y"])
                stride = t.dims[2]
                def ink():
                    if t.frame:
                        return 0
                    frame = t.snapshot(None)
                    return sum(frame[(j * stride + i) * 3] < 50
                               for i in range(x + 18, x + 66)
                               for j in range(y + 18, y + 66))
                t.wait(lambda: ink() > 1100, 5, "rendered logo")
                t.settle()
                pixels = t.snapshot(output / ("made-brand.png" if inline else "made-relative.png"))
                end = 3 * ((t.dims[3] - 30) * stride + x + 33)
                assert pixels[end:end+3] == bytes.fromhex("fff8ee"), "short page background"
                print("PASS rendered mark and paper", path, ink(), "ink pixels")
            t.resize(PHONE)
            # At 3x the 72 pt mark must be legible. A 1440 pt page
            # compressed into 420 pt would make it smaller than 70 px.
            def readable_mark():
                if t.frame:
                    return False
                image = t.snapshot(None)
                stride = PHONE[2] * 3
                return any(sum(x < 50 for x in image[j*stride+90*3:j*stride+350*3:3]) > 110
                           for j in range(400, 570, 10))
            t.wait(readable_mark, 6, "phone-sized logo")
            t.settle(.2)
            t.snapshot(output / "made-phone-dark.png")
            t.set_theme(DAY)
            t.snapshot(output / "made-phone-light.png")
            for width in (420, 320, 390, 560):
                if width != 420:
                    t.resize((width // 10, 42, 3 * width, 2520))
                nodes = t.screen()["nodes"]
                def by_name(name):
                    return next(n for n in nodes if (n["name"] or n["value"]) == name)
                change, attempt = by_name("Change"), by_name("Try")
                surface = by_name("What your CMO made")
                assert change["x"] + change["w"] <= attempt["x"] < width
                assert 56 <= change["y"] == attempt["y"] < surface["y"]
                assert not any(n["name"] == "Quick actions" for n in nodes)
                print("PASS", width, "pt preview, mode buttons on the second row")
            print("PASS standalone images, unsupported font, HTML inspection and Made for you")


def feedback(lab, wait_for_count=None):
    """Only use the throwaway lab's user interface, including the Undo key."""
    from rex_lab import act, until, POST_NOTE, BRAND_NOTE, PIN_NOTE, REVIEW_NOTE, ANSWERS

    def find(name, role=None, exact=False):
        return next((n for n in boxes(lab.screen())["nodes"] if ((n["name"] or n["value"]) == name if exact else
                     (n["name"] or n["value"]).startswith(name)) and (not role or n["role"] == role)), None)

    def target(name, role=None):
        item = until(lambda: find(name, role), name)
        for _ in range(25):
            x, y = center(item)
            if 20 < x < 1270 and 60 < y < 880:
                return x, y
            lab.input(mouse(810, 650, 65 if y >= 880 else 64))
            sleep(.055)
            item = find(name, role)
        raise AssertionError(("out of view", name, x, y))

    def key(letter):
        lab.input(f"\033[{ord(letter)};1u".encode())

    def send(note, n, hint=None):
        if hint:
            px, py = target(hint, "field")
            lab.input(click(px, py))
        def focused():
            s = lab.screen()
            return any(n["id"] == s["focus"] and n["role"] == "field" for n in s["nodes"])
        until(focused, "feedback field", 3)
        lab.input(b"\x1b[200~" + note.encode() + b"\x1b[201~")
        key("\r")
        until(lambda: f"WRITEBACK {n} " in lab.capture(lab.receiver), f"writeback {n}", 9)
        assert lab.capture(lab.receiver).count("WRITEBACK ") == n
        print("PASS", n, ANSWERS[note], flush=True)

    def go(path, **body):
        info = act(lab.cmd, "screen.open", **body)
        assert info["shown"]
        until(lambda: lab.screen()["page"] == path, path)
        sleep(.25)

    def post():
        return lab.cmd("studio", "read", f"posts/{lab.post}")

    go(f"/posts/{lab.post}", post=lab.post)
    assert not post()["approvedAt"]
    lab.wait_for_words("Coffee or decaf?")
    from datetime import datetime
    stamp = now()
    key("a")
    approved = until(lambda: (p if (p := post())["status"] == "scheduled" else None), "scheduled")
    assert approved["canUndo"] and approved["dueAt"]
    window = (datetime.fromisoformat(approved["leavesAt"]) - datetime.fromisoformat(approved["approvedAt"])).total_seconds()
    assert 9.95 <= window < 10.25
    print("Undo available", round(window, 3), "seconds", flush=True)
    until(lambda: "SAW APPROVAL" in lab.capture(lab.receiver), "approval notice")
    if wait_for_count:
        wait_for_count(3)
    sleep(max(0, 9.0 - (now()-stamp)))
    assert post()["canUndo"]
    key("z")
    restored = until(lambda: (p if (p := post())["status"] == "needs_you" else None), "undone")
    assert not restored["approvedAt"] and not any(d["state"] == "sent" for d in restored["delivery"])
    elapsed = now() - stamp
    assert 9 <= elapsed < 10, elapsed
    print("PASS synthetic approval restored at", round(elapsed, 3), "seconds", flush=True)
    until(lambda: "SAW UNDO" in lab.capture(lab.receiver), "undo notice")
    print("PASS undo notice delivered", round(now()-stamp, 3), "seconds since approval", flush=True)
    if wait_for_count:
        wait_for_count(4)
    sleep(.33)
    send(POST_NOTE, 3, "Reply to steer")
    assert post()["status"] == "working"
    lab.cmd("brand", "update", "--input", json.dumps({
        "positioning.md": "# Positioning\n\n## Core Positioning\n\n- **Name:** Harbor Coffee (from: harbor.example)\n"
    }))
    go("/brand", page="brand")
    send(BRAND_NOTE, 4, "Such as our logo")
    (lab.project / "menu.html").write_text(
        '<!doctype html><meta charset="utf-8"><title>Menu</title>'
        '<style>body{margin:0} h1{margin:0;padding:40px;font:36px sans-serif}</style>'
        '<h1>Roasted on Thursday</h1><p>On the pier.</p>')
    page = lab.cmd("show", "menu.html", "--as", "codex")
    assert page["shown"]
    lab.wait_for_words("Press any part")
    sleep(.55)
    rect = find("What your CMO made")
    assert rect, "no page surface in scene"
    lab.input(click(round(rect["x"]+60), round(rect["y"]+42)))
    lab.wait_for_words("About")
    send(PIN_NOTE, 5, "What should change")
    lab.input(click(*target("You said 1 thing")))
    lab.wait_for_words(ANSWERS[PIN_NOTE])
    go("/", page="for-you")
    lab.input(click(*target("Review")))
    until(lambda: lab.screen()["page"] == "/review", "Review Stage")
    sleep(.3)
    key("p")
    until(lambda: (n := find("Pin tool")) and n["is_chosen"], "pin tool")
    lab.input(click(780, 345))
    until(lambda: find("[Stage markup on "), "visible pin before submitting")
    send(REVIEW_NOTE, 6, "Talk with Superwhisper")
    go("/", page="for-you")
    sleep(.5)
    # Check persisted answer edges. A generic success label cannot prove which
    # request got the reply. Never write the store from the test.
    import sqlite3
    from contextlib import closing
    from rex_lab import NOTE, REPLY, SECOND, RETURN
    replies = {NOTE: REPLY, SECOND: RETURN, **ANSWERS}
    with closing(sqlite3.connect((lab.project / "marketing.db").as_uri() + "?mode=ro", uri=True)) as db:
        rows = db.execute("SELECT a.id,a.text,b.text,b.agent FROM agent_requests a "
                          "JOIN agent_requests b ON b.answers=a.id WHERE a.who='you' AND b.who='cmo'").fetchall()
        for note, reply in replies.items():
            matches = [r for r in rows if note in r[1]]
            assert len(matches) == 1 and matches[0][2:] == (reply, "codex"), note
        assert len(set(r[0] for r in rows)) == len(rows)
    print("PASS six unique persisted reply targets", flush=True)
    assert lab.capture(lab.receiver).count("WRITEBACK ") == 6


def local_youtube(t):
    """A project label must never create or upgrade a sending account."""
    profile = dict(identifier="youtube", name="Harbor Coffee", profile="@harbor")
    local = t.project / ".mktg/native-publish"
    saved = Path(t.env["HOME"]) / ".mktg/send/accounts.json"
    initial = saved.read_bytes() if saved.exists() else None
    create = ["publish", "--native-upsert-provider", "--input", json.dumps(profile)]
    proposed = t.cli(*create, "--dry-run", "--json")
    assert proposed["dryRun"] and proposed["localOnly"] and proposed["idProvisional"]
    assert proposed["provider"]["connectionMethod"] == "manual" and not local.exists()
    result = t.cli(*create, "--json")
    assert result["localOnly"] and result["provider"]["profile"] == "harbor"
    assert result["provider"]["connectionMethod"] == "manual"
    assert (saved.read_bytes() if saved.exists() else None) == initial
    return result["provider"]["id"]


def accounts(binary, output):
    """Only the separate sending account determines direct video availability."""
    hand = "You paste the text and add a picture or video."
    needs = "Direct upload needs a connected channel and one MP4 or MOV video."
    upload = "Direct upload after your yes. One MP4 or MOV video."
    for connected, local in ((False, False), (True, False), (False, True), (True, True)):
        name = ("direct" if connected else "manual") + ("-profile" if local else "")
        with tempfile.TemporaryDirectory(dir="/tmp") as tmp:
            t = Terminal(binary, Path(tmp), DESKTOP, 0, "s", "/accounts/youtube")
            if connected:
                file = Path(t.env["HOME"]) / ".mktg/send/accounts.json"
                file.parent.mkdir(mode=0o700, exist_ok=True)
                file.write_text(json.dumps({"version": 1, "accounts": [{
                    "platform": "youtube", "id": "youtube:coffee", "name": "Harbor Coffee",
                    "connectedAt": "2026-12-01T09:00:00.000Z", "signInUntil": None,
                    "secrets": {}, "facts": {}}]}))
            if local:
                provider = local_youtube(t)
            with t:
                t.wait(lambda: t.frames, 7, "accounts")
                t.settle(.65)
                if local:
                    change = dict(identifier="youtube", profile="harbor", name="Harbor Coffee Films")
                    edited = t.cli("studio", "do", "queue.channel", "--as", "codex",
                                   "--input", json.dumps(change), "--json")
                    assert edited["localOnly"] and edited["provider"]["id"] == provider
                    items = t.cli("publish", "--adapter", "mktg-native", "--list-integrations", "--json")
                    channel, = items["integrations"]
                    assert channel["localOnly"] and channel["connectionMethod"] == "manual"
                    assert channel["id"] == provider and channel["name"] == change["name"]
                    assert not t.cli("publish", "--native-list-posts", "--json")["posts"]
                    assert bool(t.cli("accounts", "list", "--json")["accounts"]) == connected
                    way, = t.cli("accounts", "ways", "youtube", "--json")["ways"]
                    assert way["road"] == ("direct" if connected else "by-hand")
                rows = t.cli("studio", "read", "accounts", "--json")
                kinds = {p["id"]: p for p in rows["platforms"]}
                for place in ("instagram", "youtube"):
                    if connected and place == "youtube":
                        assert kinds[place]["takes"].startswith("One MP4 or MOV video")
                    else:
                        assert "a picture or a video" in kinds[place]["takes"]
                        assert kinds[place]["roads"][0]["road"] == "by-hand"
                for dims, width in ((DESKTOP, "wide"), (PHONE, "phone"), (SHORT, "short")):
                    if t.dims != dims:
                        t.resize(dims)
                    for palette, mode in ((DARK, "dark"), (DAY, "light")):
                        if t.colors != palette:
                            t.set_theme(palette)
                        nodes = t.screen()["nodes"]
                        text = [n["name"] or n["value"] for n in nodes]
                        frame = output / f"accounts-{name}-{width}-{mode}.png"
                        t.snapshot(frame)
                        if local:
                            baseline = frame.with_name(frame.name.replace("-profile-", "-"))
                            assert frame.read_bytes() == baseline.read_bytes(), "local profile changed Accounts"
                        assert (upload in text) == connected, text[-24:]
                        assert (needs in text) != connected, text[-24:]
                        if not connected:
                            assert text.count(hand) == 4, text[-24:]
                print("PASS Accounts", name, "wide and phone, dark and light")



def benchmark(binary, output, rtt, medium, pane="desktop"):
    """Time real draws at a fixed input rate. Include any time waiting for credit."""
    dims, scale = {"desktop": (DESKTOP, 1), "mac": (MAC, 2), "phone": (PHONE, 3)}[pane]
    print("pane", pane, *dims, "DPR", scale, "ACK delay", rtt, "ms", flush=True)
    with tempfile.TemporaryDirectory(dir="/tmp") as tmp, Terminal(
            binary, Path(tmp), dims, rtt, medium) as t:
        t.wait(lambda: t.frames, 8)
        t.settle(.4)
        frame = t.frames[0]
        print("first", round(1000*(frame["end"]-t.start), 2), "ms", frame["bytes"], "payload", flush=True)
        field = next(n for n in t.screen()["nodes"] if n["role"] == "field" and n["name"].startswith("Tell"))
        t.change(click(*center(field, scale)), "CMO")
        key = t.change(b"\x1b[104;1u", "keypress")
        print("keypress", sum(f["bytes"] for f in key), "bytes", sum(f["new"] for f in key), "rows", flush=True)
        assert sum(f["bytes"] for f in key) < 15000
        t.write(b"\x1b[27;1u")
        t.settle(.3)
        t.snapshot(output / "start.png")

        def compare(name):
            before = t.snapshot(output / (name + ".png"))
            full = t.change(b"\x1b[108;5u", "redraw")
            assert len(full) == 1 and full[0]["new"] == dims[3]
            assert full[0]["new_pixels"] == dims[2] * dims[3]
            after = t.snapshot(None)
            bad = 0 if before == after else sum(before[i:i+3] != after[i:i+3] for i in range(0, len(before), 3))
            print(name, "full redraw comparison", bad, "bad pixels", flush=True)
            assert bad == 0

        # Pump the PTY throughout each run, including while ACKs are due.
        def scroll(button, n):
            begin = now()
            start = len(t.frames)
            for i in range(n):
                when = begin + i / 60
                while now() < when:
                    t.step(when)
                stamp = now()
                t.write(mouse(750, 500, button))
            t.settle(.3)
            frames = t.frames[start:]
            assert frames
            wire = max(0, (frames[-1]["began"] - stamp)*1000)
            tail = max(0, (frames[-1]["end"] - stamp)*1000)
            reused = sum(f["reused"] for f in frames)
            print("scroll", button, n, "events", len(frames), "frames", reused, "rows reused",
                  sum(f["new"] for f in frames), "new", round(wire, 2), "ms wire", round(tail, 2), "ms tail",
                  "post-stop frames", sum(f["end"] > stamp for f in frames),
                  "payload", sum(f["bytes"] for f in frames), "bytes",
                  "reused", sum(f["reused_pixels"] for f in frames), "pixels",
                  "uploaded", sum(f["new_pixels"] for f in frames), "pixels", flush=True)
            assert reused > 0
            assert len(frames) <= n
            if rtt >= 50:
                assert len(frames) < n / 2 and t.peak <= 2
            assert sum(f["end"] > stamp for f in frames) <= 2

        assert t.peak == 1
        t.credits = 2
        scroll(65, 24)
        compare("down")
        scroll(64, 24)
        compare("up")
        assert t.peak <= 2 and not t.pending
        if rtt >= 50:
            # A quiet gap can spend a second credit. Force this case by
            # withholding the first ACK, regardless of host scheduling.
            start = len(t.frames)
            t.rtt = 350
            t.write(mouse(750, 500, 65))
            t.wait(lambda: len(t.pending) == 1, label="first credit")
            t.write(mouse(750, 500, 65))
            t.wait(lambda: len(t.pending) == 2, label="second credit")
            t.write(mouse(750, 500, 65) * 9)
            t.settle(.5)
            assert len(t.frames) == start + 3 and t.peak == 2
            t.rtt = rtt
            compare("coalesced")
        print("PASS steady input, no hidden image, peak in flight", t.peak, flush=True)
    with tempfile.TemporaryDirectory(dir="/tmp") as tmp, Terminal(
            binary, Path(tmp), dims, rtt, medium) as t:
        t.wait(lambda: t.frames, 8)
        t.settle(.35)
        countdown(t, output)


def countdown(t, output):
    import datetime
    from rex_lab import act, cli

    def cmd(*args, **kwargs):
        return cli(t.binary, t.project, t.env, *args, **kwargs)

    future = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=5)
    draft = act(cmd, "post.create", title="Harbor pop-up", versions=[{"platform": "x", "text": "Coffee at the pier."}],
                dueAt=future.isoformat(timespec="seconds").replace("+00:00", "Z"))
    post = draft["id"]
    ready = act(cmd, "post.ready", id=post)
    assert ready["status"] == "needs_you"
    cmd("studio", "do", "post.approve", "--as", "codex", "--input", json.dumps({"id": post, "rev": ready["rev"]}),
        refuse="NEEDS_YES")
    assert act(cmd, "screen.open", post=post)["shown"]
    end = now() + 5
    while t.screen()["page"] != f"/posts/{post}":
        assert now() < end, t.screen()["page"]
        t.settle(.15)
    t.settle(.35)
    t.write(b"\x1b[97;1u")
    t.settle(.5)
    try:
        assert cmd("studio", "read", f"posts/{post}")["canUndo"]

        def label():
            return next((n["name"] or n["value"] for n in t.screen()["nodes"]
                         if (n["name"] or n["value"]).startswith("On hold")), None)

        current = label()
        assert current, "no hold information in the scene"
        t.snapshot(output / "hold.png")
        changes = []
        for _ in range(2):
            start = len(t.frames)
            until = now() + 2
            while label() == current and now() < until:
                t.step(min(until, now() + .1))
            t.settle(.12)
            new = label()
            assert new and new != current
            current = new
            updates = t.frames[start:]
            changes.append((sum(f["bytes"] for f in updates), sum(f["new"] for f in updates)))
        print("Hold ticks (bytes, rows)", changes, flush=True)
        assert all(0 < size < 15000 and rows < t.dims[3] for size, rows in changes)
    finally:
        t.write(b"\x1b[122;1u")
        t.settle(.5)
        restored = cmd("studio", "read", f"posts/{post}")
        assert restored["status"] == "needs_you" and not restored["approvedAt"]



if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--binary", type=Path, default=ROOT / "blood/bin/studio")
    parser.add_argument("--rtt", type=int, default=0)
    parser.add_argument("--medium", choices=("s", "t", "silent", "reject", "tui"), default="s")
    parser.add_argument("--bench", action="store_true")
    parser.add_argument("--bench-pane", choices=("desktop", "mac", "phone"),
                        help="Exercise a measured Mac pane or a simulated phone with --bench")
    parser.add_argument("--accounts", action="store_true")
    parser.add_argument("--workflow", action="store_true", help="Start a project from an empty directory")
    parser.add_argument("--brand", action="store_true")
    parser.add_argument("--live", type=str, help="Path to a Rex binary to run in scratch")
    parser.add_argument("--radar", choices=("stable", "native"), help="Exercise the installed Rex actions with --live")
    parser.add_argument("--mirror", type=Path, help="Private plugin-capable binary for --radar stable")
    args = parser.parse_args()
    if args.bench_pane and not args.bench:
        parser.error("--bench-pane requires --bench")
    if args.mirror and args.radar != "stable":
        parser.error("--mirror requires --radar stable")
    if args.radar and not args.live:
        parser.error("--radar requires --live")
    args.output.mkdir(parents=True, exist_ok=True)
    assert not any(args.output.iterdir()), "Choose an empty output directory"
    if args.bench:
        benchmark(args.binary.resolve(), args.output, args.rtt, args.medium, args.bench_pane or "desktop")
    elif args.accounts:
        accounts(args.binary.resolve(), args.output)
    elif args.workflow:
        from marketing_lab import workflow
        with tempfile.TemporaryDirectory(dir="/tmp") as temp:
            pane = Terminal(args.binary.resolve(), Path(temp), DESKTOP, 0, seed=False)
            workflow(pane, args.output, click, center, png, PHONE, DAY)
    elif args.brand:
        brand(args.binary.resolve(), args.output)
    elif args.live:
        live(args.binary.resolve(), args.live, args.output if args.radar else None, args.radar == "native", args.mirror)
    else:
        run(args.binary.resolve(), args.output, args.rtt, args.medium)
