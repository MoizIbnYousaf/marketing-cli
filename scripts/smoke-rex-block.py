#!/usr/bin/env python3
"""Scratch-Rex 1.1 end-to-end test for the unified full-pixel com.moiz.mktg.studio block.

Starts a completely isolated scratch Rex 1.1 server under /tmp (never touching
any live Rex server, ~/.config/rex, or ~/.mktg) and verifies all 10 lifecycle,
RPC, media-drop, security, conflict, plugin-restart, and clean-shutdown gates.

Usage:
  python3 scripts/smoke-rex-block.py
  python3 scripts/smoke-rex-block.py --mktg blood/bin/mktg --studio blood/bin/studio --rex rex
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
from time import monotonic, sleep

ROOT = Path(__file__).resolve().parents[1]
REMOVED_FLAVORS = frozenset({
    "com.moiz.mktg.radar",
    "com.moiz.mktg.calendar",
    "com.moiz.mktg.metrics",
    "com.moiz.mktg.review",
})
FORBIDDEN_METHODS = ("approve", "publish", "send", "spend", "delete", "disconnect")
FORBIDDEN_SCHEMA_METHODS = frozenset({"approve", "publish", "spend", "send", "delete", "disconnect"})
REQUIRED_METHODS = (
    "status", "screen", "navigate", "video", "jump_to",
    "highlight", "snapshot", "theme", "sidebar", "drop", "open", "redraw",
)
REDACT_RE = re.compile(r"(token|auth|password|secret|cookie|session=)", re.IGNORECASE)
STRIP_ENV_KEYS = (
    "REX_SERVER",
    "REX_BLOCK",
    "REX_SESSION",
    "REX_PANE",
    "REX_WINDOW",
    "REX_CONFIG",
    "REX_BIN_DIR",
    "REX_RUNTIME_DIR",
    "REX_AUTOSTART",
    "STUDIO_PORT",
    "MKTG_PROJECT_ROOT",
    "MKTG_STUDIO_TOKEN",
    "MKTG_STUDIO_TOKEN_PATH",
    "MKTG_STUDIO_TOKEN_DIR",
)


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def sanitize_line(line: str) -> str:
    if REDACT_RE.search(line):
        return "<redacted log line>"
    return line[:300]


def normalize_page(val: object) -> str:
    if not isinstance(val, str):
        return ""
    page = val.strip().lstrip("/")
    return "home" if page in ("", "for-you") else page


def until(predicate, label: str, timeout: float = 15.0, interval: float = 0.08):
    deadline = monotonic() + timeout
    last_err = None
    while monotonic() < deadline:
        try:
            value = predicate()
            if value:
                return value
        except Exception as exc:  # noqa: BLE001
            last_err = exc
        sleep(interval)
    if last_err is not None:
        raise AssertionError(f"Timed out waiting for {label}: {last_err}") from last_err
    raise AssertionError(f"Timed out waiting for {label}")


def generate_silent_mp4(dest: Path) -> Path:
    """Create a tiny silent 1-second test MP4 (no music/audio) using ffmpeg lavfi."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg is required on PATH to generate the silent drop test MP4")
    out = subprocess.check_output(
        [ffmpeg, "-hide_banner", "-encoders"],
        stderr=subprocess.STDOUT,
        text=True,
        timeout=15,
    )
    encoders: set[str] = set()
    for line in out.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and len(parts[0]) == 6 and parts[0][0] == "V":
            encoders.add(parts[1])
    if "libx264" in encoders:
        vcodec = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"]
    elif "mpeg4" in encoders:
        vcodec = ["-c:v", "mpeg4", "-q:v", "5", "-pix_fmt", "yuv420p"]
    else:
        raise RuntimeError("ffmpeg lacks both libx264 and mpeg4 encoders")
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
            "-f", "lavfi", "-i", "color=c=#1e6bff:s=320x180:r=15:d=1.0",
            "-an", "-t", "1.0", *vcodec, "-movflags", "+faststart", str(dest),
        ],
        check=True,
        timeout=30,
    )
    assert dest.is_file() and dest.stat().st_size > 1024, f"failed to generate test mp4 at {dest}"
    return dest


