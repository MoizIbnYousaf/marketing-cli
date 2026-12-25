#!/usr/bin/env python3
"""Exercise both installers in a disposable home with an actual Rex binary."""
import argparse
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "rex"
FILES = ("mktg.lua", "mktg_radar.lua", "mktg-radar", "mktg-radar-open")
ACTIONS = {"mktg_studio_radar", "mktg_studio_pane", "mktg_studio_beside",
           "mktg_studio_tui", "mktg_cmo_feedback"}
HOST = """if rex.plugin then
  rex.plugin{name="com.moiz.mktg", module="custom_radar"}
end
return {}
"""
STANDALONE_BLOCK = """rex.block_type{
  name = "com.moiz.mktg.radar",
  title = "Custom Radar",
}
"""


def run(args, env, expected=0):
    result = subprocess.run(args, env=env, text=True, capture_output=True,
                            cwd=env["HOME"], timeout=15)
    assert result.returncode == expected, (
        args[1:], result.returncode, result.stdout[:300], result.stderr[:300])
    return result.stdout


def browser_stand_in(home, opener, env):
    """Test opener intent. No browser process, sessions or real accounts."""
    browser = home / "browser"
    browser.write_text("""#!/usr/bin/env node
const fs = require("node:fs")
const args = process.argv.slice(2)
fs.appendFileSync("calls", JSON.stringify(args) + "\\n")
if (args[0] === "ls") console.log(fs.readFileSync("tabs", "utf8"))
if (args[0] === "action" && args.includes("eval")) console.log(JSON.stringify("https://x.com/home"))
""")
    browser.chmod(0o700)
    calls, tabs = home / "calls", home / "tabs"
    targets = {"x": "https://x.com/home", "instagram": "https://www.instagram.com/",
               "youtube": "https://www.youtube.com/account", "linkedin": "https://www.linkedin.com/feed/"}
    safe = dict(env, MKTG_TERMINAL_BROWSER=str(browser))
    anchor = "block:00000000-0000-0000-0000-000000000001"
    session = "session:00000000-0000-0000-0000-000000000002"

    def open_tab(name, windows, expected=0):
        calls.write_text("")
        tabs.write_text(json.dumps(dict(browsers=windows)))
        run([opener, name, anchor, session, "", "/bin/false"], safe, expected)
        return [json.loads(row) for row in calls.read_text().splitlines()]

    for name, url in targets.items():
        assert open_tab(name, []) == [["ls", "--json"], ["open", url, "--split", "right", "--size", "0.61"]]
    assert not open_tab("unlisted", [], 1)
    window = dict(key="demo", inCurrentTab=True, tabs=[dict(id=1, url=targets["x"])])
    reuse = open_tab("x", [window])
    assert len(reuse) == 3 and reuse[1][0] == "action" and "--follow" in reuse[1]
    assert reuse[2] == ["action", "--browser", "demo", "--tab", "1", "done"]
    assert open_tab("x", [window, dict(window, key="also")], 1) == [["ls", "--json"]]
    assert open_tab("linkedin", [window])[-1] == ["new-tab", "--browser", "demo", targets["linkedin"]]


