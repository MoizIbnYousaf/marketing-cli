#!/usr/bin/env python3
"""Offline end-to-end verification harness for Marketing Studio Rex video playback.

Runs on both macOS and Linux using zero external network, a disposable /tmp
project and HOME, and synthetic ffmpeg video fixtures (16:9 horizontal MP4 with
changing colored frames, scratch out/raw.mp4, 9:16 rotated portrait MP4, and
optional WebM when libvpx/libvpx-vp9 is available).

Usage:
  python3 scripts/smoke-video-rex.py --binary /path/to/mktg
  uv run --no-project --offline scripts/smoke-video-rex.py --binary /path/to/mktg
"""

from __future__ import annotations

import argparse
import base64
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import errno
import fcntl
import hashlib
import http.client
import json
import mmap
import os
from pathlib import Path
import re
import secrets
import select
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tempfile
import termios
import threading
from time import monotonic as now, sleep
import urllib.parse
import zlib

ROOT = Path(__file__).resolve().parents[1]
BEGIN_SYNC = b"\x1b[?2026h"
END_SYNC = b"\x1b[?2026l"
ST = b"\x1b\\"
DARK_PALETTE = ("d9e4eb", "12171f", "73dcc5")
DAY_PALETTE = ("222527", "fafaf7", "146647")

# (cols, rows, pixel_width, pixel_height)
SINGLE_COL = (88, 32, 880, 640)   # <= 900pt: 1 column so Made video stays in one band
DESKTOP = (128, 45, 1280, 900)    # 3 columns: center [460..1100] fits Review card & portrait video

KITTY_CAP_PROBE = 7099
KITTY_PATCH_PROBE = 7098

BAD_STAGE_STRINGS = (
    "not shown any more",
    "Could not decode this video",
    "not there any more",
    "503 Service Unavailable",
)


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def write_png(path: Path, width: int, height: int, rgb: bytes) -> None:
    assert len(rgb) == width * height * 3

    def chunk(kind: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(kind + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)

    stride = width * 3
    rows = b"".join(b"\x00" + rgb[i:i + stride] for i in range(0, len(rgb), stride))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(rows, 3))
        + chunk(b"IEND", b"")
    )


def detect_ffmpeg() -> tuple[str, str | None, set[str]]:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg is required on PATH to generate synthetic video fixtures")
    ffprobe = shutil.which("ffprobe")
    out = subprocess.check_output(
        [ffmpeg, "-hide_banner", "-encoders"],
        stderr=subprocess.STDOUT,
        text=True,
        timeout=15,
    )
    encoders: set[str] = set()
    for line in out.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and len(parts[0]) == 6 and parts[0][0] in ("V", "A"):
            encoders.add(parts[1])
    return ffmpeg, ffprobe, encoders


def pick_h264_encoder(encoders: set[str]) -> list[str]:
    if "libx264" in encoders:
        return ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"]
    if "mpeg4" in encoders:
        return ["-c:v", "mpeg4", "-q:v", "5", "-pix_fmt", "yuv420p"]
    raise RuntimeError("ffmpeg lacks both libx264 and mpeg4 encoders")


def generate_mp4(
    ffmpeg: str,
    encoders: set[str],
    dest: Path,
    *,
    width: int,
    height: int,
    duration: float,
    fps: int,
    bg_hex: str,
    motion_expr_x: str,
    motion_expr_y: str,
    with_audio: bool = True,
) -> None:
    """Create a synthetic MP4 with vivid background color and moving animated testsrc2 block.

    Uses only built-in lavfi filters (color, testsrc2, overlay, anullsrc) with silent
    audio (no music) and zero font/libfreetype dependencies.
    """
    dest.parent.mkdir(parents=True, exist_ok=True)
    box_w = max(96, (width // 3) & ~1)
    box_h = max(96, (height // 2) & ~1)
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", f"color=c=#{bg_hex}:s={width}x{height}:r={fps}:d={duration}",
        "-f", "lavfi", "-i", f"testsrc2=s={box_w}x{box_h}:r={fps}:d={duration}",
    ]
    if with_audio and "aac" in encoders:
        cmd += ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono"]
    cmd += [
        "-filter_complex",
        f"[0:v][1:v]overlay=x={motion_expr_x}:y={motion_expr_y}:shortest=1[v]",
        "-map", "[v]",
    ]
    if with_audio and "aac" in encoders:
        cmd += ["-map", "2:a", "-c:a", "aac", "-shortest"]
    else:
        cmd += ["-an"]
    cmd += ["-t", str(duration), *pick_h264_encoder(encoders), "-movflags", "+faststart", str(dest)]
    subprocess.run(cmd, check=True, timeout=30)
    assert dest.is_file() and dest.stat().st_size > 1024, f"failed to generate {dest}"


def generate_rotated_portrait_mp4(
    ffmpeg: str,
    ffprobe: str | None,
    encoders: set[str],
    dest: Path,
    staging: Path,
) -> dict[str, object]:
    """Generate a 9:16 portrait MP4 stored as 640x360 landscape + 90-degree display rotation."""
    raw = staging / "portrait-unrotated.mp4"
    generate_mp4(
        ffmpeg,
        encoders,
        raw,
        width=640,
        height=360,
        duration=3.5,
        fps=24,
        bg_hex="16a84c",
        motion_expr_x="mod(n*18\\,400)",
        motion_expr_y="90",
    )
    dest.parent.mkdir(parents=True, exist_ok=True)
    # FFmpeg 7+ writes displaymatrix side data via input option -display_rotation.
    # Older FFmpeg 4-6 uses -metadata:s:v:0 rotate=90.
    remux = subprocess.run(
        [
            ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
            "-display_rotation:v:0", "90", "-i", str(raw),
            "-c", "copy", "-movflags", "+faststart", str(dest),
        ],
        capture_output=True,
        timeout=20,
    )
    if remux.returncode != 0:
        subprocess.run(
            [
                ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(raw), "-c", "copy",
                "-metadata:s:v:0", "rotate=90", "-movflags", "+faststart", str(dest),
            ],
            check=True,
            timeout=20,
        )
    info: dict[str, object] = {"path": str(dest), "bytes": dest.stat().st_size}
    if ffprobe:
        probe = json.loads(
            subprocess.check_output(
                [ffprobe, "-v", "error", "-print_format", "json", "-show_streams", str(dest)],
                timeout=15,
            )
        )
        vstreams = [s for s in probe.get("streams", []) if s.get("codec_type") == "video"]
        assert vstreams, "portrait video has no video stream"
        vs = vstreams[0]
        side = vs.get("side_data_list") or []
        rot = None
        for entry in side:
            if "rotation" in entry:
                rot = entry["rotation"]
        if rot is None and isinstance(vs.get("tags"), dict):
            rot = vs["tags"].get("rotate")
        assert rot is not None and abs(int(float(rot))) == 90, (
            f"expected 90-degree rotation metadata on {dest}, got side_data={side} tags={vs.get('tags')}"
        )
        info.update(coded_w=vs.get("width"), coded_h=vs.get("height"), rotation=rot)
    return info


def generate_webm(ffmpeg: str, encoders: set[str], dest: Path) -> str | None:
    """Generate a synthetic WebM video when libvpx or libvpx-vp9 is available."""
    codec = "libvpx" if "libvpx" in encoders else ("libvpx-vp9" if "libvpx-vp9" in encoders else None)
    if not codec:
        return None
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", "color=c=#9830c8:s=320x180:r=12:d=2.5",
        "-f", "lavfi", "-i", "testsrc2=s=120x90:r=12:d=2.5",
        "-filter_complex", "[0:v][1:v]overlay=x=mod(n*14\\,200):y=45:shortest=1[v]",
        "-map", "[v]", "-an", "-t", "2.5",
        "-c:v", codec, "-b:v", "250k", "-deadline", "realtime", "-cpu-used", "8",
        str(dest),
    ]
    subprocess.run(cmd, check=True, timeout=30)
    assert dest.is_file() and dest.stat().st_size > 512
    return codec


@dataclass
class Fixtures:
    root: Path
    project: Path
    home: Path
    staging: Path
    final_mp4: Path
    scratch_raw_mp4: Path
    portrait_mp4: Path
    v2_staged_mp4: Path
    webm_clip: Path | None
    webm_codec: str | None
    portrait_info: dict[str, object]


def create_fixtures(temp_root: Path) -> Fixtures:
    assert temp_root.resolve().is_relative_to(Path("/tmp").resolve())
    ffmpeg, ffprobe, encoders = detect_ffmpeg()
    project = temp_root / "Harbor Coffee"
    home = temp_root / "home"
    staging = temp_root / "staging"
    (project / "brand").mkdir(parents=True)
    (project / "marketing/video/launch-clip/out").mkdir(parents=True)
    (project / "marketing/video/portrait-reel").mkdir(parents=True)
    staging.mkdir(parents=True)
    (project / "brand/brand.md").write_text(
        "# Harbor Coffee\n\nFresh coffee for people who brew at home.\n",
        encoding="utf-8",
    )

    # v1: vivid RED background + gliding testsrc2 block (4.0s, 24fps, 640x360)
    final_mp4 = project / "marketing/video/launch-clip/final.mp4"
    generate_mp4(
        ffmpeg,
        encoders,
        final_mp4,
        width=640,
        height=360,
        duration=4.0,
        fps=24,
        bg_hex="e02820",
        motion_expr_x="mod(n*16\\,400)",
        motion_expr_y="90",
    )

    # Scratch artifact that /api/made MUST filter out
    scratch_raw_mp4 = project / "marketing/video/launch-clip/out/raw.mp4"
    generate_mp4(
        ffmpeg,
        encoders,
        scratch_raw_mp4,
        width=320,
        height=180,
        duration=1.0,
        fps=12,
        bg_hex="444444",
        motion_expr_x="mod(n*12\\,200)",
        motion_expr_y="45",
        with_audio=False,
    )

    # 9:16 portrait MP4 with 90-degree display rotation metadata (vivid GREEN)
    portrait_mp4 = project / "marketing/video/portrait-reel/reel.mp4"
    portrait_info = generate_rotated_portrait_mp4(ffmpeg, ffprobe, encoders, portrait_mp4, staging)

    # v2 hot-reload cut staged OUTSIDE project so watchers ignore it until Test 5 overwrites final.mp4
    # Distinct duration (4.6s -> different byte length) and distinct vivid BLUE color
    v2_staged_mp4 = staging / "final-v2.mp4"
    generate_mp4(
        ffmpeg,
        encoders,
        v2_staged_mp4,
        width=640,
        height=360,
        duration=4.6,
        fps=24,
        bg_hex="1458e8",
        motion_expr_x="mod(n*20\\,400)",
        motion_expr_y="mod(n*8\\,180)",
    )

    # Optional WebM fixture when libvpx/libvpx-vp9 is built into ffmpeg
    webm_dest = project / "marketing/video/webm-clip/clip.webm"
    webm_codec = generate_webm(ffmpeg, encoders, webm_dest)
    webm_clip = webm_dest if webm_codec else None

    return Fixtures(
        root=temp_root,
        project=project,
        home=home,
        staging=staging,
        final_mp4=final_mp4,
        scratch_raw_mp4=scratch_raw_mp4,
        portrait_mp4=portrait_mp4,
        v2_staged_mp4=v2_staged_mp4,
        webm_clip=webm_clip,
        webm_codec=webm_codec,
        portrait_info=portrait_info,
    )


def build_env(binary: Path, project: Path, home: Path, port: int, token: str) -> dict[str, str]:
    runtime = home / ".mktg/.runtime"
    runtime.mkdir(parents=True, exist_ok=True)
    os.chmod(runtime, 0o700)
    token_file = runtime / "studio-token"
    token_file.write_text(token, encoding="utf-8")
    os.chmod(token_file, 0o600)
    env = {
        "HOME": str(home),
        "PATH": f"{binary.parent}:{os.environ.get('PATH', '/usr/bin:/bin')}",
        "TERM": "xterm-256color",
        "COLORTERM": "truecolor",
        "TZ": "UTC",
        "LANG": "C.UTF-8",
        "MKTG_BROWSER": "none",
        "MKTG_STUDIO_OPEN": "false",
        "STUDIO_PORT": str(port),
        "MKTG_PROJECT_ROOT": str(project),
        "MKTG_STUDIO_TOKEN": token,
        "MKTG_STUDIO_UNDO_SECONDS": "10",
        "NO_PROXY": "127.0.0.1,localhost",
        "no_proxy": "127.0.0.1,localhost",
    }
    if "TMPDIR" in os.environ:
        env["TMPDIR"] = os.environ["TMPDIR"]
    return env


def set_pty_size(fd: int, dims: tuple[int, int, int, int]) -> None:
    cols, rows, px_w, px_h = dims
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, px_w, px_h))