def find_lingering_processes(marker: str, pgid: int | None = None) -> list[str]:
    """Return process lines matching our scratch dir marker or scratch process group (macOS + Linux)."""
    me = os.getpid()
    proc = subprocess.run(
        ["ps", "-eo", "pid=,ppid=,pgid=,args="],
        text=True,
        capture_output=True,
        timeout=10,
        check=True,
    )
    hits: list[str] = []
    for raw in proc.stdout.splitlines():
        line = raw.strip()
        if not line:
            continue
        parts = line.split(None, 3)
        if len(parts) < 4:
            continue
        try:
            pid = int(parts[0])
            proc_pgid = int(parts[2])
        except ValueError:
            continue
        if pid == me:
            continue
        args = parts[3]
        if "smoke-rex-block.py" in args:
            continue
        if marker in args or (pgid is not None and proc_pgid == pgid):
            hits.append(f"pid={pid} pgid={proc_pgid} {args[:220]}")
    return hits


EXPECTED_HTTP_REFUSAL_RE = re.compile(
    r" WARN\s+control request complete\b.*component=server/http\b.*"
    r"netapi_method=(?:block\.method|session\.new_split)\b.*"
    r"rpc_status=(?:400|404|409)\b"
)


def server_log_warnings(log_path: Path) -> list[str]:
    if not log_path.is_file():
        return []
    bad: list[str] = []
    for line in log_path.read_text(errors="replace").splitlines():
        if (
            " ERROR " in line
            or " WARN " in line
            or '"level":"error"' in line.lower()
            or '"level":"warn"' in line.lower()
        ):
            # Rex 1.1 logs intentional client-side 4xx refusals (Gate 6 traversal drop,
            # Gate 8 same-project conflict, Gate 9 mid-restart status poll) at WARN in
            # its HTTP control access log. Every plugin, stream, 5xx, or ERROR line fails.
            if EXPECTED_HTTP_REFUSAL_RE.search(line):
                continue
            bad.append(sanitize_line(line))
    return bad