def smoke(binary, rex, native):
    def cli(*args, expected=0):
        return json.loads(run([binary, *args, "--json"], env, expected))

    def check(modules, owner):
        init.write_text(modules)
        report = json.loads(run([rex, "config", "check", init, "--json"], env))
        assert report["diagnostics"] == [], report["diagnostics"]
        plugins = report.get("plugins", [])
        assert len(plugins) == int(native), plugins
        if native:
            plugin = plugins[0]
            assert (plugin["name"], plugin["module"], plugin["enabled"]) == (
                "com.moiz.mktg", owner, True), plugin
            assert Path(plugin["module_file"]).resolve() == (config / (owner + ".lua")).resolve()
        actions = [item["name"] for item in report.get("actions", [])]
        expected = ACTIONS if 'require("mktg")' in modules else set()
        assert len(actions) == len(expected) and set(actions) == expected, actions
        return report

    def verify_destinations(except_path=None):
        for path in destinations:
            if path != except_path:
                assert not os.path.lexists(path), path

    with TemporaryDirectory(prefix="mktg-rex-install-") as temp:
        home = Path(temp)
        config = home / "config" / "rex"
        helpers = home / ".local" / "bin"
        env = dict(HOME=temp, PATH=os.environ["PATH"], XDG_CONFIG_HOME=str(config.parent),
                   MKTG_INSTALL_DIR=str(helpers), MKTG_CLI_ROOT=str(ROOT), MKTG_REX_BIN=str(rex))
        destinations = [(config if name.endswith(".lua") else helpers) / name for name in FILES]
        check_only = [SOURCES / "setup-rex.sh", "--check"]
        copy = [SOURCES / "setup-rex.sh", "--copy"]
        run(check_only, env)
        first = cli("setup-rex", "--dry-run")
        assert first["checked"] and first["changed"] and first["snippet"] == 'require("mktg")'
        assert first.get("module") == ("mktg_radar" if native else None)
        assert not config.exists() and not helpers.exists()
        config.mkdir(parents=True)
        helpers.mkdir(parents=True)
        # Standalone block_type definition in any *.lua file suppresses snippet even before init.lua exists.
        standalone = config / "custom_block.lua"
        standalone.write_text(STANDALONE_BLOCK)
        plan_standalone = cli("setup-rex", "--dry-run")
        assert plan_standalone["checked"] and not plan_standalone["snippet"]
        standalone.unlink()

        dotfiles = home / "my-init.lua"
        dotfiles.write_text("-- managed by an external tool\n")
        init = config / "init.lua"
        init.symlink_to(dotfiles)
        original = (init.lstat(), dotfiles.stat())
        # A late collision must leave even the first symlink absent.
        for occupied in destinations:
            for symlink in (False, True):
                if symlink:
                    occupied.symlink_to(home / "missing")
                else:
                    occupied.write_text("local data\n")
                    occupied.chmod(0o700)
                snapshot = occupied.lstat()
                plan = cli("setup-rex", "--dry-run", "--fields", "blocked,changed,links")
                assert plan["blocked"] and not plan["changed"] and "snippet" not in plan
                assert [link["status"] for link in plan["links"]].count("conflict") == 1
                for command in (["setup-rex"], ["setup", "--rex"]):
                    refusal = cli(*command, expected=2)
                    assert "REX_INSTALL_CONFLICT" in json.dumps(refusal)
                    verify_destinations(occupied)
                run(copy, env, 2)
                verify_destinations(occupied)
                assert snapshot.st_ino == occupied.lstat().st_ino
                if symlink:
                    assert occupied.readlink() == home / "missing"
                else:
                    assert occupied.read_text() == "local data\n"
                    assert occupied.stat().st_mode & 0o777 == 0o700
                occupied.unlink()
        applied = cli("setup-rex")
        assert applied["changed"] and applied["initSymlink"] and applied["checked"]
        assert not cli("setup", "--rex")["changed"]
        assert init.lstat().st_ino == original[0].st_ino and init.readlink() == dotfiles
        assert dotfiles.stat().st_mtime_ns == original[1].st_mtime_ns
        assert dotfiles.read_text() == "-- managed by an external tool\n"
        for path in destinations:
            assert path.readlink() == SOURCES / path.name
        init.unlink()
        (config / "existing_marketing.lua").write_text(HOST)
        (config / "custom_radar.lua").write_text("return {}\n")
        studio = 'require("mktg")\n'
        host = "require ('existing_marketing')\n"
        inline_host = 'if rex.plugin then rex.plugin{name="com.moiz.mktg", module="custom_radar"} end\n'
        for modules, owner in ((studio, "mktg_radar"), (host, "custom_radar"),
                               (host + studio, "custom_radar"), (studio + host, "custom_radar"),
                               (studio + inline_host, "custom_radar"),
                               ("-- " + host + studio, "mktg_radar")):
            check(modules, owner)
            result = cli("setup-rex")
            assert result.get("module") == (owner if native else None)
            assert not result["snippet"]
            plan = cli("setup-rex", "--dry-run")
            assert plan.get("module") == result.get("module") and not plan["snippet"]
        for path in destinations:
            path.unlink()
        # Reproduce a host with two independently managed helpers.
        # Conflicts late in the plan must suppress the snippet and both Lua links.
        init.write_text(host)
        for helper in destinations[2:]:
            helper.write_text("owned by the host\n")
            helper.chmod(0o700)
        before = [(p.stat().st_ino, p.stat().st_mtime_ns) for p in destinations[2:]]
        plan = cli("setup-rex", "--dry-run")
        assert plan["blocked"] and not plan["changed"] and not plan["snippet"]
        assert plan.get("module") == ("custom_radar" if native else None)
        assert [link["status"] for link in plan["links"]] == [
            "would-install", "would-install", "conflict", "conflict"]
        assert "REX_INSTALL_CONFLICT" in json.dumps(cli("setup-rex", expected=2))
        run(copy, env, 2)
        assert not any(os.path.lexists(p) for p in destinations[:2])
        assert before == [(p.stat().st_ino, p.stat().st_mtime_ns) for p in destinations[2:]]
        for helper in destinations[2:]:
            assert helper.read_text() == "owned by the host\n"
            assert helper.stat().st_mode & 0o777 == 0o700
            helper.unlink()
        # A check may exit 0 with a warning or broken plugin. Both must
        # roll back this attempt, including the last helper, without leaks.
        invalid = ["error('private test marker')\n"]
        if native:
            invalid.append(
                'if rex.plugin then\n'
                '  rex.plugin{name="com.moiz.mktg", module="custom_radar"}\n'
                '  rex.plugin{name="com.moiz.mktg", module="other_radar"}\n'
                'end\n'
            )
        for extra in invalid:
            init.write_text(studio + extra)
            error = cli("setup-rex", expected=2)
            assert "REX_CONFIG" in json.dumps(error) and "private test marker" not in json.dumps(error)
            verify_destinations()
            run(copy, env, 2)
            verify_destinations()
        if native:
            init.write_text("-- require('mktg')\n" + host)
            (config / "existing_marketing.lua").write_text(HOST.replace("custom_radar", "missing_radar"))
            error = cli("setup-rex", expected=2)
            assert "REX_CONFIG" in json.dumps(error)
            verify_destinations()
            (config / "existing_marketing.lua").write_text(HOST)
        init.write_text(studio)
        run(copy + ["--dry-run"], env)
        verify_destinations()
        run(copy, env)
        run(copy, env)
        for path in destinations:
            assert not path.is_symlink() and path.read_bytes() == (SOURCES / path.name).read_bytes()
        check(studio + host, "custom_radar")
        check(host + studio, "custom_radar")
        browser_stand_in(home, helpers / "mktg-radar-open", env)
    print("PASS", "native" if native else "actions", "preflight, symlink, rollback, module, diagnostics, copy")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mktg", type=Path, default=ROOT / "blood/bin/mktg")
    parser.add_argument("--rex", required=True, type=Path)
    parser.add_argument("--native", action="store_true", help="Require exactly one enabled radar plugin")
    args = parser.parse_args()
    smoke(args.mktg.absolute(), args.rex.absolute(), args.native)