def osc_color_reply(colors: tuple[str, str, str]) -> bytes:
    parts = []
    for code, hex_rgb in zip((b"10", b"11", b"4;4"), colors):
        rgb = bytes.fromhex(hex_rgb)
        spec = b"/".join(rgb[i:i + 1].hex().encode("ascii") for i in range(3))
        parts.append(b"\x1b]" + code + b";rgb:" + spec + ST)
    return b"".join(parts)


def kitty_ack(image: int, placement: int = 0, ok: bool = True) -> bytes:
    part = f",p={placement}" if placement else ""
    status = b"OK" if ok else b"ENOTSUP:medium"
    return f"\x1b_Gi={image}{part};".encode("ascii") + status + ST


def read_shm_payload(name: str, expected_bytes: int, pid: int) -> bytes:
    """Read and unlink a Kitty Graphics shared memory object on macOS or Linux."""
    if sys.platform.startswith("linux"):
        assert re.fullmatch(rf"/mktg-rx-{pid}-[0-9a-f]+", name), f"unexpected Linux shm name: {name}"
        path = Path("/dev/shm") / name.lstrip("/")
        st = path.stat()
        assert st.st_uid == os.getuid() and not path.is_symlink()
        with path.open("rb") as f:
            data = f.read(expected_bytes)
        path.unlink()
        return data

    # macOS (Darwin): POSIX shared memory objects are opened via shm_open + mmap
    # (Darwin rejects read()/pread() on shm_open fds).
    assert re.fullmatch(rf"/mrx-{pid}-[0-9a-f]+", name), f"unexpected macOS shm name: {name}"
    import _posixshmem  # stdlib C extension on POSIX CPython 3.8+

    fd = _posixshmem.shm_open(name, os.O_RDONLY, 0)
    try:
        st_size = os.fstat(fd).st_size
        map_len = max(st_size, expected_bytes)
        with mmap.mmap(fd, map_len, flags=mmap.MAP_SHARED, prot=mmap.PROT_READ) as mm:
            data = mm[:expected_bytes]
    finally:
        os.close(fd)
    try:
        _posixshmem.shm_unlink(name)
    except FileNotFoundError:
        pass
    return data


def read_temp_payload(name: str, expected_bytes: int, pid: int) -> bytes:
    assert re.fullmatch(rf"/tmp/tty-graphics-protocol-mktg-{pid}-[A-Za-z0-9]+", name), (
        f"unexpected temp file name: {name}"
    )
    path = Path(name)
    st = path.stat()
    assert st.st_uid == os.getuid() and not path.is_symlink()
    with path.open("rb") as f:
        data = f.read(expected_bytes)
    path.unlink()
    return data


def boxes(screen: dict) -> dict:
    """Resolve parent-relative logical coordinates from GET /api/screen into window coordinates."""
    out = json.loads(json.dumps(screen))
    seen: dict[object, dict] = {}
    for node in out.get("nodes", []):
        parent = node.get("parent")
        if parent in seen:
            node["x"] += seen[parent]["x"]
            node["y"] += seen[parent]["y"]
        seen[node["id"]] = node
    return out


def node_center(node: dict, dpr: int = 1) -> tuple[int, int]:
    return (
        round((node["x"] + node["w"] / 2.0) * dpr),
        round((node["y"] + node["h"] / 2.0) * dpr),
    )


def sgr_mouse(x_px: int, y_px: int, button: int = 0, down: bool = True) -> bytes:
    return f"\x1b[<{button};{x_px + 1};{y_px + 1}".encode("ascii") + (b"M" if down else b"m")


def sgr_click(x_px: int, y_px: int) -> bytes:
    return sgr_mouse(x_px, y_px, 0, True) + sgr_mouse(x_px, y_px, 0, False)


def csi_u(char_or_code: str | int, mods: int = 1) -> bytes:
    code = ord(char_or_code) if isinstance(char_or_code, str) else int(char_or_code)
    return f"\x1b[{code};{mods}u".encode("ascii")


class StudioAPI:
    """Strictly localhost HTTP + SSE client for the running Studio server."""

    def __init__(self, port: int, token: str):
        self.port = port
        self.token = token

    def _headers(self, json_body: bool = False, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {
            "Host": f"127.0.0.1:{self.port}",
            "Authorization": f"Bearer {self.token}",
        }
        if json_body:
            headers["Content-Type"] = "application/json"
        if extra:
            headers.update(extra)
        return headers

    def request(
        self,
        method: str,
        path: str,
        body: dict | None = None,
        extra_headers: dict[str, str] | None = None,
        timeout: float = 10.0,
    ) -> tuple[int, bytes, dict[str, str]]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=timeout)
        try:
            payload = json.dumps(body).encode("utf-8") if body is not None else None
            conn.request(method, path, body=payload, headers=self._headers(body is not None, extra_headers))
            resp = conn.getresponse()
            raw = resp.read()
            headers = {k.lower(): v for k, v in resp.getheaders()}
            return resp.status, raw, headers
        finally:
            conn.close()

    def get_json(self, path: str, timeout: float = 10.0) -> tuple[int, object]:
        status, raw, _ = self.request("GET", path, timeout=timeout)
        parsed = json.loads(raw.decode("utf-8")) if raw else {}
        data = parsed["data"] if isinstance(parsed, dict) and "data" in parsed else parsed
        return status, data

    def post_json(self, path: str, body: dict, timeout: float = 10.0) -> tuple[int, object]:
        status, raw, _ = self.request("POST", path, body=body, timeout=timeout)
        parsed = json.loads(raw.decode("utf-8")) if raw else {}
        data = parsed["data"] if isinstance(parsed, dict) and "data" in parsed else parsed
        return status, data

    def wait_ready(self, timeout: float = 10.0) -> None:
        end = now() + timeout
        last_err: object = None
        while now() < end:
            try:
                status, _ = self.get_json("/api/health", timeout=1.0)
                if status == 200:
                    return
                last_err = f"HTTP {status}"
            except Exception as exc:
                last_err = exc
            sleep(0.05)
        raise AssertionError(f"Studio HTTP server on 127.0.0.1:{self.port} never became ready ({last_err})")


class SSEWatcher:
    """Background localhost SSE reader for GET /api/events."""

    def __init__(self, port: int, token: str):
        self.port = port
        self.token = token
        self.events: list[dict] = []
        self.connected = threading.Event()
        self.error: Exception | None = None
        self._stop = threading.Event()
        self._lock = threading.Lock()
        self._conn: http.client.HTTPConnection | None = None
        self._thread = threading.Thread(target=self._run, daemon=True)

    def start(self) -> None:
        self._thread.start()
        assert self.connected.wait(timeout=5.0), f"SSE did not connect: {self.error}"

    def _run(self) -> None:
        try:
            self._conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15.0)
            self._conn.request(
                "GET",
                "/api/events",
                headers={
                    "Host": f"127.0.0.1:{self.port}",
                    "Authorization": f"Bearer {self.token}",
                    "Accept": "text/event-stream",
                },
            )
            resp = self._conn.getresponse()
            if resp.status != 200:
                self.error = RuntimeError(f"SSE HTTP {resp.status}")
                return
            self.connected.set()
            while not self._stop.is_set():
                line = resp.readline()
                if not line:
                    break
                text = line.decode("utf-8", errors="replace").strip()
                if not text.startswith("data:"):
                    continue
                payload_text = text[5:].strip()
                if not payload_text:
                    continue
                try:
                    ev = json.loads(payload_text)
                except json.JSONDecodeError:
                    continue
                with self._lock:
                    self.events.append(ev)
        except Exception as exc:
            if not self._stop.is_set():
                self.error = exc

    def snapshot(self) -> list[dict]:
        with self._lock:
            return list(self.events)

    def close(self) -> None:
        self._stop.set()
        if self._conn is not None:
            try:
                self._conn.close()
            except Exception:
                pass
        self._thread.join(timeout=1.0)


@dataclass
class FrameRecord:
    index: int
    began: float
    end: float
    width: int
    height: int
    bytes: int
    new_pixels: int
    reused_pixels: int
    uploads: int
    patches: int
    patch_rects: list[tuple[int, int, int, int]]
    compressed: int
    raw_shm: int
    headers: list[dict[str, str]]
    placements: int
    frame_hash: str


