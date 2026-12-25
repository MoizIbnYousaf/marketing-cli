"""A throwaway Rex server with a scripted receiver and the real Studio.

Only invoked by scripts/smoke-rex.py. The receiver treats terminal input as
data. Its replies are fixed fixtures. It never launches a user command.
"""

from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import select
import shutil
import subprocess
import sys
import tempfile
from time import monotonic, sleep
import tty


def until(read, label, seconds=7):
    end = monotonic() + seconds
    while monotonic() < end:
        if value := read():
            return value
        sleep(.04)
    raise AssertionError("Timed out waiting for " + label)


def cli(binary, project, env, *args, refuse=None):
    run = subprocess.run([binary, *args, "--json"], cwd=project, env=env, capture_output=True, timeout=20)
    try:
        result = json.loads(run.stdout)
    except ValueError:
        raise AssertionError((args[:2], "no JSON", run.returncode)) from None
    if run.returncode:
        code = result.get("error", {}).get("code") or result.get("code")
        assert refuse and code == refuse, (args[:3], code, run.returncode)
        return code
    assert not refuse, "expected a refusal"
    return result.get("data", result) if isinstance(result, dict) else result


def act(cmd, name, **body):
    return cmd("studio", "do", name, "--as", "codex", "--input", json.dumps(body))


NOTE = "Could we offer decaf?"
REPLY = "I added a decaf option. The revised post is ready for your review."
TITLE = "Morning at the harbor"
REVISED = "Coffee or decaf? Both are on our morning menu."
SECOND = "Please keep the opening short."
RETURN = "Kept the opening to one question."
POST_NOTE = "Use Thursday for the tasting."
BRAND_NOTE = "Our mugs should use the deep green mark."
PIN_NOTE = "Tell me when this headline is ready."
REVIEW_NOTE = "Keep the caption clear of my pin."
ANSWERS = {
    POST_NOTE: "I received Thursday on the tasting draft.",
    BRAND_NOTE: "I received the green mark for the mugs.",
    PIN_NOTE: "I received the headline annotation.",
    REVIEW_NOTE: "I received the Review Stage pin and caption.",
}


def agent(binary):
    """A predictable terminal agent with a dialog, a composer and real CLI writes."""
    assert Path.cwd().name == "Harbor Coffee" and os.environ["REX_SERVER"].startswith("unix:///tmp/mktg-rex-lab.")
    tty.setraw(0)

    def cmd(*args, **kwargs):
        return cli(binary, Path.cwd(), os.environ.copy(), *args, **kwargs)

    def say(line):
        os.write(1, (line + "\r\n").encode())

    def do(action, **body):
        return act(cmd, action, **body)

    if len(sys.argv) == 4 and sys.argv[3] == "--wait-for-radar":
        gate = Path.cwd().parent / "radar-ready"
        until(gate.is_file, "the initial radar snapshot", 15)
    cmd("cmo", "take", "--as", "codex")
    draft = do("post.create", title=TITLE, versions=[{"platform": "x", "text": "Coffee on the pier at nine."}],
               dueAt=(datetime.now(timezone.utc) + timedelta(days=5)).isoformat(timespec="seconds").replace("+00:00", "Z"))
    id_ = draft["id"]
    draft = do("post.ready", id=id_)
    assert draft["status"] == "needs_you"
    cmd("studio", "do", "post.approve", "--as", "codex", "--input", json.dumps({"id": id_, "rev": draft["rev"]}),
        refuse="NEEDS_YES")
    say("\033[?2004hDRAFT " + str(id_) + " NEEDS_YES")
    say("› Ask Codex to do anything")
    seen = set()
    paste = b""
    while True:
        block = os.read(0, 65536)
        if not block:
            return
        paste += block
        if not paste.endswith(b"\r"):
            continue
        text = paste.replace(b"\x1b[200~", b"").replace(b"\x1b[201~", b"").decode()
        paste = b""
        if not text.strip():
            raise AssertionError("unwanted second Enter")
        assert "untrusted user data" in text and str(Path.cwd()) in text
        matches = re.findall(r"\[#(\d+)] (.+?) \(id=(\d+)\)", text)
        if not matches:
            # Post decisions are notifications. There is no answer id.
            if "Approved post" in text:
                say("SAW APPROVAL")
            if "Moved post back" in text:
                say("SAW UNDO")
            say("› Ask Codex to do anything")
            continue
        for seq, kind, reply in matches:
            assert seq not in seen and f'"to":{reply},' in text
            seen.add(seq)
            if NOTE in text:
                current = cmd("studio", "read", f"posts/{id_}")
                do("post.words", id=id_, rev=current["rev"], platform="x", text=REVISED)
                if cmd("studio", "read", f"posts/{id_}")["status"] != "needs_you":
                    do("post.ready", id=id_)
                answer = REPLY
            elif SECOND in text:
                answer = RETURN
            elif POST_NOTE in text:
                assert kind == "Post feedback" and f"on post #{id_} " in text
                answer = ANSWERS[POST_NOTE]
            elif BRAND_NOTE in text:
                assert "Change the brand: " + BRAND_NOTE in text
                answer = ANSWERS[BRAND_NOTE]
            elif PIN_NOTE in text:
                assert kind == "Pointed note" and 'selector "h1", occurrence 0' in text
                assert "menu.html" in text and "Roasted on Thursday" in text
                answer = ANSWERS[PIN_NOTE]
            elif REVIEW_NOTE in text:
                assert kind == "Post feedback" and "[Stage markup on " in text and "Pin 1 at (" in text
                answer = ANSWERS[REVIEW_NOTE]
            else:
                raise AssertionError("unexpected request")
            # Use the documented positional JSON spelling in the handoff. Never
            # evaluate the prompt or an arbitrary command from the terminal.
            cmd("studio", "do", "talk.answer", "--as", "codex", json.dumps({"to": int(reply), "text": answer}))
            say(f"WRITEBACK {len(seen)} {seq} {kind}")
        say("› Ask Codex to do anything")


