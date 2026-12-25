"""Extra checks for the native Rex actions and custom block in a disposable server."""

import json
import os
from pathlib import Path
import shlex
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

    def check_resume(self, project, mode, page=None):
        def chosen():
            records = self.call(self.studio, "program_resume_records").get("records", [])
            return next((r for r in records if r.get("chosen")), None)

        report = until(chosen, "signed Studio resume record")
        child = self.call(self.studio, "process")["child"]
        assert child["cwd"] == str(project) and child["argv0"] == str(self.binary)
        assert Path(child["path"]).samefile(self.binary)
        assert report["owner"]["pid"] == child["pid"]
        command = ["mktg", "studio", mode, "--project", str(project)]
        if page:
            command.extend(["--page", page])
        assert report["command"] == command
        # API 31 only reports the executable in process. Newer Rex exposes it
        # in the signed resume record too.
        if "program_path" in report:
            assert Path(report["program_path"]).samefile(self.binary)
        if project.is_relative_to(self.env["HOME"]):
            assert report.get("trusted") and report["rule"] == "mktg_studio", report.get("untrusted_reason")
        else:
            assert not report.get("trusted") and report["untrusted_reason"] == "no_rule"

    def check_home_launches(self):
        # A login argv[0] can make a correctly signed command ineligible for
        # restore. Exercise the actual palette layouts and the home-only rule.
        home_project = Path(self.env["HOME"]) / "Harbor Coffee"
        home_project.mkdir()
        launches = [("mktg_studio_beside", "--rex"), ("mktg_studio_pane", "--rex"),
                    ("mktg_studio_tui", "--tui")]
        if not self.native and not self.mirror:
            launches.append(("mktg_studio_radar", "--tui"))
        for action, mode in launches:
            opened = self.action(action, "project=" + str(home_project))
            self.studio = opened["block_ids"][0]
            self.check_resume(home_project, mode)
            self.call(self.studio, "write", {"data": "\x03"})
            until(lambda: self.studio not in str(self.rex_cli("block", "ls", "-s", self.session, "--json")),
                  "close home Studio")
            self.studio = None
        print("PASS trusted split, tab and TUI resume with the original program and owner", flush=True)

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
        self.check_home_launches()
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
            self.check_resume(self.project, "--rex")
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
        if self.native:
            self.check_preview_recovery()
            self.check_busy_preview()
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

    def wait_for_preview(self, target, state="opened"):
        def completed():
            preview = self.status().get("preview") or {}
            return preview if preview.get("target") == target and preview.get("state") != "opening" else None

        result = until(completed, target + " preview")
        assert result["state"] == state, result
        return result

    def temporary_radar(self, program, hint):
        opts = dict(mktg=str(program), opener="/bin/false", project=str(self.project),
                    session=self.session, studio=hint)
        result = self.rex_cli("block", "new", "-s", self.session, "-b", self.anchor, "--json",
                              "com.moiz.mktg.radar", json.dumps(opts))
        self.radar = result.get("block_id") or result["block_ids"][0]
        self.resize(49, 66)

    def check_preview_recovery(self):
        # The anchor is a different program. Only the signed Studio is eligible.
        # A rejected page command must stay visible after the focus event.
        temporary = self.dir / "mktg"
        temporary.symlink_to("/bin/false")
        self.temporary_radar(temporary, self.anchor)
        self.call(self.radar, "open_preview", {"target": "review"})
        failure = self.wait_for_preview("review", "failed")
        assert failure["note"] == "Could not open that Studio view"
        until(lambda: failure["note"] in self.capture(self.radar), "visible page error")
        assert self.screen()["page"] == "/" and self.focused() == self.studio
        assert "Retry" in self.capture(self.radar)
        (self.output / "radar-retry-49x66.vt").write_bytes(self.vt())
        self.resize(30, 14)
        until(lambda: self.capture(self.radar).rstrip("\r\n").endswith("  View unavailable  ↵ Retry"),
              "compact retry")
        (self.output / "radar-retry-30x14.vt").write_bytes(self.vt())
        before = self.vt()
        self.click(25, 13, "move")
        until(lambda: self.vt() != before, "retry hover")
        assert self.status()["preview"] == failure and self.screen()["page"] == "/"
        temporary.unlink()
        temporary.symlink_to(self.binary)
        self.click(25, 13, "press")
        self.wait_for_preview("review")
        until(lambda: self.screen()["page"] == "/review", "retry selected page")
        assert self.focused() == self.studio and not self.status().get("note")
        assert "Retry" not in self.capture(self.radar)
        self.wait_for_count(3)
        assert self.status()["online"]
        (self.output / "radar-recovered-30x14.vt").write_bytes(self.vt())
        self.close_radar()

        self.temporary_radar(temporary, self.studio)
        old, self.studio = self.studio, None
        self.call(old, "write", {"data": "\x03"})
        until(lambda: old not in str(self.rex_cli("block", "ls", "-s", self.session, "--json")),
              "closed Studio destination")
        # A failed split has no caller left to catch a raised Lua error.
        temporary.unlink()
        self.call(self.radar, "open_preview", {"target": "calendar"})
        failure = self.wait_for_preview("calendar", "failed")
        assert failure["note"] == "Could not open a Studio pane"
        until(lambda: failure["note"] in self.capture(self.radar), "visible launch error")
        self.close_radar()

        self.temporary_radar(self.binary, old)
        self.call(self.radar, "open_preview", {"target": "calendar"})
        self.wait_for_preview("calendar")
        self.studio = self.focused()
        assert self.studio not in (old, self.radar, self.anchor)
        until(self.ready, "reopened Studio")
        self.check_resume(self.project, "--rex", "/calendar")
        assert self.screen()["page"] == "/calendar"
        home = self.action("mktg_studio_beside", "page=/")
        assert home["reused"] and home["block_ids"] == [self.studio]
        until(lambda: self.screen()["page"] == "/", "reused Studio")
        self.close_radar()
        print("PASS rejected page, narrow retry, wrong hint, failed split, closed destination and exact pane reuse",
              flush=True)

    def check_busy_preview(self):
        # Hold only the first screen.open. Status and a change of destination
        # must still work while the program is waiting for the page command.
        script = self.dir / "slow-page"
        commands = self.dir / "page-requests"
        gate = self.dir / "continue-page"
        os.mkfifo(gate, 0o600)
        script.write_text(f"""#!/bin/sh
set -eu
log={shlex.quote(str(commands))}
if [ "$1 $2 $3" = "studio do screen.open" ]; then
    if [ ! -e "$log" ]; then
        echo requested > "$log"
        read -r reply < {shlex.quote(str(gate))}
    else
        echo requested >> "$log"
    fi
fi
exec {shlex.quote(str(self.binary))} "$@"
""")
        script.chmod(0o700)
        self.temporary_radar(script, self.studio)
        with gate.open("r+b", buffering=0) as release:
            try:
                self.call(self.radar, "open_preview", {"target": "review"})
                until(commands.exists, "held Studio page command")
                for target in ("leads", "calendar"):
                    assert self.status()["preview"]["state"] == "opening"
                    assert self.call(self.radar, "open_preview", {"target": target})["opened"]
                assert self.status()["preview"] == {"target": "calendar", "state": "opening"}
                assert commands.read_text().splitlines() == ["requested"]
            finally:
                release.write(b"ok\n")
        self.wait_for_preview("calendar")
        until(lambda: self.screen()["page"] == "/calendar", "latest request")
        assert self.focused() == self.studio and self.status()["selected"] == "calendar"
        assert commands.read_text().splitlines() == ["requested", "requested"]
        self.close_radar()
        self.action("mktg_studio_beside", "page=/")
        until(lambda: self.screen()["page"] == "/", "home after overlapping requests")
        print("PASS live status during a blocked command and only the newest queued page", flush=True)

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
        self.wait_for_preview("calendar")
        self.key("j")
        self.key("enter")
        until(lambda: self.screen()["page"] == "/results", "Command Center from keyboard")
        self.wait_for_preview("results")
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
            assert self.status()["selected"] == paths[-1][0]
            self.wait_for_preview(paths[-1][0])
        assert not self.call(self.radar, "open_preview", dict(target="unlisted"))["opened"]
        assert self.call(self.radar, "open_preview", dict(target="cmo"))["opened"]
        assert self.focused() == self.receiver
        assert self.status()["selected"] == "cmo"
        self.rex_cli("api", "call", "server.plugin_restart", '{"name":"com.moiz.mktg"}')
        until(lambda: "Review Stage" in self.capture(self.radar), "restore after open_preview")
        assert self.status()["selected"] == "cmo" and self.focused() == self.receiver
        assert not self.status().get("preview")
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