class RexTerminal:
    """Headless Kitty/Rex PTY harness supporting full framebuffer rebuild and a=f patches."""

    def __init__(
        self,
        binary: Path,
        project: Path,
        home: Path,
        dims: tuple[int, int, int, int],
        *,
        page: str = "/",
        medium: str = "auto",
        rtt_ms: int = 0,
        answer_patch_probe: bool = True,
        quit_key: bytes = b"\x03",
    ):
        self.binary = binary
        self.project = project
        self.home = home
        self.dims = dims
        self.page = page
        self.medium = medium
        self.rtt_ms = rtt_ms
        self.answer_patch_probe = answer_patch_probe
        self.quit_key = quit_key
        self.port = pick_free_port()
        self.token = secrets.token_hex(32)
        self.resume_token = secrets.token_urlsafe(24)
        self.env = build_env(binary, project, home, self.port, self.token)
        self.api = StudioAPI(self.port, self.token)

        self.frames: list[FrameRecord] = []
        self.status_updates: list[str] = []
        self.resume_events: list[str] = []
        self.probes: list[str] = []
        self.patch_probe_seen = False
        self.patch_probe_headers: list[dict[str, str]] = []
        self.placement: dict[tuple[int, int], tuple[int, int, int, int, int]] = {}
        # image_id -> [width, height, bytearray(rgb24)]
        self.images: dict[int, list] = {}
        self.consumed_names: set[str] = set()
        self.active_frame: dict | None = None
        self.pending_acks: list[tuple[float, bytes]] = []
        self.credits = 2
        self.peak_in_flight = 0
        self.colors = DARK_PALETTE
        self.raw = b""
        self.text = b""
        self.buffer = b""
        self.eof = False
        self.cursor_row = 0
        self.cursor_col = 0
        self.master = -1
        self.pid = -1
        self.saved_attrs = None
        self.exit_status: int | None = None
        self.started_at = 0.0
        self._closed = False
        self._last_screen_at = 0.0
        self._last_screen: dict | None = None

    def __enter__(self) -> "RexTerminal":
        self.master, slave = os.openpty()
        self.saved_attrs = termios.tcgetattr(slave)
        set_pty_size(slave, self.dims)
        self.started_at = now()
        self.pid = os.fork()
        if self.pid == 0:
            os.setsid()
            fcntl.ioctl(slave, termios.TIOCSCTTY, 0)
            for fd in range(3):
                os.dup2(slave, fd)
            os.close(self.master)
            os.close(slave)
            os.chdir(self.project)
            child_env = dict(self.env, OSC7577_TOKEN=self.resume_token)
            os.execve(
                str(self.binary),
                ["mktg", "studio", "--rex", "--project", str(self.project), "--page", self.page],
                child_env,
            )
        os.close(slave)
        return self

    def quit_and_wait(self, key: bytes | None = None, timeout: float = 6.0) -> int:
        if self._closed:
            assert self.exit_status is not None
            return self.exit_status
        try:
            if not self.eof:
                self.write(key if key is not None else self.quit_key)
                self.wait(lambda: self.eof, timeout=timeout, label="clean quit EOF")
        finally:
            if not self.eof:
                try:
                    os.kill(self.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            _, raw_status = os.waitpid(self.pid, 0)
            self.exit_status = os.WEXITSTATUS(raw_status) if os.WIFEXITED(raw_status) else -os.WTERMSIG(raw_status)
            self.final_attrs = termios.tcgetattr(self.master) if self.eof else None
            os.close(self.master)
            self.master = -1
            self._closed = True
        return self.exit_status

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        if self._closed:
            return
        if exc_type is not None:
            # Best-effort force teardown on test failure without masking the original error.
            try:
                if not self.eof:
                    self.write(b"\x03")
                    end = now() + 1.5
                    while not self.eof and now() < end:
                        self.step(end)
            except Exception:
                pass
            if not self.eof:
                try:
                    os.kill(self.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            try:
                os.waitpid(self.pid, 0)
            except ChildProcessError:
                pass
            if self.master >= 0:
                os.close(self.master)
                self.master = -1
            self._closed = True
            return

        rc = self.quit_and_wait()
        assert rc == 0, f"Studio exited with non-zero status {rc}"
        assert b"\x1b[?1049l" in self.raw, "missing alt-screen leave sequence"
        assert self.final_attrs == self.saved_attrs, "termios was not restored on exit"
        assert not self.images and not self.placement, (
            f"unreleased Kitty images/placements on exit: images={list(self.images)} placements={list(self.placement)}"
        )
        sleep(0.1)
        leaks = find_lingering_video_children(self.pid, self.project)
        assert not leaks, "lingering ffmpeg/ffprobe child process(es) after quit:\n" + "\n".join(leaks)
        check_no_leaked_shm(self.pid)

    def write(self, data: bytes) -> None:
        written = os.write(self.master, data)
        assert written == len(data), f"short PTY write: {written}/{len(data)}"

    def cli(self, *args: str, expect: int = 0) -> object:
        proc = subprocess.run(
            [str(self.binary), *args],
            env=self.env,
            cwd=self.project,
            capture_output=True,
            timeout=30,
        )
        assert proc.returncode == expect, (
            f"CLI {args[:4]} exited {proc.returncode} (expected {expect}): "
            f"stdout={proc.stdout.decode('utf-8', 'replace')[:300]!r} "
            f"stderr={proc.stderr.decode('utf-8', 'replace')[:300]!r}"
        )
        raw = proc.stdout or proc.stderr
        return json.loads(raw.decode("utf-8")) if raw.strip() else {}

    def screen(self) -> dict:
        status, data = self.api.get_json("/api/screen")
        assert status == 200, f"GET /api/screen returned HTTP {status}"
        assert isinstance(data, dict)
        out = boxes(data)
        self._last_screen = out
        self._last_screen_at = now()
        return out

    def try_screen(self, min_interval: float = 0.08) -> dict | None:
        """Throttled /api/screen poll for wait loops so PTY ACK pacing stays sub-millisecond."""
        t_now = now()
        if self._last_screen is not None and (t_now - self._last_screen_at) < min_interval:
            return self._last_screen
        self._last_screen_at = t_now
        try:
            status, data = self.api.get_json("/api/screen", timeout=2.0)
        except Exception:
            return self._last_screen
        assert status != 503, "GET /api/screen returned HTTP 503"
        if status != 200 or not isinstance(data, dict):
            return self._last_screen
        self._last_screen = boxes(data)
        return self._last_screen

    def snapshot(self, path: Path | None = None) -> bytes:
        assert self.frames and self.active_frame is None
        width, height = self.dims[2], self.dims[3]
        out = bytearray(3 * width * height)
        for left, top, high, source_y, image_id in self.placement.values():
            img_w, _img_h, img_data = self.images[image_id]
            stride = 3 * img_w
            rect = memoryview(img_data)[source_y * stride:(source_y + high) * stride]
            assert len(rect) == stride * high
            if img_w == width and left == 0:
                out[top * stride:(top + high) * stride] = rect
            else:
                for row in range(high):
                    dst = ((top + row) * width + left) * 3
                    out[dst:dst + stride] = rect[row * stride:(row + 1) * stride]
        raw = bytes(out)
        if path is not None:
            write_png(path, width, height, raw)
        return raw

    def _queue_ack(self, ack: bytes) -> None:
        self.pending_acks.append((now() + self.rtt_ms / 1000.0, ack))
        self.peak_in_flight = max(self.peak_in_flight, len(self.pending_acks))

    def _decode_payload(self, opts: dict[str, str], payload: bytes) -> tuple[bytes, int]:
        medium = opts.get("t", "d")
        if medium == "d":
            raw = base64.b64decode(payload, validate=True) if payload else b""
            wire_bytes = len(raw)
        else:
            name = base64.b64decode(payload, validate=True).decode("ascii")
            assert name not in self.consumed_names, f"duplicate transfer name reused: {name}"
            self.consumed_names.add(name)
            wire_bytes = int(opts["S"])
            if medium == "s":
                raw = read_shm_payload(name, wire_bytes, self.pid)
            elif medium == "t":
                raw = read_temp_payload(name, wire_bytes, self.pid)
            else:
                raise AssertionError(f"unsupported Kitty transfer medium t={medium!r}")
            assert len(raw) == wire_bytes, f"payload length mismatch {len(raw)} != S={wire_bytes}"

        assert opts.get("f", "32") == "24", f"expected RGB24 f=24, got {opts}"
        if opts.get("o") == "z":
            decomp = zlib.decompressobj()
            rgb = decomp.decompress(raw)
            assert decomp.eof and not decomp.unused_data, "zlib payload had trailing padding"
        else:
            rgb = raw
        expected_rgb = int(opts["s"]) * int(opts["v"]) * 3
        assert len(rgb) == expected_rgb, (
            f"decoded RGB size {len(rgb)} != {opts['s']}x{opts['v']}x3 ({expected_rgb})"
        )
        return rgb, wire_bytes

    def _handle_graphic(self, body: bytes) -> None:
        fields_raw, _, payload = body.partition(b";")
        opts = dict(item.split("=", 1) for item in fields_raw.decode("ascii").split(",") if "=" in item)
        op = opts["a"]
        image = int(opts["i"])
        place = int(opts.get("p", "0"))
        quiet = opts.get("q", "0")

        # 1. Capability probe (i=7099)
        if op == "q":
            assert image == KITTY_CAP_PROBE and quiet == "0", f"unexpected probe: {opts}"
            medium = opts.get("t", "d")
            self.probes.append(medium)
            self._decode_payload(opts, payload)
            ok = True if self.medium == "auto" else (medium == self.medium)
            self._queue_ack(kitty_ack(image, 0, ok))
            return

        # 2. Delete placement or image
        if op == "d":
            kind = opts.get("d", "")
            if kind == "I":
                self.images.pop(image, None)
                for key in list(self.placement):
                    if key[0] == image:
                        del self.placement[key]
            elif kind == "i":
                self.placement.pop((image, place), None)
            elif kind in ("a", "A"):
                self.images.clear()
                self.placement.clear()
            return

        # 3. Transmit-only (e.g. startup a=f probe image i=7098)
        if op == "t":
            rgb, _ = self._decode_payload(opts, payload)
            self.images[image] = [int(opts["s"]), int(opts["v"]), bytearray(rgb)]
            if quiet == "0":
                self._queue_ack(kitty_ack(image, 0, True))
            return

        # 4. In-place Frame-1 rectangular pixel patch (a=f,r=1,X=1)
        if op == "f":
            assert opts.get("r") == "1", f"expected r=1 on a=f, got {opts}"
            assert opts.get("X") == "1", f"expected X=1 replace mode on a=f, got {opts}"
            dx = int(opts.get("x", "0"))
            dy = int(opts.get("y", "0"))
            dw = int(opts["s"])
            dh = int(opts["v"])
            rgb, wire_bytes = self._decode_payload(opts, payload)
            assert image in self.images, f"a=f target image i={image} does not exist"
            img_w, img_h, img_buf = self.images[image]
            assert 0 <= dx and 0 <= dy and dx + dw <= img_w and dy + dh <= img_h, (
                f"a=f patch ({dx},{dy},{dw},{dh}) out of bounds for image ({img_w}x{img_h})"
            )
            for row in range(dh):
                dst_off = ((dy + row) * img_w + dx) * 3
                src_off = row * dw * 3
                img_buf[dst_off:dst_off + dw * 3] = rgb[src_off:src_off + dw * 3]

            # Startup a=f capability probe (outside synchronized update)
            if self.active_frame is None and image == KITTY_PATCH_PROBE:
                self.patch_probe_seen = True
                self.patch_probe_headers.append(opts)
                if quiet == "0":
                    self._queue_ack(kitty_ack(image, 0, self.answer_patch_probe))
                return

            assert self.active_frame is not None, f"live a=f patch outside CSI ?2026h: {opts}"
            self.active_frame["patches"] += 1
            self.active_frame["patch_rects"].append((dx, dy, dw, dh))
            self.active_frame["bytes"] += wire_bytes
            self.active_frame["new_pixels"] += dw * dh
            self.active_frame["uploads"] += 1
            self.active_frame["compressed"] += int(opts.get("o") == "z")
            self.active_frame["raw_shm"] += int(opts.get("t") == "s" and opts.get("o") != "z")
            self.active_frame["headers"].append(opts)
            if quiet == "0":
                self.active_frame["ack"] = (image, 0)
            return

        # 5. Band transmit+place (a=T) or reuse (a=p) inside CSI ?2026h ... CSI ?2026l
        assert self.active_frame is not None, f"Kitty op a={op} outside CSI ?2026h: {opts}"
        assert opts.get("C") == "1", f"expected C=1 on a={op}: {opts}"
        assert quiet in ("0", "2"), f"unexpected q={quiet} on a={op}"
        if quiet == "0":
            self.active_frame["ack"] = (image, place)

        if op == "T":
            assert image not in self.images, f"reused existing image id i={image}"
            rgb, wire_bytes = self._decode_payload(opts, payload)
            width, high, source_y = int(opts["s"]), int(opts["v"]), 0
            self.images[image] = [width, high, bytearray(rgb)]
            self.active_frame["bytes"] += wire_bytes
            self.active_frame["new_pixels"] += width * high
            self.active_frame["uploads"] += 1
            self.active_frame["compressed"] += int(opts.get("o") == "z")
            self.active_frame["raw_shm"] += int(opts.get("t") == "s" and opts.get("o") != "z")
            self.active_frame["headers"].append(opts)
        elif op == "p":
            assert not payload
            width, high, source_y = int(opts["w"]), int(opts["h"]), int(opts["y"])
            img_w, img_h, _ = self.images[image]
            assert img_w == width and source_y + high <= img_h
            self.active_frame["reused_pixels"] += width * high
            self.active_frame["headers"].append(opts)
        else:
            raise AssertionError(f"unexpected Kitty graphics op a={op}: {opts}")

        left = self.cursor_col * self.dims[2] // self.dims[0]
        origin = self.cursor_row * self.dims[3] // self.dims[1]
        top = origin + int(opts.get("Y", "0"))
        assert 0 <= top <= self.dims[3] - high and 0 <= left <= self.dims[2] - width, (
            f"placement out of viewport: left={left} top={top} w={width} h={high} dims={self.dims}"
        )
        assert (image, place) not in self.placement
        self.placement[image, place] = (left, top, high, source_y, image)

    def _complete_frame(self) -> None:
        if self.active_frame is None:
            return
        frame, self.active_frame = self.active_frame, None
        assert frame["ack"], "synchronized frame had no q=0 ACK command"

        # Verify exact non-overlapping coverage of the full viewport.
        rows = left_edge = span = 0
        used_images: set[int] = set()
        for left, top, high, _src_y, image_id in sorted(self.placement.values()):
            if left != left_edge:
                assert rows == self.dims[3], f"incomplete column: {rows} != {self.dims[3]}"
                assert left == left_edge + span, f"horizontal gap/overlap: {left} != {left_edge + span}"
                rows, left_edge = 0, left
            if rows == 0:
                span = self.images[image_id][0]
            assert rows == top, f"vertical gap/overlap: rows={rows} top={top}"
            assert self.images[image_id][0] == span
            used_images.add(image_id)
            rows += high
        width = left_edge + span
        assert (width, rows) == (self.dims[2], self.dims[3]), (
            f"viewport coverage mismatch ({width}x{rows}) != ({self.dims[2]}x{self.dims[3]})"
        )
        assert set(self.images.keys()) == used_images, (
            f"leaked hidden images: {set(self.images.keys()) - used_images}"
        )

        # Snapshot hash of the reconstructed visible framebuffer.
        fb = self.snapshot_without_frame_check(width, rows)
        fhash = hashlib.blake2b(fb, digest_size=16).hexdigest()
        rec = FrameRecord(
            index=len(self.frames),
            began=frame["began"],
            end=now(),
            width=width,
            height=rows,
            bytes=frame["bytes"],
            new_pixels=frame["new_pixels"],
            reused_pixels=frame["reused_pixels"],
            uploads=frame["uploads"],
            patches=frame["patches"],
            patch_rects=frame["patch_rects"],
            compressed=frame["compressed"],
            raw_shm=frame["raw_shm"],
            headers=frame["headers"],
            placements=len(self.placement),
            frame_hash=fhash,
        )
        self.frames.append(rec)
        self._queue_ack(kitty_ack(*frame["ack"]))

    def snapshot_without_frame_check(self, width: int, height: int) -> bytes:
        out = bytearray(3 * width * height)
        for left, top, high, source_y, image_id in self.placement.values():
            img_w, _img_h, img_data = self.images[image_id]
            stride = 3 * img_w
            rect = memoryview(img_data)[source_y * stride:(source_y + high) * stride]
            if img_w == width and left == 0:
                out[top * stride:(top + high) * stride] = rect
            else:
                for row in range(high):
                    dst = ((top + row) * width + left) * 3
                    out[dst:dst + stride] = rect[row * stride:(row + 1) * stride]
        return bytes(out)

    def _handle_osc(self, body: bytes) -> None:
        code, _, value = body.partition(b";")
        if code == b"7501":
            for part in value.split(b":"):
                if part.startswith(b"state="):
                    self.status_updates.append(part[6:].decode("ascii", errors="replace"))
        elif code == b"7577":
            report, _, mac = value.rpartition(b":mac=")
            expected = hashlib.sha256(report + b":" + self.resume_token.encode("ascii")).hexdigest().encode("ascii")
            assert expected == mac, "invalid OSC 7577 resume signature"
            assert report.startswith(f"pid={self.pid}:".encode("ascii"))
            if b":argv=" in report:
                self.resume_events.append("argv")
            elif report.endswith(b":clear=1"):
                self.resume_events.append("clear")
        elif code == b"11" and value == b"?":
            self.write(osc_color_reply(self.colors))

    def _receive(self, data: bytes) -> None:
        self.buffer += data
        self.raw = (self.raw + data)[-131072:]
        assert self.resume_token.encode("ascii") not in self.raw, "OSC7577_TOKEN leaked onto PTY"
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
            kind = chunk[1:2]
            if kind == b"_":
                stop = chunk.find(ST)
                if stop < 0:
                    return
                self.buffer = chunk[stop + 2:]
                if chunk.startswith(b"\x1b_G"):
                    self._handle_graphic(chunk[3:stop])
                continue
            if kind == b"]":
                stop_st = chunk.find(ST)
                stop_bel = chunk.find(b"\x07")
                if stop_st < 0 and stop_bel < 0:
                    return
                if stop_bel >= 0 and (stop_st < 0 or stop_bel < stop_st):
                    body = chunk[2:stop_bel]
                    self.buffer = chunk[stop_bel + 1:]
                else:
                    body = chunk[2:stop_st]
                    self.buffer = chunk[stop_st + 2:]
                self._handle_osc(body)
                continue
            if kind == b"P":
                stop = chunk.find(ST)
                if stop < 0:
                    return
                self.buffer = chunk[stop + 2:]
                continue
            if kind == b"[":
                csi = re.match(rb"\x1b\[[0-?]*[ -/]*[@-~]", chunk)
                if not csi:
                    return
                code = csi.group()
                self.buffer = chunk[len(code):]
                if code == BEGIN_SYNC:
                    assert self.active_frame is None, "nested CSI ?2026h"
                    self.active_frame = {
                        "began": now(),
                        "bytes": 0,
                        "new_pixels": 0,
                        "reused_pixels": 0,
                        "uploads": 0,
                        "patches": 0,
                        "patch_rects": [],
                        "compressed": 0,
                        "raw_shm": 0,
                        "headers": [],
                        "ack": None,
                    }
                elif code == END_SYNC:
                    self._complete_frame()
                elif code == b"\x1b[?996n":
                    mode = b"2" if self.colors == DAY_PALETTE else b"1"
                    self.write(b"\x1b[?997;" + mode + b"n")
                elif code == b"\x1b[14t":
                    self.write(f"\x1b[4;{self.dims[3]};{self.dims[2]}t".encode("ascii"))
                elif code == b"\x1b[16t":
                    cw = max(1, self.dims[2] // self.dims[0])
                    ch = max(1, self.dims[3] // self.dims[1])
                    self.write(f"\x1b[6;{ch};{cw}t".encode("ascii"))
                elif code.endswith(b"H"):
                    row, _, col = code[2:-1].partition(b";")
                    self.cursor_row = int(row or b"1") - 1
                    self.cursor_col = int(col or b"1") - 1
                continue
            # Single 2-byte escape
            self.buffer = chunk[2:]

    def step(self, until: float) -> None:
        while self.pending_acks and now() >= self.pending_acks[0][0]:
            self.write(self.pending_acks.pop(0)[1])
        deadline = min(until, self.pending_acks[0][0]) if self.pending_acks else until
        wait = max(0.0, deadline - now())
        if select.select([self.master], [], [], wait)[0]:
            try:
                data = os.read(self.master, 65536)
            except OSError as exc:
                if exc.errno != errno.EIO:
                    raise
                data = b""
            if data:
                self._receive(data)
            else:
                self.eof = True

    def wait(self, predicate, timeout: float = 6.0, label: str = "condition") -> None:
        end = now() + timeout
        while not predicate():
            if self.eof:
                raise AssertionError(
                    f"PTY closed unexpectedly while waiting for {label} "
                    f"(frames={len(self.frames)}, probes={self.probes}, "
                    f"status={self.status_updates}, text={self.text[-300:]!r})"
                )
            if now() >= end:
                extra = ""
                try:
                    st, scr = self.api.get_json("/api/screen", timeout=1.0)
                    if st == 200 and isinstance(scr, dict):
                        labels = [n.get("name") or n.get("value") for n in scr.get("nodes", []) if n.get("name") or n.get("value")]
                        extra = f", page={scr.get('page')!r}, labels={labels[-12:]}"
                except Exception:
                    pass
                raise AssertionError(
                    f"Timed out after {timeout:.1f}s waiting for {label} "
                    f"(frames={len(self.frames)}, probes={self.probes}, "
                    f"patch_probe={self.patch_probe_seen}, status={self.status_updates}{extra})"
                )
            self.step(min(end, now() + 0.05))

    def pump(self, duration: float) -> None:
        end = now() + duration
        while now() < end:
            if self.eof:
                raise AssertionError("PTY closed unexpectedly during pump")
            self.step(min(end, now() + 0.01))

    def settle(self, duration: float = 0.15) -> None:
        end = now() + duration
        hard = end + 3.0
        while now() < end or self.active_frame is not None or self.pending_acks:
            if self.eof:
                raise AssertionError("PTY closed unexpectedly during settle")
            assert now() < hard, "timed out settling in-flight frame/ACKs"
            self.step(max(end, now() + 0.005))


# --- Pixel & Scene inspection helpers ---

def region_color_stats(
    rgb: bytes,
    width: int,
    height: int,
    rect: tuple[int, int, int, int],
    step: int = 4,
) -> dict[str, float]:
    """Compute average R/G/B and distinct sampled colors inside a pixel rectangle."""
    x0, y0, rw, rh = rect
    x1 = max(x0 + 1, min(width, x0 + rw))
    y1 = max(y0 + 1, min(height, y0 + rh))
    x0 = max(0, min(width - 1, x0))
    y0 = max(0, min(height - 1, y0))
    sr = sg = sb = count = 0
    colors: set[tuple[int, int, int]] = set()
    for y in range(y0, y1, step):
        row_off = y * width * 3
        for x in range(x0, x1, step):
            off = row_off + x * 3
            r, g, b = rgb[off], rgb[off + 1], rgb[off + 2]
            sr += r
            sg += g
            sb += b
            count += 1
            colors.add((r >> 4, g >> 4, b >> 4))
    assert count > 0, f"empty sample rect {rect} inside {width}x{height}"
    return {
        "r": sr / count,
        "g": sg / count,
        "b": sb / count,
        "buckets": float(len(colors)),
        "samples": float(count),
    }


def node_label(node: dict) -> str:
    return str(node.get("name") or node.get("value") or "")


def screen_texts(screen: dict) -> list[str]:
    out = []
    for n in screen.get("nodes", []):
        text = node_label(n)
        if text:
            out.append(text)
    return out


def assert_no_bad_stage(screen: dict, context: str) -> None:
    joined = "\n".join(screen_texts(screen))
    for bad in BAD_STAGE_STRINGS:
        assert bad not in joined, f"{context}: forbidden error text {bad!r} appeared on screen"


def find_node(screen: dict, predicate) -> dict | None:
    for n in screen.get("nodes", []):
        if predicate(n):
            return n
    return None


def find_video_box(screen: dict, dims: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    """Locate the video frame node in /api/screen, falling back to the center stage."""
    node = find_node(
        screen,
        lambda n: "Press any frame to say what should change" in node_label(n)
        and n.get("w", 0) >= 80
        and n.get("h", 0) >= 80,
    )
    if node is not None:
        return (int(node["x"]), int(node["y"]), int(node["w"]), int(node["h"]))
    w, h = dims[2], dims[3]
    return (w // 4, h // 4, w // 2, h // 2)


def count_open_fds(pid: int) -> int | None:
    proc_fd = Path(f"/proc/{pid}/fd")
    if proc_fd.is_dir():
        try:
            return len(list(proc_fd.iterdir()))
        except OSError:
            return None
    lsof = shutil.which("lsof") or ("/usr/sbin/lsof" if Path("/usr/sbin/lsof").exists() else None)
    if lsof:
        try:
            res = subprocess.run([lsof, "-p", str(pid)], capture_output=True, text=True, timeout=10)
            if res.returncode == 0:
                return max(0, len(res.stdout.splitlines()) - 1)
        except OSError:
            return None
    return None


def find_lingering_video_children(studio_pid: int, project: Path) -> list[str]:
    """Return any lingering ffmpeg/ffprobe or process-group children tied to studio_pid or project."""
    leaks: list[str] = []
    proj_str = str(project.resolve())
    proj_raw = str(project)
    my_pid = os.getpid()

    # 1. Process-group liveness check (works everywhere including restricted macOS sandboxes).
    try:
        os.killpg(studio_pid, 0)
        leaks.append(f"process group {studio_pid} still has live member(s) after quit")
    except ProcessLookupError:
        pass
    except PermissionError:
        leaks.append(f"process group {studio_pid} still exists (EPERM)")

    # 2. Linux /proc scan (no external binary required; catches reparented/detached ffmpeg children).
    proc_root = Path("/proc")
    if sys.platform.startswith("linux") and proc_root.is_dir():
        for entry in proc_root.iterdir():
            if not entry.name.isdigit():
                continue
            pid = int(entry.name)
            if pid == my_pid:
                continue
            try:
                cmdline = (entry / "cmdline").read_bytes().replace(b"\x00", b" ").decode("utf-8", "replace").strip()
                stat = (entry / "stat").read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            rparen = stat.rfind(")")
            if rparen < 0:
                continue
            comm = stat[stat.find("(") + 1:rparen]
            fields = stat[rparen + 2:].split()
            ppid = int(fields[1]) if len(fields) > 1 else -1
            pgid = int(fields[2]) if len(fields) > 2 else -1
            lower = f"{comm} {cmdline}".lower()
            is_ff = "ffmpeg" in lower or "ffprobe" in lower
            if is_ff and (pgid == studio_pid or ppid == studio_pid or proj_str in cmdline or proj_raw in cmdline):
                leaks.append(f"pid={pid} ppid={ppid} pgid={pgid} {comm} {cmdline}")
        return leaks

    # 3. macOS/BSD ps scan when permitted by the host environment.
    try:
        res = subprocess.run(
            ["ps", "-axo", "pid=,ppid=,pgid=,comm=,args="],
            capture_output=True,
            text=True,
            timeout=10,
            check=True,
        )
    except OSError:
        return leaks

    for line in res.stdout.splitlines():
        parts = line.strip().split(None, 4)
        if len(parts) < 5:
            continue
        pid_s, ppid_s, pgid_s, comm, args = parts
        try:
            pid = int(pid_s)
            ppid = int(ppid_s)
            pgid = int(pgid_s)
        except ValueError:
            continue
        if pid == my_pid:
            continue
        lower = f"{comm} {args}".lower()
        is_ff = "ffmpeg" in lower or "ffprobe" in lower
        in_group = pgid == studio_pid or ppid == studio_pid
        uses_project = proj_str in args or proj_raw in args
        if is_ff and (in_group or uses_project):
            leaks.append(line.strip())
    return leaks


def check_no_leaked_shm(studio_pid: int) -> None:
    leftover_tmp = list(Path("/tmp").glob(f"tty-graphics-protocol-mktg-{studio_pid}-*"))
    assert not leftover_tmp, f"leaked Kitty temp files: {leftover_tmp}"
    if sys.platform.startswith("linux") and Path("/dev/shm").is_dir():
        leftover_shm = list(Path("/dev/shm").glob(f"mktg-rx-{studio_pid}-*"))
        assert not leftover_shm, f"leaked Linux /dev/shm files: {leftover_shm}"


# --- Test Suites 1..6 ---

def test_1_cmo_pipeline(
    binary: Path,
    fx: Fixtures,
    medium: str,
    rtt: int,
    output: Path | None,
) -> dict[str, object]:
    """Test 1: Generated-video CMO pipeline (mktg show, /api/made filtering, post staging)."""
    with RexTerminal(binary, fx.project, fx.home, SINGLE_COL, page="/", medium=medium, rtt_ms=rtt) as t:
        t.wait(lambda: len(t.frames) >= 1, timeout=9.0, label="Test 1 initial frame")
        t.api.wait_ready(timeout=8.0)
        t.settle(0.25)

        # Take CMO role so agent actions are authorized.
        take_res = t.cli("cmo", "take", "--as", "codex", "--json")
        assert isinstance(take_res, dict) and "error" not in take_res, f"cmo take failed: {take_res}"

        # Run `mktg show marketing/video/launch-clip/final.mp4 --as codex --json`
        show_res = t.cli("show", "marketing/video/launch-clip/final.mp4", "--as", "codex", "--json")
        assert isinstance(show_res, dict), show_res
        assert show_res.get("shown") is True, f"mktg show did not open in Studio: {show_res}"
        assert show_res.get("path") == "marketing/video/launch-clip/final.mp4", show_res
        made_id = str(show_res["id"])
        assert made_id and show_res.get("at") == f"/made/{made_id}", show_res

        # Verify GET /api/made surfaces final.mp4 and filters out scratch out/raw.mp4
        status, made_list = t.api.get_json("/api/made")
        assert status == 200, f"GET /api/made returned HTTP {status}"
        assert isinstance(made_list, dict) and isinstance(made_list.get("made"), list), made_list
        by_path = {item["path"]: item for item in made_list["made"]}

        assert "marketing/video/launch-clip/final.mp4" in by_path, (
            f"final.mp4 missing from GET /api/made: {list(by_path)}"
        )
        assert by_path["marketing/video/launch-clip/final.mp4"]["kind"] == "video"
        assert by_path["marketing/video/launch-clip/final.mp4"]["id"] == made_id

        assert "marketing/video/launch-clip/out/raw.mp4" not in by_path, (
            f"scratch out/raw.mp4 leaked into GET /api/made: {list(by_path)}"
        )
        assert "marketing/video/portrait-reel/reel.mp4" in by_path, (
            f"portrait reel.mp4 missing from GET /api/made: {list(by_path)}"
        )
        portrait_id = str(by_path["marketing/video/portrait-reel/reel.mp4"]["id"])

        webm_id = None
        if fx.webm_clip is not None:
            assert "marketing/video/webm-clip/clip.webm" in by_path, (
                f"webm clip missing from GET /api/made: {list(by_path)}"
            )
            webm_id = str(by_path["marketing/video/webm-clip/clip.webm"]["id"])

        # Verify media serving endpoint does not 503 and supports Range bytes
        media_url = "/api/cmo/content/media?path=" + urllib.parse.quote("marketing/video/launch-clip/final.mp4")
        m_status, m_bytes, _ = t.api.request("GET", media_url, extra_headers={"Range": "bytes=0-1023"})
        assert m_status in (200, 206) and len(m_bytes) > 0, f"media endpoint failed: HTTP {m_status}"

        # Stage a video post via Studio HTTP API (post.create + post.ready)
        due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(timespec="seconds").replace("+00:00", "Z")
        c_status, created = t.api.post_json(
            "/api/actions/post.create",
            {
                "agent": "codex",
                "title": "Launch clip preview",
                "why": "Automated smoke test video post for Review Stage playback.",
                "dueAt": due,
                "versions": [
                    {"platform": "youtube", "text": "Harbor Coffee roast launch clip."},
                    {"platform": "instagram", "text": "Harbor Coffee roast launch clip."},
                ],
                "media": [
                    {
                        "path": "marketing/video/launch-clip/final.mp4",
                        "kind": "video",
                        "alt": "Launch clip",
                    }
                ],
            },
        )
        assert c_status in (200, 201) and isinstance(created, dict) and "id" in created, (
            f"post.create failed: HTTP {c_status} {created}"
        )
        post_id = int(created["id"])

        r_status, ready = t.api.post_json(
            "/api/actions/post.ready",
            {
                "agent": "codex",
                "id": post_id,
                "message": "Video cut is ready for review.",
            },
        )
        assert r_status == 200 and isinstance(ready, dict) and ready.get("status") == "needs_you", (
            f"post.ready failed: HTTP {r_status} {ready}"
        )

        # Verify GET /api/posts/<id> retains the video attachment
        p_status, fetched = t.api.get_json(f"/api/posts/{post_id}")
        assert p_status == 200 and isinstance(fetched, dict)
        assert fetched.get("status") == "needs_you"
        media_list = fetched.get("media") or []
        assert len(media_list) == 1 and media_list[0]["path"] == "marketing/video/launch-clip/final.mp4"
        assert media_list[0]["kind"] == "video"

        if output is not None:
            t.settle(0.2)
            t.snapshot(output / "test1-shown.png")

    print(
        f"PASS Test 1 (CMO pipeline): made_id={made_id}, portrait_id={portrait_id}, "
        f"post_id={post_id}, scratch out/raw.mp4 filtered, webm={fx.webm_codec or 'skipped'}",
        flush=True,
    )
    return {
        "made_id": made_id,
        "portrait_id": portrait_id,
        "webm_id": webm_id,
        "post_id": post_id,
    }


def test_2_made_inline_playback(
    binary: Path,
    fx: Fixtures,
    made_id: str,
    medium: str,
    rtt: int,
    output: Path | None,
) -> dict[str, object]:
    """Test 2: Full-pixel Rex a=f probe + Made for you inline video playback."""
    with RexTerminal(
        binary,
        fx.project,
        fx.home,
        SINGLE_COL,
        page=f"/made/{made_id}",
        medium=medium,
        rtt_ms=rtt,
    ) as t:
        t.wait(lambda: len(t.frames) >= 1, timeout=9.0, label="Test 2 first frame")
        t.api.wait_ready(timeout=8.0)
        # Wait until Studio finishes loading /made/<id> and renders video controls.
        t.wait(
            lambda: t.patch_probe_seen
            and (scr := t.try_screen()) is not None
            and any(
                node_label(n) in ("Play video", "Pause video", "Seek video timeline")
                for n in scr.get("nodes", [])
            ),
            timeout=6.0,
            label="Test 2 a=f probe + Made video player controls",
        )
        t.settle(0.35)

        screen = t.screen()
        assert screen.get("page") == f"/made/{made_id}", f"unexpected page: {screen.get('page')}"
        assert_no_bad_stage(screen, "Test 2 before play")
        assert t.patch_probe_seen, "startup Kitty a=f,r=1,X=1 probe (i=7098) was not emitted"

        video_rect = find_video_box(screen, SINGLE_COL)
        start_idx = len(t.frames)
        t_play_start = now()

        # Press Space to start playback; send ZERO mouse wiggles afterwards.
        t.write(csi_u(" "))
        t.wait(
            lambda: len({f.frame_hash for f in t.frames[start_idx:]}) >= 3,
            timeout=2.0,
            label="live video frames within 2s without mouse wiggles",
        )
        # Keep pumping briefly without any input to gather accurate cadence telemetry.
        t.pump(0.45)
        t.settle(0.15)
        elapsed = now() - t_play_start

        live_frames = t.frames[start_idx:]
        distinct_hashes = {f.frame_hash for f in live_frames}
        assert len(distinct_hashes) >= 3, (
            f"expected >= 3 distinct video frames within 2s, got {len(distinct_hashes)} "
            f"(total frames={len(live_frames)})"
        )

        # Inspect Kitty graphics headers: verify a=f,r=1,X=1 in-place rect patches (or bounded dirty rects)
        viewport_px = SINGLE_COL[2] * SINGLE_COL[3]
        patch_frames = [f for f in live_frames if f.patches > 0]
        bounded_frames = [f for f in live_frames if 0 < f.new_pixels < viewport_px]
        assert patch_frames or bounded_frames, (
            "expected a=f,r=1,X=1 in-place patches or bounded dirty rects during playback"
        )
        assert len(patch_frames) >= 1, (
            f"a=f probe succeeded (i=7098) but zero a=f,r=1,X=1 patches were emitted "
            f"(frames={len(live_frames)}, ops={[h.get('a') for f in live_frames for h in f.headers[:2]]})"
        )
        for pf in patch_frames:
            for hdr in pf.headers:
                if hdr.get("a") == "f":
                    assert hdr.get("r") == "1" and hdr.get("X") == "1" and hdr.get("f") == "24", hdr
            assert all(dw * dh < viewport_px for _, _, dw, dh in pf.patch_rects), (
                f"a=f patch was not bounded below full viewport: {pf.patch_rects}"
            )

        # Verify actual decoded RED v1 pixels rendered (not blank grey stage)
        rgb = t.snapshot(output / "test2-made-playing.png" if output else None)
        stats = region_color_stats(rgb, SINGLE_COL[2], SINGLE_COL[3], video_rect)
        assert stats["buckets"] >= 4, f"video stage looks blank/uniform: {stats}"
        assert stats["r"] > stats["b"] + 25.0, (
            f"expected vivid red v1 video pixels in Made stage {video_rect}, got RGB={stats}"
        )

        # Verify no 503 / litehtml error surfaced while playing
        after_screen = t.screen()
        assert_no_bad_stage(after_screen, "Test 2 while playing")

        avg_bytes = sum(f.bytes for f in live_frames) / max(1, len(live_frames))
        intervals_ms = [
            (live_frames[i].end - live_frames[i - 1].end) * 1000.0
            for i in range(1, len(live_frames))
        ]
        avg_interval_ms = sum(intervals_ms) / len(intervals_ms) if intervals_ms else 0.0
        raw_shm_frames = sum(1 for f in live_frames if f.raw_shm > 0)

        # Pause cleanly before exit
        t.write(csi_u(" "))
        t.settle(0.15)

    metrics = {
        "total_frames": len(live_frames),
        "distinct_frames": len(distinct_hashes),
        "patch_frames": len(patch_frames),
        "raw_shm_frames": raw_shm_frames,
        "avg_payload_bytes": round(avg_bytes, 1),
        "avg_interval_ms": round(avg_interval_ms, 1),
        "elapsed_s": round(elapsed, 2),
    }
    print(
        f"PASS Test 2 (Rex a=f + Made inline play): {metrics['distinct_frames']} distinct frames "
        f"({metrics['patch_frames']} a=f,r=1,X=1 patches, {metrics['raw_shm_frames']} raw-shm), "
        f"avg {metrics['avg_payload_bytes']:.0f} B/frame, {metrics['avg_interval_ms']:.1f} ms interval",
        flush=True,
    )
    return metrics


def test_3_review_stage_and_markup(
    binary: Path,
    fx: Fixtures,
    post_id: int,
    medium: str,
    rtt: int,
    output: Path | None,
) -> dict[str, object]:
    """Test 3: Review Stage Play click, Space, frame-step '.', ']' / speed, Pause, and [at M:SS.t] markup."""
    with RexTerminal(
        binary,
        fx.project,
        fx.home,
        DESKTOP,
        page="/review",
        medium=medium,
        rtt_ms=rtt,
    ) as t:
        t.wait(lambda: len(t.frames) >= 1, timeout=9.0, label="Test 3 Review first frame")
        t.api.wait_ready(timeout=8.0)
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and scr.get("page") == "/review"
            and find_node(scr, lambda n: node_label(n) == "Play video") is not None,
            timeout=6.0,
            label="Test 3 Review video card with Play button",
        )
        t.settle(0.3)

        screen = t.screen()
        assert_no_bad_stage(screen, "Test 3 Review initial")
        play_btn = find_node(screen, lambda n: node_label(n) == "Play video")
        assert play_btn is not None, "Play video button missing on Review Stage"

        # 1. Click Play directly on the Review Stage card (must NOT be swallowed by markup overlay!)
        play_x, play_y = node_center(play_btn, 1)
        before_click = len(t.frames)
        t.write(sgr_click(play_x, play_y))
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and find_node(scr, lambda n: node_label(n) == "Pause video") is not None,
            timeout=3.0,
            label="Test 3 Review Play click accepted (Pause video visible)",
        )
        t.wait(
            lambda: len({f.frame_hash for f in t.frames[before_click:]}) >= 3,
            timeout=2.5,
            label="Test 3 Review live video frames after Play click",
        )
        t.pump(0.45)
        review_play_frames = t.frames[before_click:]
        review_patches = sum(1 for f in review_play_frames if f.patches > 0)

        # 2. Space toggles pause on Review Stage
        t.write(csi_u(" "))
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and find_node(scr, lambda n: node_label(n) == "Play video") is not None,
            timeout=2.5,
            label="Test 3 Space pauses Review video",
        )
        t.settle(0.15)

        # 3. Space resumes, then '.' single-frame step auto-pauses cleanly
        t.write(csi_u(" "))
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and find_node(scr, lambda n: node_label(n) == "Pause video") is not None,
            timeout=2.5,
            label="Test 3 Space resumes Review video",
        )
        t.pump(0.35)
        t.write(csi_u("."))
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and find_node(scr, lambda n: node_label(n) == "Play video") is not None,
            timeout=2.5,
            label="Test 3 '.' frame-step auto-pauses Review video",
        )
        t.settle(0.15)

        # 4. Send ']' key (seek / speed shortcut) and verify speed pill cycles cleanly on click too
        t.write(csi_u("]"))
        t.settle(0.25)
        screen_after_rbracket = t.screen()
        assert screen_after_rbracket.get("page") == "/review", "']' navigated away from /review"

        rate_node = find_node(
            screen_after_rbracket,
            lambda n: node_label(n).startswith("Playback speed "),
        )
        speed_after = node_label(rate_node) if rate_node else None
        if rate_node is not None and speed_after == "Playback speed 1x":
            rx, ry = node_center(rate_node, 1)
            t.write(sgr_click(rx, ry))
            t.wait(
                lambda: (scr := t.try_screen()) is not None
                and (rn := find_node(scr, lambda n: node_label(n).startswith("Playback speed ")))
                is not None
                and node_label(rn) != "Playback speed 1x",
                timeout=2.5,
                label="Test 3 Playback speed pill cycles beyond 1x",
            )
            rate_node = find_node(t.screen(), lambda n: node_label(n).startswith("Playback speed "))
            speed_after = node_label(rate_node) if rate_node else None

        # Ensure paused state before markup check
        if find_node(t.screen(), lambda n: node_label(n) == "Pause video") is not None:
            t.write(csi_u(" "))
            t.wait(
                lambda: (scr := t.try_screen()) is not None
                and find_node(scr, lambda n: node_label(n) == "Play video") is not None,
                timeout=2.5,
                label="Test 3 final pause on Review",
            )

        # 5. Pin markup on video frame -> verify [Stage markup ... [at M:SS.t]] in DOM & API
        t.write(csi_u("p"))
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and (pin_tool := find_node(scr, lambda n: node_label(n).startswith("Pin tool")))
            is not None
            and pin_tool.get("is_chosen") is True,
            timeout=2.5,
            label="Test 3 Pin tool active",
        )
        pin_screen = t.screen()
        # Click inside the upper-middle of the active video area (well above the bottom transport bar).
        play_overlay = find_node(pin_screen, lambda n: node_label(n) == "Play video" and n.get("h", 0) >= 80)
        if play_overlay is not None:
            pin_x = round(play_overlay["x"] + play_overlay["w"] * 0.45)
            pin_y = round(play_overlay["y"] + play_overlay["h"] * 0.38)
        else:
            pin_x, pin_y = 760, 360
        t.write(sgr_click(pin_x, pin_y))

        at_pattern = re.compile(r"\[Stage markup on .*: Pin 1 at \(\d+%, \d+%\) \[at \d+:\d{2}\.\d\]\]")
        markup_text: list[str] = []

        def has_timed_markup() -> bool:
            scr = t.try_screen()
            if scr is None:
                return False
            for txt in screen_texts(scr):
                if at_pattern.search(txt):
                    markup_text[:] = [txt]
                    return True
            return False

        t.wait(has_timed_markup, timeout=3.0, label="Test 3 Review [at M:SS.t] markup summary in DOM")

        if output is not None:
            t.settle(0.15)
            t.snapshot(output / "test3-review-markup.png")

        # Submit the timed markup through the Review composer and confirm persistence in Studio API.
        composer = find_node(
            t.screen(),
            lambda n: n.get("role") == "field" and "feedback" in node_label(n).lower(),
        )
        assert composer is not None, "Review feedback composer field not found"
        cx, cy = node_center(composer, 1)
        t.write(sgr_click(cx, cy))
        t.settle(0.15)
        t.write(b"\x1b[200~Trim opening cut here\x1b[201~")
        t.settle(0.15)
        t.write(csi_u(13))

        # Verify Review API persisted the [at M:SS.t] feedback on the post event log.
        persisted_match: list[str] = []
        last_api_check = [0.0]

        def api_has_timed_reply() -> bool:
            if now() - last_api_check[0] < 0.08:
                return False
            last_api_check[0] = now()
            st, post = t.api.get_json(f"/api/posts/{post_id}")
            if st != 200 or not isinstance(post, dict):
                return False
            for ev in post.get("events", []):
                body = str(ev.get("text") or "")
                if "Trim opening cut here" in body and at_pattern.search(body):
                    persisted_match[:] = [body]
                    return True
            return False

        t.wait(api_has_timed_reply, timeout=5.0, label="Test 3 Review API persisted [at M:SS.t] feedback")

    print(
        f"PASS Test 3 (Review Stage + [at M:SS.t]): play click accepted, {len(review_play_frames)} frames "
        f"({review_patches} a=f patches), speed={speed_after}, markup={markup_text[0]}",
        flush=True,
    )
    return {
        "review_frames": len(review_play_frames),
        "review_patches": review_patches,
        "speed_after": speed_after,
        "markup": markup_text[0],
    }


