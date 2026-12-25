"""Extra checks for the native Rex actions and custom block in a disposable server."""

import json
import os
from pathlib import Path
import subprocess
import termios
from time import monotonic, sleep

from rex_lab import Lab, until


class RadarLab(Lab):
    def configure(self, output, native, mirror):
        self.output = output
        self.native, self.mirror = native, mirror
        self.env.update(MKTG_CLI_ROOT=str(Path(__file__).resolve().parents[1]),
                        MKTG_INSTALL_DIR=str(Path(self.env["HOME"]) / ".local" / "bin"), MKTG_REX_BIN=self.rex,
                        MKTG_BIN=str(self.binary), MKTG_REX_OPENER="/bin/false")
        self.env.pop("MKTG_PROJECT_ROOT", None)
        if mirror:
            self.env.pop("MKTG_REX_OPENER")
            self.env.update(MKTG_REX_11_BIN=str(mirror.absolute()), MKTG_TERMINAL_BROWSER="/bin/false")
        install = self.cmd("setup-rex")
        assert install["checked"] and not install["blocked"] and install["changed"]
        assert install.get("module") == ("mktg_radar" if native else None)
        self.config = Path(install["initPath"])
        assert self.config.is_relative_to(self.dir)
        self.env["REX_CONFIG"] = str(self.config)
        self.config.write_text(install["snippet"] + '.setup{mktg=' + json.dumps(str(self.binary)) +
                               ',opener="/bin/false",beside_key="ctrl+alt+u",tab_key="ctrl+alt+y"}' + "\n")
        assert self.cmd("setup-rex")["checked"]

    def action(self, name, *args):
        return self.rex_cli("do", "-s", self.session, "-b", self.anchor, name, *args, "--json")

    def check_exclusive(self):
        # Check the CLI too. Palette launches take a different path and focus
        # the first pane, so they cannot prove exclusive ownership on their own.
        master, slave = os.openpty()
        try:
            termios.tcsetwinsize(slave, (24, 80))
            before = termios.tcgetattr(slave)
            result = subprocess.run([self.binary, "studio", "--rex", "--project", str(self.project)],
                                    cwd=self.project, env=self.env, stdin=slave, stdout=slave,
                                    stderr=subprocess.PIPE, timeout=5)
            assert result.returncode == 1 and b"open for this project already" in result.stderr
            assert termios.tcgetattr(slave) == before
        finally:
            os.close(slave)
            os.close(master)
        assert self.ready(), "second launch disturbed the first Studio"

    def start(self):
        self.start_server()
        # Without an owner or OSC 7, use the project of the foreground
        # process. The server starts in a different directory on purpose.
        launches = ("mktg_studio_pane", "mktg_studio_beside") * 3
        seen = set()
        for index, key in enumerate(launches):
            opened = self.action(key)
            self.studio = opened["block_ids"][0]
            assert self.studio not in seen, "focused a closing Studio"
            seen.add(self.studio)
            until(lambda: self.ready(), key)
            process = self.call(self.studio, "process")["child"]
            assert process["cwd"] == str(self.project) and process["name"] == self.binary.name
            until(lambda: "3 posts need you" in json.dumps(self.call(self.studio, "program_status")),
                  "initial approvals")
            if index + 1 < len(launches):
                # Reopen as soon as the terminal is restored. Disk and HTTP
                # shutdown may still hold the old window lock at this point.
                assert list(Path("/dev/shm").glob("mktg-rx-*"))
                self.call(self.studio, "write", {"data": "\x03"})
                deadline = monotonic() + 3
                while list(Path("/dev/shm").glob("mktg-rx-*")):
                    assert monotonic() < deadline, "Studio did not release the frame pool"
                    sleep(.001)
                self.studio = None
        self.check_exclusive()
        print("PASS six rapid window and split launches, shell=none, project cwd and exclusive owner", flush=True)
        reused = self.action("mktg_studio_beside", "page=/")
        assert reused["reused"] and reused["block_ids"] == [self.studio]
        types = self.rex_cli("block", "types", "--json")
        assert ("com.moiz.mktg" in str(types)) == self.native
        self.start_agent(self.open_radar if self.native or self.mirror else None)
        if self.native:
            self.wait_for_count(4)
            self.walkthrough()
        if self.mirror:
            self.wait_for_count(4)
            self.mirror_walkthrough()

    def open_radar(self):
        result = self.action("mktg_studio_radar", "studio=" + self.studio, "cmo=" + self.receiver,
                             "split=left", "theme=night")
        self.radar = result["block_ids"][0]
        self.resize(49, 66)
        self.wait_for_count(3)

    def mirror_walkthrough(self):
        until(lambda: "Review Stage" in self.capture(self.radar), "the private preview")
        files = list(Path(self.env["XDG_RUNTIME_DIR"]).glob("mktg-radar-*/server.log"))
        assert len(files) == 1
        self.private_log = files[0]
        assert (self.private_log.parent / "rex.sock").is_socket()
        self.resize(49, 66)
        self.save("mirror-dark")
        self.key("t")
        until(lambda: self.vt() != (self.output / "mirror-dark.vt").read_bytes(), "mirror palette")
        self.save("mirror-light")
        # Real SGR on the host, then a zero-based block.event on the private server.
        lines = self.capture(self.radar).splitlines()
        y = next(i for i, line in enumerate(lines) if "Calendar" in line)
        x = lines[y].index("Calendar")
        before = self.vt()
        self.call(self.radar, "write", dict(data=f"\033[<35;{x+1};{y+1}M"))
        until(lambda: self.vt() != before, "mirror hover")
        assert self.screen()["page"] == "/"
        self.call(self.radar, "write", dict(data=f"\033[<0;{x+1};{y+1}M\033[<0;{x+1};{y+1}m"))
        until(lambda: self.screen()["page"] == "/calendar", "mirror click")
        for key, path in [("v", "/review"), ("c", "/calendar"), ("d", "/results"), ("e", "/leads"),
                          ("m", "/made"), ("b", "/brand"), ("a", "/accounts"), ("s", "/")]:
            self.key(key)
            try:
                until(lambda: self.screen()["page"] == path, "mirrored jump to " + path)
            except AssertionError:
                print("Mirror status", self.capture(self.radar).strip().splitlines()[-1][:95])
                raise
            assert self.focused() == self.studio
        self.key("o")
        until(lambda: self.focused() == self.receiver, "explicit CMO pane")
        print("PASS 1.0 bridge, private block, hover, click, palette, 8 Studio routes and agent focus", flush=True)

    def resize(self, columns, rows):
        self.call(self.radar, "resize", dict(columns=columns, rows=rows))

    def status(self):
        return self.call(self.radar, "status")

    def wait_for_count(self, count):
        if self.mirror:
            until(lambda: f"{count} posts need you" in self.capture(self.radar), "mirrored count " + str(count), 8)
            print("PASS mirrored radar event", count, "pending", flush=True)
        if self.native:
            until(lambda: self.status().get("pending") == count, "radar count " + str(count), 4)
            assert self.status()["state"] == "blocked"
            print("PASS native radar event", count, "pending", flush=True)

    def vt(self):
        return self.rex_cli("capture", "-s", self.session, "-b", self.radar,
                            "--format", "vt", result="bytes")

    def save(self, name):
        vt = self.vt()
        plain = self.capture(self.radar)
        assert "Harbor Coffee" in plain and "4 posts need you" in plain, name
        (self.output / (name + ".vt")).write_bytes(vt)
        (self.output / (name + ".txt")).write_text(plain)

    def key(self, key):
        self.rex_cli("send-key", "-s", self.session, "-b", self.radar, key, result="text")

    def click(self, x, y, kind):
        # The wire uses action=motion and zero-based cells. Lua gets
        # kind=move and one-based coordinates. Sending kind would press.
        payload = dict(x=x, y=y, action="motion" if kind == "move" else kind, button="left")
        event = dict(session_id=self.session, block_id=self.radar, event=dict(type="mouse", payload=payload))
        self.rex_cli("api", "call", "block.event", json.dumps(event))

    def focused(self):
        view = self.rex_cli("api", "call", "session.view", json.dumps({"session_id": self.session}))
        return next(w.get("focused_block_id") for w in view["windows"]
                    if w["window_id"] == view["active_window_id"])

    def walkthrough(self):
        until(lambda: self.status().get("cmo_state") == "listening", "CMO listener in the radar")
        state = self.status()
        assert state["online"] and state["scheduled"] == 3 and state["next_due"]
        for theme in ("night", "day"):
            if self.status()["theme"] != theme:
                self.key("t")
                until(lambda: self.status()["theme"] == theme, theme + " theme")
            for w, h in ((49, 66), (94, 38), (42, 42), (76, 17), (30, 14)):
                self.resize(w, h)
                self.save(f"radar-{theme}-{w}x{h}")
        self.resize(49, 66)
        self.key("j")
        until(lambda: self.status()["selected"] == "review", "next")
        self.key("k")
        until(lambda: self.status()["selected"] == "studio", "previous")
        self.key("z")
        until(lambda: self.status()["expanded"], "expand")
        self.save("radar-expanded")
        state = self.call(self.radar, "focus", dict(target="review"))
        assert state["selected"] == "review" and state["theme"] == "day"
        self.rex_cli("api", "call", "server.plugin_restart", '{"name":"com.moiz.mktg"}')
        until(lambda: "Review Stage" in self.capture(self.radar), "plugin restore")
        after = self.status()
        for field in ["selected", "theme", "expanded", "pending", "project"]:
            assert state[field] == after[field], field
        self.key("z")
        self.key("g")
        until(lambda: self.status()["selected"] == "studio" and not self.status()["expanded"], "home")
        self.key("r")
        self.resize(49, 66)
        before = self.vt()
        lines = self.capture(self.radar).splitlines()
        y = next(i for i, line in enumerate(lines) if "Calendar" in line)
        x = lines[y].index("Calendar")
        self.click(x, y, "move")
        until(lambda: self.vt() != before, "hover")
        assert self.status()["selected"] == "studio" and self.screen()["page"] == "/"
        self.save("radar-hover")
        self.click(x, y, "press")
        until(lambda: self.screen()["page"] == "/calendar", "Calendar from mouse")
        self.key("j")
        self.key("enter")
        until(lambda: self.screen()["page"] == "/results", "Command Center from keyboard")
        paths = [("review", "/review"), ("calendar", "/calendar"), ("results", "/results"),
                 ("leads", "/leads"), ("made", "/made"), ("brand", "/brand"),
                 ("accounts", "/accounts"), ("studio", "/")]
        # Exercise both an external RPC and a user jumping from the radar.
        # Rex can be saving selection state in the middle of these bursts.
        for from_radar in (False, True):
            for key, path in paths:
                if from_radar:
                    self.rex_cli("api", "call", "session.focus_block",
                                 json.dumps(dict(session_id=self.session, block_id=self.radar)))
                    assert self.focused() == self.radar
                result = self.call(self.radar, "open_preview", dict(target=key))
                assert result == {"target": key, "opened": True}, (key, result)
                until(lambda: self.screen()["page"] == path, key)
                assert self.focused() == self.studio
        assert not self.call(self.radar, "open_preview", dict(target="unlisted"))["opened"]
        assert self.call(self.radar, "open_preview", dict(target="cmo"))["opened"]
        assert self.focused() == self.receiver
        print("PASS native block, status, selection, restart, hover, click, 8 Studio routes and CMO focus", flush=True)

    def close_radar(self):
        if self.native or self.mirror:
            if self.mirror:
                errors = sum(" WARN " in line or " ERROR " in line
                             for line in self.private_log.read_text().splitlines())
                print("Private server warnings and errors", errors, flush=True)
                assert not errors
            self.key("q")
            until(lambda: self.radar not in str(self.rex_cli("block", "ls", "-s", self.session, "--json")),
                  "close only the radar")
            if self.mirror:
                assert not self.private_log.parent.exists()