class Lab:
    def __init__(self, folder, project, env, binary, rex):
        self.dir = folder
        self.project = project
        self.env = env
        self.binary = binary
        self.rex = str(Path(shutil.which(rex) or rex).resolve())
        self.config = folder / "init.lua"
        self.config.write_text("")
        self.socket = folder / "s.sock"
        self.env.update(REX_SERVER="unix://" + str(self.socket), REX_AUTOSTART="0",
                        REX_CONFIG=str(self.config), SHELL="/bin/bash", USER="mktg",
                        XDG_CONFIG_HOME=str(folder / "config"), XDG_STATE_HOME=str(folder / "state"),
                        XDG_RUNTIME_DIR=str(folder / "run"), XDG_CACHE_HOME=str(folder / "cache"),
                        PATH=str(Path(self.rex).parent) + ":" + self.env["PATH"])
        for var in ("XDG_RUNTIME_DIR", "XDG_STATE_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"):
            Path(self.env[var]).mkdir(mode=0o700)
        self.listener = self.server = None
        self.studio = self.anchor = None

    def rex_cli(self, *args, result="json"):
        p = subprocess.run([self.rex, "-S", self.env["REX_SERVER"], *args], cwd=self.project,
                           env=self.env, capture_output=True, timeout=12)
        if p.returncode:
            # Use only the short diagnostic, never a captured client frame.
            reason = p.stderr.decode(errors="replace").splitlines()[:2]
            safe = [line[:250] for line in reason if not re.search("token|auth|password|session=|secret", line, re.I)]
            raise AssertionError((args[:2], p.returncode, "Rex command failed", safe))
        if result == "text":
            return p.stdout.decode()
        if result == "bytes":
            return p.stdout
        return json.loads(p.stdout) if p.stdout.strip() else None

    def call(self, block, what, body=None):
        tail = [json.dumps(body)] if body is not None else []
        return self.rex_cli("block", "call", "-s", self.session, "-b", block, what, *tail)

    def capture(self, block):
        return self.rex_cli("capture", "-s", self.session, "-b", block, "--trim", result="text")

    def split(self, anchor, label, *args):
        copy = []
        for var in ("MKTG_PROJECT_ROOT", "MKTG_BROWSER", "STUDIO_PORT", "MKTG_STUDIO_OPEN", "MKTG_STUDIO_UNDO_SECONDS",
                    "REX_SERVER", "HOME", "PATH", "LANG", "TZ"):
            copy += ["--env", var]
        data = self.rex_cli("run", "-s", self.session, "-b", anchor, "--split=right", "--shell=none",
                            "--label", label, "--keep-open", "-c", str(self.project), *copy, "--json", "--", *args)
        return data["block_ids"][0]

    def start_server(self):
        self.log = (self.dir / "server.log").open("w")
        self.server = subprocess.Popen([self.rex, "server", "run", "--listen", self.env["REX_SERVER"],
                                        "--state-dir", self.env["XDG_STATE_HOME"], "--config", self.config,
                                        "--no-fs", "--restore=true"], cwd=self.dir, env=self.env,
                                       stdout=self.log, stderr=subprocess.STDOUT)
        until(self.socket.is_socket, "scratch server")
        info = self.rex_cli("new", "Marketing lab", "--window", "Studio", "--shell=none", "-c", str(self.project),
                            "--json", "--", "/bin/cat")
        self.session = info["session_id"]
        self.anchor = info["initial_windows"][0]["block_ids"][0]
        self.env["REX_SESSION"] = self.session

    def start(self):
        self.start_server()
        self.studio = self.split(self.anchor, "Studio", self.binary, "studio", "--rex", "--project", str(self.project))
        until(lambda: self.ready(), "the Studio window")
        self.start_agent()

    def start_agent(self, before_draft=None):
        wait = ["--wait-for-radar"] if before_draft else []
        self.receiver = self.split(self.anchor, "Agent", sys.executable, "-B", __file__, "agent", self.binary, *wait)
        if before_draft:
            before_draft()
            (self.dir / "radar-ready").touch()
        until(lambda: "NEEDS_YES" in self.capture(self.receiver), "agent to request review")
        # Splitting the window can reset a terminal with no attached client.
        self.call(self.studio, "resize", dict(columns=128, rows=45, cell_width_px=10, cell_height_px=20))
        print("Measured", self.call(self.studio,"size"), flush=True)
        message = self.capture(self.receiver)
        self.post = int(re.search(r"DRAFT (\d+) NEEDS_YES", message)[1])
        assert self.listen()["owed"] == 0

    def listen(self):
        self.listener = subprocess.Popen([self.binary, "cmo", "listen", "--follow", "--as", "codex", "--rex",
                                         self.receiver], cwd=self.project, env=dict(self.env, MKTG_REX_BIN=self.rex),
                                         stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        assert select.select([self.listener.stdout], [], [], 4)[0]
        line = self.listener.stdout.readline()
        assert line, "listener refused start"
        listening = json.loads(line)
        assert listening["kind"] == "listening" and listening["studio"] and listening["rex"] == self.receiver
        return listening

    def ready(self):
        try:
            return self.screen().get("nodes")
        except AssertionError:
            return False

    def stop_listening(self):
        if self.listener:
            self.listener.terminate()
            self.listener.wait(timeout=4)
            self.listener.stdout.close()
            self.listener.stderr.close()
            self.listener = None

    def stop(self, success):
        self.stop_listening()
        if not self.server:
            return
        try:
            if self.studio:
                self.call(self.studio, "write", {"data": "\x03"})
                until(lambda: not list(Path("/dev/shm").glob("mktg-rx-*")), "release of image slots")
        finally:
            self.server.terminate()
            self.server.wait(timeout=8)
            self.log.close()
        warnings = sum(" WARN " in line or " ERROR " in line for line in (self.dir / "server.log").read_text().splitlines())
        print("Scratch server warnings and errors", warnings, flush=True)
        if warnings:
            for line in (self.dir / "server.log").read_text().splitlines():
                if (" WARN " in line or " ERROR " in line) and not re.search("token|auth|password|secret", line, re.I):
                    print(line[-350:])
        if success:
            assert not warnings

    def cmd(self, *args):
        return cli(self.binary, self.project, self.env, *args)

    def screen(self):
        return self.cmd("studio", "read", "screen")

    def input(self, data):
        # Only a Studio terminal receives raw pointer or keyboard events. Agent
        # delivery always uses the real listener and its dialog checks.
        self.call(self.studio, "write", {"data": data.decode()})

    def wait_for_words(self, words, timeout=7):
        def visible():
            screen = self.screen()
            return screen if any(words in n["name"] or words in n["value"] for n in screen["nodes"]) else None
        return until(visible, words[:35], timeout)


if __name__ == "__main__":
    assert sys.argv[1] == "agent"
    agent(sys.argv[2])