def test_4_portrait_and_webm(
    binary: Path,
    fx: Fixtures,
    portrait_id: str,
    webm_id: str | None,
    medium: str,
    rtt: int,
    output: Path | None,
) -> dict[str, object]:
    """Test 4: 9:16 rotated portrait MP4 (and optional WebM) decodes & plays cleanly."""
    with RexTerminal(
        binary,
        fx.project,
        fx.home,
        DESKTOP,
        page=f"/made/{portrait_id}",
        medium=medium,
        rtt_ms=rtt,
    ) as t:
        t.wait(lambda: len(t.frames) >= 1, timeout=9.0, label="Test 4 portrait first frame")
        t.api.wait_ready(timeout=8.0)
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and any(
                node_label(n) in ("Play video", "Pause video", "Seek video timeline")
                for n in scr.get("nodes", [])
            ),
            timeout=6.0,
            label="Test 4 portrait video controls",
        )
        t.settle(0.35)

        start_idx = len(t.frames)
        t.write(csi_u(" "))
        t.wait(
            lambda: len({f.frame_hash for f in t.frames[start_idx:]}) >= 3,
            timeout=3.0,
            label="Test 4 portrait live video frames",
        )
        t.pump(0.35)
        t.settle(0.15)

        screen = t.screen()
        assert_no_bad_stage(screen, "Test 4 portrait playback")
        vrect = find_video_box(screen, DESKTOP)
        # Verify 9:16 portrait rotation metadata produced a vertical frame (height > width)
        assert vrect[3] > vrect[2], (
            f"expected 9:16 portrait video box to be taller than wide (h > w), got {vrect}"
        )

        rgb = t.snapshot(output / "test4-portrait.png" if output else None)
        stats = region_color_stats(rgb, DESKTOP[2], DESKTOP[3], vrect)
        assert stats["buckets"] >= 4, f"portrait stage looks blank/uniform: {stats}"
        assert stats["g"] > stats["r"] + 20.0 and stats["g"] > stats["b"] + 20.0, (
            f"expected vivid green portrait pixels in {vrect}, got RGB={stats}"
        )
        portrait_frames = len({f.frame_hash for f in t.frames[start_idx:]})
        portrait_patches = sum(1 for f in t.frames[start_idx:] if f.patches > 0)

    webm_frames = 0
    if webm_id is not None:
        with RexTerminal(
            binary,
            fx.project,
            fx.home,
            SINGLE_COL,
            page=f"/made/{webm_id}",
            medium=medium,
            rtt_ms=rtt,
        ) as tw:
            tw.wait(lambda: len(tw.frames) >= 1, timeout=9.0, label="Test 4 WebM first frame")
            tw.api.wait_ready(timeout=8.0)
            tw.wait(
                lambda: (scr := tw.try_screen()) is not None
                and any(
                    node_label(n) in ("Play video", "Pause video", "Seek video timeline")
                    for n in scr.get("nodes", [])
                ),
                timeout=6.0,
                label="Test 4 WebM controls",
            )
            tw.settle(0.3)
            w_start = len(tw.frames)
            tw.write(csi_u(" "))
            tw.wait(
                lambda: len({f.frame_hash for f in tw.frames[w_start:]}) >= 2,
                timeout=3.5,
                label="Test 4 WebM live frames",
            )
            tw.settle(0.15)
            assert_no_bad_stage(tw.screen(), "Test 4 WebM playback")
            webm_frames = len({f.frame_hash for f in tw.frames[w_start:]})
            if output is not None:
                tw.snapshot(output / "test4-webm.png")

    print(
        f"PASS Test 4 (9:16 portrait + WebM): portrait box {vrect[2]}x{vrect[3]} (vertical), "
        f"{portrait_frames} distinct frames ({portrait_patches} a=f patches), "
        f"webm={f'{webm_frames} frames ({fx.webm_codec})' if webm_id else 'skipped'}",
        flush=True,
    )
    return {
        "portrait_box": list(vrect),
        "portrait_frames": portrait_frames,
        "portrait_patches": portrait_patches,
        "webm_frames": webm_frames,
    }