class ScratchRexLab:
    def __init__(self, tmp_dir: Path, mktg_bin: Path, studio_bin: Path, rex_bin: Path, timeout: float):
        self.tmp = tmp_dir
        self.mktg = mktg_bin
        self.studio = studio_bin
        self.rex = rex_bin
        self.timeout = timeout

        self.home = self.tmp / "home"
        self.config_root = self.tmp / "config"
        self.rex_config_dir = self.config_root / "rex"
        self.state_dir = self.tmp / "state"
        self.run_dir = self.tmp / "run"
        self.cache_dir = self.tmp / "cache"
        self.project = self.tmp / "project"
        self.socket = self.tmp / "s.sock"
        self.init_lua = self.rex_config_dir / "init.lua"
        self.log_path = self.tmp / "server.log"

        for folder, mode in (
            (self.home, 0o755),
            (self.home / ".mktg" / ".runtime", 0o700),
            (self.rex_config_dir, 0o755),
            (self.state_dir, 0o700),
            (self.run_dir, 0o700),
            (self.cache_dir, 0o755),
            (self.project / "brand", 0o755),
            (self.project / "marketing", 0o755),
            (self.project / "made", 0o755),
        ):
            folder.mkdir(parents=True, exist_ok=True)
            folder.chmod(mode)

        # Seed a minimal valid project so Studio reads real brand files and SQLite DB.
        (self.project / "brand" / "voice-profile.md").write_text(
            "# Voice Profile\n\nDirect, calm, factual updates for Harbor Coffee.\n"
        )
        (self.project / "marketing" / "GROWTH.md").write_text(
            "# Growth Plan\n\nWeekly local coffee tastings and launch videos.\n"
        )

        # Wire rex/mktg.lua cleanly inside the isolated scratch config directory.
        rex_src = ROOT / "rex"
        for name in ("mktg.lua", "mktg_radar.lua"):
            src_file = rex_src / name
            if src_file.is_file():
                (self.rex_config_dir / name).symlink_to(src_file)
        self.init_lua.write_text('require("mktg")\n')

        base_env = {k: v for k, v in os.environ.items() if k not in STRIP_ENV_KEYS}
        base_env.update({
            "HOME": str(self.home),
            "USER": "mktg-e2e",
            "SHELL": "/bin/sh",
            "REX_SERVER": f"unix://{self.socket}",
            "REX_AUTOSTART": "0",
            "REX_CONFIG": str(self.init_lua),
            "XDG_CONFIG_HOME": str(self.config_root),
            "XDG_STATE_HOME": str(self.state_dir),
            "XDG_RUNTIME_DIR": str(self.run_dir),
            "XDG_CACHE_HOME": str(self.cache_dir),
            "MKTG_BIN": str(self.mktg),
            "MKTG_STUDIO_BIN": str(self.studio),
            "MKTG_CLI_ROOT": str(ROOT),
            "MKTG_REX_BIN": str(self.rex),
            "MKTG_REX_CONFIG_DIR": str(self.rex_config_dir),
            "MKTG_STUDIO_OPEN": "false",
            "MKTG_BROWSER": "none",
            "STUDIO_PORT": str(pick_free_port()),
            "PATH": f"{self.rex.parent}:{self.mktg.parent}:{base_env.get('PATH', '/usr/bin:/bin')}",
        })
        self.env = base_env
        self.server: subprocess.Popen | None = None
        self.server_pgid: int | None = None
        self.log_handle = None
        self.session: str | None = None
        self.anchor: str | None = None

    def rex_run(self, *args: str, check: bool = True, timeout: float | None = None) -> subprocess.CompletedProcess[str]:
        cmd = [str(self.rex), "-S", self.env["REX_SERVER"], "--autostart=false", *args]
        proc = subprocess.run(
            cmd,
            cwd=self.project,
            env=self.env,
            text=True,
            capture_output=True,
            timeout=timeout or self.timeout,
        )
        if check and proc.returncode != 0:
            err_lines = [sanitize_line(l) for l in proc.stderr.splitlines()[:4]]
            raise AssertionError(
                f"rex {' '.join(args[:4])} failed (exit {proc.returncode}): {err_lines}"
            )
        return proc

    def rex_json(self, *args: str, timeout: float | None = None):
        proc = self.rex_run(*args, check=True, timeout=timeout)
        text = proc.stdout.strip()
        return json.loads(text) if text else None

    def call_block(self, block_id: str, method: str, payload: dict | None = None, check: bool = True):
        assert self.session is not None
        args = ["block", "call", "-s", self.session, "-b", block_id, method]
        if payload is not None:
            args.append(json.dumps(payload))
        proc = self.rex_run(*args, check=check)
        if not check:
            return proc
        text = proc.stdout.strip()
        return json.loads(text) if text else {}

    def start_server(self) -> None:
        self.log_handle = self.log_path.open("w")
        self.server = subprocess.Popen(
            [
                str(self.rex), "server", "run",
                "--listen", self.env["REX_SERVER"],
                "--state-dir", str(self.state_dir),
                "--config", str(self.init_lua),
                "--no-fs",
                "--restore=true",
            ],
            cwd=self.tmp,
            env=self.env,
            stdout=self.log_handle,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        self.server_pgid = self.server.pid

        def ready():
            if self.server and self.server.poll() is not None:
                tail = self.log_path.read_text(errors="replace")[-800:]
                raise RuntimeError(f"scratch Rex server exited early ({self.server.returncode}): {tail}")
            return self.socket.is_socket()

        until(ready, "scratch Rex 1.1 socket", timeout=self.timeout)

    def stop_server(self) -> None:
        if self.server is None:
            return
        try:
            if self.server.poll() is None and self.socket.is_socket():
                self.rex_run("server", "stop", check=False, timeout=8.0)
            try:
                self.server.wait(timeout=8.0)
            except subprocess.TimeoutExpired:
                self.server.terminate()
                try:
                    self.server.wait(timeout=5.0)
                except subprocess.TimeoutExpired:
                    self.server.kill()
                    self.server.wait(timeout=3.0)
        finally:
            if self.log_handle is not None:
                self.log_handle.close()
                self.log_handle = None
            self.server = None


def check_step_1_config(lab: ScratchRexLab) -> None:
    proc = subprocess.run(
        [str(lab.rex), "--autostart=false", "config", "check", str(lab.init_lua), "--json"],
        cwd=lab.project,
        env=lab.env,
        text=True,
        capture_output=True,
        timeout=lab.timeout,
    )
    assert proc.returncode == 0, f"rex config check failed ({proc.returncode}): {proc.stderr[:400]}"
    report = json.loads(proc.stdout)
    assert report.get("exists") is True, report
    assert report.get("diagnostics") == [], f"expected 0 diagnostics, got: {report.get('diagnostics')}"
    plugins = [p for p in report.get("plugins", []) if p.get("name") == "com.moiz.mktg" and p.get("enabled")]
    assert len(plugins) == 1, f"expected 1 enabled com.moiz.mktg plugin, got: {report.get('plugins')}"
    program = plugins[0].get("program", "")
    assert program and Path(program).is_file(), f"expected compiled mktg plugin program, got: {plugins[0]}"
    print("PASS [1/10] rex config check --json: 0 diagnostics, com.moiz.mktg enabled", flush=True)


def check_step_2_block_types(lab: ScratchRexLab) -> None:
    def find_creator():
        if lab.server and lab.server.poll() is not None:
            raise RuntimeError(f"scratch Rex server died ({lab.server.returncode})")
        data = lab.rex_json("block", "types", "--json")
        creators = data.get("creators", []) if isinstance(data, dict) else []
        for creator in creators:
            if creator.get("name") == "com.moiz.mktg":
                if creator.get("availability"):
                    return None
                return data, creator
        return None

    data, creator = until(find_creator, "com.moiz.mktg creator in rex block types", timeout=lab.timeout)
    all_flavors: set[str] = set()
    for c in data.get("creators", []):
        cname = c.get("name", "")
        for fl in c.get("flavors", []):
            full = fl.get("flavor") or (f"{cname}.{fl.get('name')}" if cname and fl.get("name") else fl.get("name", ""))
            if full:
                all_flavors.add(full)

    assert "com.moiz.mktg.studio" in all_flavors, f"missing com.moiz.mktg.studio in {sorted(all_flavors)}"
    assert "com.moiz.mktg.door" in all_flavors, f"missing com.moiz.mktg.door in {sorted(all_flavors)}"
    leaked = all_flavors.intersection(REMOVED_FLAVORS)
    assert not leaked, f"removed ANSI TUI flavors still advertised: {sorted(leaked)}"

    methods = set(((creator.get("api") or {}).get("methods") or {}).keys())
    if methods:
        for req in REQUIRED_METHODS:
            assert req in methods, f"missing RPC method {req!r} in {sorted(methods)}"
        bad_methods = methods.intersection(FORBIDDEN_SCHEMA_METHODS)
        assert not bad_methods, f"forbidden mutation RPCs exposed in schema: {sorted(bad_methods)}"

    print("PASS [2/10] rex block types: com.moiz.mktg.{studio,door} advertised, 0 legacy ANSI flavors", flush=True)


def check_step_3_and_4_create_and_status(lab: ScratchRexLab) -> str:
    sess_info = lab.rex_json(
        "new", "FullPixel E2E", "--window", "Studio", "--shell=none",
        "-c", str(lab.project), "--json", "--", "/bin/cat",
    )
    lab.session = sess_info["session_id"]
    lab.anchor = sess_info["initial_windows"][0]["block_ids"][0]
    lab.env["REX_SESSION"] = lab.session

    opts = json.dumps({"project": str(lab.project), "page": "review"})
    created = lab.rex_json(
        "block", "new", "-s", lab.session, "-b", lab.anchor, "--json",
        "com.moiz.mktg.studio", opts,
    )
    block_id = created.get("block_id") or (created.get("block_ids") or [None])[0]
    assert isinstance(block_id, str) and block_id, f"unexpected block new reply: {created}"

    # Supply concrete viewport size so headless Rex gives studio --rex-block pixel dimensions.
    resize = lab.call_block(
        block_id,
        "resize",
        {"columns": 120, "rows": 40, "cell_width_px": 10, "cell_height_px": 20},
        check=False,
    )
    if resize.returncode != 0:
        lab.call_block(block_id, "resize", {"columns": 120, "rows": 40}, check=False)

    def attached_status():
        st = lab.call_block(block_id, "status")
        if isinstance(st, dict) and st.get("ready") is True and st.get("stream_attached") is True:
            return st
        return None

    status = until(attached_status, "com.moiz.mktg.studio ready + stream_attached", timeout=lab.timeout)
    print(f"PASS [3/10] created {block_id} and attached full-pixel stream", flush=True)

    assert status.get("version") == "0.19.1", f"unexpected version in status: {status}"
    assert status.get("renderer") in ("metal", "cairo"), f"unexpected renderer in status: {status}"
    assert normalize_page(status.get("page")) == "review", f"expected page review, got: {status}"
    assert Path(str(status.get("project", ""))).resolve() == lab.project.resolve(), status
    for field in ("pending", "scheduled", "working"):
        val = status.get(field)
        assert isinstance(val, int) and not isinstance(val, bool) and val >= 0, (field, status)

    print(
        f"PASS [4/10] status: version={status['version']} renderer={status['renderer']} "
        f"page={status['page']} pending={status['pending']} scheduled={status['scheduled']} working={status['working']}",
        flush=True,
    )
    return block_id


def check_step_5_live_controls(lab: ScratchRexLab, block_id: str) -> None:
    nav = lab.call_block(block_id, "navigate", {"page": "calendar"})
    assert isinstance(nav, dict) and nav.get("ok", True) is not False, nav
    until(
        lambda: normalize_page(lab.call_block(block_id, "status").get("page")) == "calendar",
        "navigate to calendar",
        timeout=lab.timeout,
    )

    sb = lab.call_block(block_id, "sidebar", {"visible": False})
    assert isinstance(sb, dict) and sb.get("ok", True) is not False, sb
    until(
        lambda: lab.call_block(block_id, "status").get("sidebar") is False,
        "sidebar hidden",
        timeout=lab.timeout,
    )

    th = lab.call_block(block_id, "theme", {"theme": "night"})
    assert isinstance(th, dict) and th.get("ok", True) is not False, th
    until(
        lambda: lab.call_block(block_id, "status").get("theme") == "night",
        "theme night",
        timeout=lab.timeout,
    )

    jt = lab.call_block(block_id, "jump_to", {"sec": 2.5})
    assert isinstance(jt, dict) and jt.get("ok", True) is not False, jt

    rd = lab.call_block(block_id, "redraw", {})
    assert isinstance(rd, dict) and rd.get("ok", True) is not False, rd

    print("PASS [5/10] live RPCs: navigate(calendar), sidebar(false), theme(night), jump_to(2.5), redraw", flush=True)


def verify_png_file(path_str: str, expect_w: int, expect_h: int, expect_bytes: int) -> None:
    p = Path(path_str)
    assert p.is_file(), f"snapshot file missing: {p}"
    data = p.read_bytes()
    assert len(data) == expect_bytes and len(data) > 33, f"unexpected PNG byte length {len(data)} vs {expect_bytes}"
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"invalid PNG magic bytes: {data[:8]!r}"
    assert data[12:16] == b"IHDR", f"missing IHDR chunk: {data[12:16]!r}"
    w, h = struct.unpack(">II", data[16:24])
    assert w > 0 and h > 0 and w == expect_w and h == expect_h, (
        f"PNG IHDR dims {w}x{h} != reply {expect_w}x{expect_h}"
    )


def check_step_6_drop(lab: ScratchRexLab, block_id: str) -> None:
    sample_mp4 = generate_silent_mp4(lab.tmp / "drop-input" / "sample-drop.mp4")
    res = lab.call_block(block_id, "drop", {"items": [{"path": str(sample_mp4)}]})
    assert isinstance(res, dict) and res.get("ok", True) is not False, f"drop failed: {res}"
    imported = res.get("imported")
    if isinstance(imported, list):
        assert len(imported) >= 1, f"drop reported empty imported list: {res}"
    elif isinstance(imported, int):
        assert imported >= 1, f"drop reported 0 imports: {res}"
    elif isinstance(imported, str):
        assert imported.strip(), f"drop reported empty imported path: {res}"
    mp4s_in_project = list(lab.project.rglob("*.mp4"))
    assert mp4s_in_project, f"expected imported .mp4 inside {lab.project}, drop reply was: {res}"

    # Path traversal must be refused and never write anything into the project.
    traversal = lab.call_block(block_id, "drop", {"items": [{"path": "../etc/passwd"}]}, check=False)
    refused = traversal.returncode != 0
    if not refused and traversal.stdout.strip():
        try:
            body = json.loads(traversal.stdout)
            refused = body.get("ok") is False or "error" in body
        except ValueError:
            refused = False
    assert refused, f"path traversal drop was not refused: rc={traversal.returncode} out={traversal.stdout[:200]}"
    assert not list(lab.project.rglob("*passwd*")), "path traversal wrote a passwd file into project"

    # Exercise Agent-Drives-Every-Pixel RPCs (screen, video, highlight, snapshot) on the live block.
    scr = lab.call_block(block_id, "screen", {})
    assert isinstance(scr, dict) and scr.get("version") == "0.19.1", f"unexpected screen reply: {scr}"
    assert scr.get("renderer") in ("metal", "cairo"), scr
    assert isinstance(scr.get("counts"), dict) and isinstance(scr.get("video"), dict), scr
    vp = scr.get("viewport") or {}
    assert isinstance(vp, dict) and vp.get("width", 0) > 0 and vp.get("height", 0) > 0 and vp.get("scale", 0) >= 1, scr
    assert isinstance(scr.get("nodes"), list), scr

    # Video director: play, seek, A-B loop, rate, media index, stats toggle, clear_loop, pause.
    v_loop = lab.call_block(
        block_id,
        "video",
        {"action": "loop", "sec": 0.1, "end_sec": 0.8, "rate": 1.25, "show_stats": True, "play": True},
    )
    assert isinstance(v_loop, dict) and v_loop.get("ok") is True, v_loop
    assert v_loop.get("rate") == 1.25 and v_loop.get("show_stats") is True, v_loop
    assert v_loop.get("loop_a") is not None and v_loop.get("loop_b") is not None, v_loop

    v_seek = lab.call_block(block_id, "video", {"action": "seek", "sec": 0.4})
    assert isinstance(v_seek, dict) and v_seek.get("ok") is True, v_seek

    v_media = lab.call_block(block_id, "video", {"action": "media", "index": 0})
    assert isinstance(v_media, dict) and v_media.get("ok") is True and v_media.get("media_index") == 0, v_media

    v_stats = lab.call_block(block_id, "video", {"action": "stats"})
    assert isinstance(v_stats, dict) and v_stats.get("ok") is True and v_stats.get("show_stats") is False, v_stats

    v_clr = lab.call_block(block_id, "video", {"action": "clear_loop", "play": False})
    assert isinstance(v_clr, dict) and v_clr.get("ok") is True and v_clr.get("playing") is False, v_clr
    assert v_clr.get("loop_a") is None and v_clr.get("loop_b") is None, v_clr

    # Live highlight callout pill + verify visibility in screen + visual PNG snapshot + clear.
    hl = lab.call_block(
        block_id,
        "highlight",
        {"target": "media", "note": "CMO: Check the 0:00-0:01 hook clip", "duration_ms": 12000},
    )
    assert isinstance(hl, dict) and hl.get("ok") is True and hl.get("active") is True, hl
    assert hl.get("target") == "media" and "0:00-0:01" in str(hl.get("note", "")), hl

    scr_hl = lab.call_block(block_id, "screen", {})
    assert isinstance(scr_hl.get("highlight"), dict) and scr_hl["highlight"].get("target") == "media", scr_hl

    snap_named = lab.call_block(block_id, "snapshot", {"name": f"e2e-{os.getpid()}.png"})
    assert isinstance(snap_named, dict) and snap_named.get("ok") is True, snap_named
    named_path = str(snap_named.get("path", ""))
    try:
        verify_png_file(named_path, int(snap_named["width"]), int(snap_named["height"]), int(snap_named["bytes"]))
    finally:
        Path(named_path).unlink(missing_ok=True)

    snap_def = lab.call_block(block_id, "snapshot", {})
    assert isinstance(snap_def, dict) and snap_def.get("ok") is True, snap_def
    def_path = str(snap_def.get("path", ""))
    try:
        verify_png_file(def_path, int(snap_def["width"]), int(snap_def["height"]), int(snap_def["bytes"]))
    finally:
        Path(def_path).unlink(missing_ok=True)

    # Snapshot path traversal must be strictly rejected.
    for bad_args in ({"path": "../escape.png"}, {"name": "/tmp/outside-escape.png"}):
        bad_snap = lab.call_block(block_id, "snapshot", bad_args, check=False)
        snap_refused = bad_snap.returncode != 0
        if not snap_refused and bad_snap.stdout.strip():
            try:
                body = json.loads(bad_snap.stdout)
                snap_refused = body.get("ok") is False or "error" in body
            except ValueError:
                snap_refused = False
        assert snap_refused, f"snapshot traversal {bad_args} was not refused: {bad_snap.stdout[:200]}"

    hl_clr = lab.call_block(block_id, "highlight", {"clear": True})
    assert isinstance(hl_clr, dict) and hl_clr.get("ok") is True and hl_clr.get("active") is False, hl_clr
    scr_after = lab.call_block(block_id, "screen", {})
    assert scr_after.get("highlight") is None, scr_after

    print(
        "PASS [6/10] drop + pixel director: MP4 import, screen, video, highlight/clear, "
        "PNG snapshot verified, traversal refused",
        flush=True,
    )


def check_step_7_security_gate(lab: ScratchRexLab, block_id: str) -> None:
    for method in FORBIDDEN_METHODS:
        proc = lab.call_block(block_id, method, {}, check=False)
        assert proc.returncode != 0, (
            f"security violation: forbidden method {method!r} succeeded: {proc.stdout[:200]}"
        )
    st = lab.call_block(block_id, "status")
    assert st.get("ready") is True, f"block unhealthy after forbidden RPC checks: {st}"
    print("PASS [7/10] security gate: approve, publish, send, spend, delete, and disconnect RPCs refused", flush=True)


def check_step_8_conflict_guard(lab: ScratchRexLab, block_id: str) -> None:
    assert lab.session is not None and lab.anchor is not None
    opts = json.dumps({"project": str(lab.project), "page": "home"})
    second = lab.rex_run(
        "block", "new", "-s", lab.session, "-b", lab.anchor, "--json",
        "com.moiz.mktg.studio", opts,
        check=False,
    )
    assert second.returncode != 0, (
        f"same-project conflict guard did not reject duplicate studio block: {second.stdout[:200]}"
    )
    st = lab.call_block(block_id, "status")
    assert st.get("ready") is True and st.get("stream_attached") is True, (
        f"first studio block disturbed by conflict attempt: {st}"
    )
    print("PASS [8/10] same-project conflict guard rejected duplicate block; first block intact", flush=True)


def check_step_9_plugin_restart(lab: ScratchRexLab, block_id: str) -> None:
    # Put the block into a known state distinct from its initial creation options
    # (initial options were page=review, theme=auto, sidebar=true).
    lab.call_block(block_id, "navigate", {"page": "calendar"})
    lab.call_block(block_id, "theme", {"theme": "night"})
    lab.call_block(block_id, "sidebar", {"visible": False})

    def pre_state_ready():
        st = lab.call_block(block_id, "status")
        if (
            normalize_page(st.get("page")) == "calendar"
            and st.get("theme") == "night"
            and st.get("sidebar") is False
        ):
            return st
        return None

    until(pre_state_ready, "pre-restart state (calendar/night/sidebar=false)", timeout=lab.timeout)
    # Allow debounced state file flush in addition to Rex's block.snapshot on restart.
    sleep(0.35)

    lab.rex_json("api", "call", "server.plugin_restart", json.dumps({"name": "com.moiz.mktg"}))

    def restored_status():
        proc = lab.call_block(block_id, "status", check=False)
        if proc.returncode != 0 or not proc.stdout.strip():
            return None
        try:
            st = json.loads(proc.stdout)
        except ValueError:
            return None
        if st.get("ready") is True and st.get("stream_attached") is True:
            return st
        return None

    restored = until(restored_status, "restored block after server.plugin_restart", timeout=max(lab.timeout, 20.0))
    assert Path(str(restored.get("project", ""))).resolve() == lab.project.resolve(), restored
    assert normalize_page(restored.get("page")) == "calendar", f"page did not survive restart: {restored}"
    assert restored.get("theme") == "night", f"theme did not survive restart: {restored}"
    assert restored.get("sidebar") is False, f"sidebar did not survive restart: {restored}"
    assert restored.get("version") == "0.19.1", restored
    assert restored.get("renderer") in ("metal", "cairo"), restored

    print("PASS [9/10] server.plugin_restart restored project/page/theme/sidebar cleanly", flush=True)


def check_step_10_close_and_shutdown(lab: ScratchRexLab, block_id: str) -> None:
    assert lab.session is not None
    lab.rex_run("block", "close", "-s", lab.session, block_id)

    def block_closed():
        listed = lab.rex_json("block", "ls", "-s", lab.session, "--json")
        return block_id not in json.dumps(listed)

    until(block_closed, "block close removal", timeout=lab.timeout)
    until(
        lambda: not find_lingering_processes(str(lab.project)),
        "zero lingering studio/ffmpeg processes for closed block",
        timeout=8.0,
    )

    lab.stop_server()

    until(
        lambda: not find_lingering_processes(str(lab.tmp), pgid=lab.server_pgid),
        "zero leaked child processes after scratch Rex shutdown",
        timeout=8.0,
    )

    bad_logs = server_log_warnings(lab.log_path)
    if bad_logs:
        for line in bad_logs[:20]:
            print("SERVER LOG:", line, file=sys.stderr)
        raise AssertionError(f"scratch Rex server.log had {len(bad_logs)} error/warning line(s)")

    print("PASS [10/10] clean block close + shutdown: 0 leaked processes, 0 server.log warnings/errors", flush=True)


def run_smoke(mktg_bin: Path, studio_bin: Path, rex_bin: Path, timeout: float, keep_tmp: bool) -> None:
    if not mktg_bin.is_file() or not os.access(mktg_bin, os.X_OK):
        raise FileNotFoundError(f"mktg binary not found or not executable: {mktg_bin}")
    if not studio_bin.is_file() or not os.access(studio_bin, os.X_OK):
        raise FileNotFoundError(f"studio binary not found or not executable: {studio_bin}")
    if not rex_bin.is_file() or not os.access(rex_bin, os.X_OK):
        raise FileNotFoundError(f"rex binary not found or not executable: {rex_bin}")

    tmp_path = Path(tempfile.mkdtemp(prefix="mktg-rex-block-", dir="/tmp"))
    lab = ScratchRexLab(tmp_path, mktg_bin, studio_bin, rex_bin, timeout)
    try:
        check_step_1_config(lab)
        lab.start_server()
        check_step_2_block_types(lab)
        block_id = check_step_3_and_4_create_and_status(lab)
        check_step_5_live_controls(lab, block_id)
        check_step_6_drop(lab, block_id)
        check_step_7_security_gate(lab, block_id)
        check_step_8_conflict_guard(lab, block_id)
        check_step_9_plugin_restart(lab, block_id)
        check_step_10_close_and_shutdown(lab, block_id)
        print("PASS ALL 10/10 com.moiz.mktg.studio scratch-Rex 1.1 E2E checks", flush=True)
    except Exception:
        lab.stop_server()
        if lab.log_path.is_file():
            tail = [sanitize_line(l) for l in lab.log_path.read_text(errors="replace").splitlines()[-25:]]
            if tail:
                print("--- scratch server.log tail ---", file=sys.stderr)
                for line in tail:
                    print(line, file=sys.stderr)
        raise
    finally:
        lab.stop_server()
        if keep_tmp:
            print(f"Kept scratch directory: {tmp_path}", file=sys.stderr)
        else:
            shutil.rmtree(tmp_path, ignore_errors=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mktg", type=Path, default=ROOT / "blood/bin/mktg", help="Path to mktg binary")
    parser.add_argument("--studio", type=Path, default=ROOT / "blood/bin/studio", help="Path to studio binary")
    parser.add_argument("--rex", type=str, default="rex", help="Path or command name for Rex 1.1 binary")
    parser.add_argument("--timeout", type=float, default=20.0, help="Per-step wait timeout in seconds")
    parser.add_argument("--keep-tmp", action="store_true", help="Preserve /tmp scratch directory after exit")
    args = parser.parse_args()

    # Preserve exact argv[0] basenames (mktg vs studio) without dereferencing hard/symlinks.
    mktg_path = Path(os.path.abspath(args.mktg))
    studio_path = Path(os.path.abspath(args.studio))
    resolved_rex = shutil.which(args.rex) or args.rex
    rex_path = Path(os.path.abspath(resolved_rex))

    run_smoke(mktg_path, studio_path, rex_path, args.timeout, args.keep_tmp)


if __name__ == "__main__":
    main()