def test_5_and_6_hot_reload_and_teardown(
    binary: Path,
    fx: Fixtures,
    made_id: str,
    medium: str,
    rtt: int,
    output: Path | None,
) -> dict[str, object]:
    """Test 5 (CMO v2 hot-reload via SSE + /api/made + live pixels) and Test 6 (clean quit teardown)."""
    t = RexTerminal(
        binary,
        fx.project,
        fx.home,
        SINGLE_COL,
        page=f"/made/{made_id}",
        medium=medium,
        rtt_ms=rtt,
        quit_key=csi_u("q"),
    )
    sse: SSEWatcher | None = None
    try:
      with t:
        t.wait(lambda: len(t.frames) >= 1, timeout=9.0, label="Test 5 initial frame")
        t.api.wait_ready(timeout=8.0)
        t.wait(
            lambda: (scr := t.try_screen()) is not None
            and any(
                node_label(n) in ("Play video", "Pause video", "Seek video timeline")
                for n in scr.get("nodes", [])
            ),
            timeout=6.0,
            label="Test 5 Made video controls",
        )
        t.settle(0.3)

        # Record v1 /api/made revision & attach live SSE watcher
        st1, v1_info = t.api.get_json(f"/api/made/{made_id}")
        assert st1 == 200 and isinstance(v1_info, dict), f"GET /api/made/{made_id} failed: HTTP {st1}"
        v1_version = str(v1_info["version"])
        v1_bytes = int(v1_info["bytes"])

        sse = SSEWatcher(t.port, t.token)
        sse.start()

        # Start playing v1 and verify RED dominant pixels (and let server.made.follow latch v1 marks)
        video_rect = find_video_box(t.screen(), SINGLE_COL)
        t.write(csi_u(" "))
        t.wait(
            lambda: region_color_stats(t.snapshot(), SINGLE_COL[2], SINGLE_COL[3], video_rect)["r"]
            > region_color_stats(t.snapshot(), SINGLE_COL[2], SINGLE_COL[3], video_rect)["b"] + 25.0
            if t.active_frame is None and t.frames
            else False,
            timeout=3.0,
            label="Test 5 v1 red frames visible",
        )
        t.pump(0.45)
        fds_before = count_open_fds(t.pid)

        # Atomically replace marketing/video/launch-clip/final.mp4 with vivid BLUE v2 MP4
        v2_swap_frame_idx = len(t.frames)
        tmp_replace = fx.final_mp4.parent / ".tmp-v2-swap.mp4"
        shutil.copyfile(fx.v2_staged_mp4, tmp_replace)
        # Ensure mtime strictly advances even on coarse-grained filesystems.
        future_ts = max(fx.final_mp4.stat().st_mtime, datetime.now(timezone.utc).timestamp()) + 2.0
        os.utime(tmp_replace, (future_ts, future_ts))
        os.replace(tmp_replace, fx.final_mp4)
        v2_expected_bytes = fx.final_mp4.stat().st_size

        # 1. Verify live SSE emits made-changed
        def got_made_changed_sse() -> bool:
            assert sse is not None
            for ev in sse.snapshot():
                if ev.get("type") == "made-changed":
                    payload = ev.get("payload") or {}
                    if payload.get("id") in (made_id, None):
                        return True
            return False

        t.wait(got_made_changed_sse, timeout=6.0, label="Test 5 SSE made-changed event")

        # 2. Verify GET /api/made/<id> updated to v2 revision
        v2_info_box: list[dict] = []
        last_made_check = [0.0]

        def api_updated_to_v2() -> bool:
            if now() - last_made_check[0] < 0.08:
                return False
            last_made_check[0] = now()
            st2, info2 = t.api.get_json(f"/api/made/{made_id}")
            if st2 == 200 and isinstance(info2, dict) and str(info2.get("version")) != v1_version:
                v2_info_box[:] = [info2]
                return True
            return False

        t.wait(api_updated_to_v2, timeout=5.0, label="Test 5 /api/made/<id> new version")
        v2_version = str(v2_info_box[0]["version"])
        assert int(v2_info_box[0]["bytes"]) == v2_expected_bytes, (
            f"v2 bytes mismatch: {v2_info_box[0]['bytes']} != {v2_expected_bytes}"
        )

        # 3. Verify live Rex frames switch from RED v1 to BLUE v2 without hanging
        def v2_blue_rendered() -> bool:
            if t.active_frame is not None or len(t.frames) <= v2_swap_frame_idx:
                return False
            st = region_color_stats(t.snapshot(), SINGLE_COL[2], SINGLE_COL[3], video_rect)
            return st["b"] > st["r"] + 25.0 and st["buckets"] >= 4

        t.wait(v2_blue_rendered, timeout=6.0, label="Test 5 v2 blue video frames rendering live")
        blue_started_idx = max(v2_swap_frame_idx, len(t.frames) - 1)
        t.pump(0.45)
        t.settle(0.15)
        v2_distinct = len({f.frame_hash for f in t.frames[blue_started_idx:]})
        assert v2_distinct >= 2, f"expected live v2 frames advancing after hot-reload, got {v2_distinct}"
        assert_no_bad_stage(t.screen(), "Test 5 after v2 hot-reload")

        if output is not None:
            t.snapshot(output / "test5-v2-hot-reload.png")

        # Verify server responsiveness and bounded file descriptors (no fd leak)
        h_status, _ = t.api.get_json("/api/health")
        assert h_status == 200
        fds_after = count_open_fds(t.pid)
        fd_delta = None
        if fds_before is not None and fds_after is not None:
            fd_delta = fds_after - fds_before
            assert fd_delta <= 32, f"suspected fd leak during hot-reload: before={fds_before} after={fds_after}"

        sse.close()
        sse = None

        # Test 6: Quit cleanly with 'q' while video is actively playing; verify exit 0 & zero lingering ffmpeg!
        studio_pid = t.pid
        rc = t.quit_and_wait(key=csi_u("q"), timeout=6.0)
        assert rc == 0, f"Test 6: expected exit code 0 on 'q' quit, got {rc}"
        assert b"\x1b[?1049l" in t.raw, "Test 6: missing alt-screen restore on quit"
        assert t.status_updates and t.status_updates[-1] == "clear", (
            f"Test 6: OSC 7501 status not cleared on quit: {t.status_updates}"
        )
        assert t.final_attrs == t.saved_attrs, "Test 6: termios not restored on quit"
        assert not t.images and not t.placement, "Test 6: Kitty images not retired on quit"
    finally:
        if sse is not None:
            sse.close()

    # Give OS a tiny window to reap any child process exits, then assert ZERO lingering ffmpeg/ffprobe
    sleep(0.15)
    leaks = find_lingering_video_children(studio_pid, fx.project)
    assert not leaks, f"Test 6: lingering ffmpeg/ffprobe child process(es) after quit:\n" + "\n".join(leaks)
    check_no_leaked_shm(studio_pid)

    print(
        f"PASS Test 5 (CMO v2 hot-reload): version {v1_version[:8]}->{v2_version[:8]} "
        f"({v1_bytes}->{v2_expected_bytes} B), SSE made-changed received, "
        f"{v2_distinct} live v2 blue frames, fd_delta={fd_delta}",
        flush=True,
    )
    print(
        f"PASS Test 6 (Clean teardown): quit 'q' while playing exited 0, "
        f"0 lingering ffmpeg/ffprobe children, 0 leaked SHM/temp files",
        flush=True,
    )
    return {
        "v1_version": v1_version,
        "v2_version": v2_version,
        "v2_distinct_frames": v2_distinct,
        "fd_delta": fd_delta,
        "exit_code": rc,
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Offline end-to-end smoke harness for Marketing Studio video generation, "
            "CMO surfacing, and full-pixel Rex video playback on macOS and Linux."
        ),
    )
    parser.add_argument(
        "--binary",
        type=Path,
        default=ROOT / "blood/bin/mktg",
        help="Path to the mktg (or unified studio) binary under test (default: blood/bin/mktg).",
    )
    parser.add_argument(
        "--medium",
        choices=("auto", "s", "t"),
        default="auto",
        help="Kitty graphics transfer medium: auto (accept s or t), s (POSIX SHM), or t (temp files).",
    )
    parser.add_argument(
        "--rtt",
        type=int,
        default=0,
        help="Simulated Kitty ACK latency in milliseconds (default: 0).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Optional directory to save PNG frame snapshots from each test stage.",
    )
    parser.add_argument(
        "--only",
        type=str,
        default="",
        help="Comma-separated test numbers to run from 1..6 (e.g. '1,2,3'; Test 1 setup always runs as needed).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print a final machine-readable JSON summary line after all selected tests pass.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    os.umask(0o077)
    args = parse_args(argv)
    binary = args.binary.expanduser().resolve()
    if not binary.is_file() or not os.access(binary, os.X_OK):
        raise SystemExit(f"error: executable binary not found at {binary}")

    if args.output is not None:
        args.output.mkdir(parents=True, exist_ok=True)

    selected = {1, 2, 3, 4, 5, 6}
    if args.only.strip():
        selected = {int(tok.strip()) for tok in args.only.split(",") if tok.strip()}
        invalid = selected - {1, 2, 3, 4, 5, 6}
        if invalid:
            raise SystemExit(f"error: unknown test number(s) in --only: {sorted(invalid)}")

    report: dict[str, object] = {
        "platform": sys.platform,
        "binary": str(binary),
        "medium": args.medium,
        "rtt_ms": args.rtt,
        "tests": {},
    }

    with tempfile.TemporaryDirectory(dir="/tmp", prefix="mktg-video-smoke-") as temp_dir:
        fx = create_fixtures(Path(temp_dir).resolve())
        # Test 1 establishes the CMO pipeline, verifies scratch filtering, and stages the post.
        t1 = test_1_cmo_pipeline(binary, fx, args.medium, args.rtt, args.output)
        report["tests"]["test_1_cmo_pipeline"] = t1

        if 2 in selected:
            report["tests"]["test_2_made_inline_playback"] = test_2_made_inline_playback(
                binary, fx, str(t1["made_id"]), args.medium, args.rtt, args.output
            )
        if 3 in selected:
            report["tests"]["test_3_review_stage_and_markup"] = test_3_review_stage_and_markup(
                binary, fx, int(t1["post_id"]), args.medium, args.rtt, args.output
            )
        if 4 in selected:
            report["tests"]["test_4_portrait_and_webm"] = test_4_portrait_and_webm(
                binary, fx, str(t1["portrait_id"]), t1["webm_id"], args.medium, args.rtt, args.output
            )
        if 5 in selected or 6 in selected:
            report["tests"]["test_5_6_hot_reload_and_teardown"] = test_5_and_6_hot_reload_and_teardown(
                binary, fx, str(t1["made_id"]), args.medium, args.rtt, args.output
            )

    if args.json:
        print(json.dumps(report, sort_keys=True), flush=True)
    else:
        print("ALL SELECTED VIDEO REX SMOKE TESTS PASSED.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
