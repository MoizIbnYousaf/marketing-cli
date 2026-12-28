#!/usr/bin/env python3
"""Exercise mktg setup-rex and rex/setup-rex.sh in a disposable home with a real Rex binary."""
import argparse
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "rex"
FILES = ("mktg.lua", "mktg_radar.lua", "mktg-radar", "mktg-radar-open")
OWN_OWNERS = {"mktg rex-plugin", "mktg_radar"}
HOST = """if rex.plugin then
  rex.plugin{name="com.moiz.mktg", module="custom_studio"}
end
return {}
"""
HOST_CMD = """if rex.plugin then
  rex.plugin{name="com.moiz.mktg", command={"/usr/local/bin/mktg", "rex-plugin"}}
end
return {}
"""
STANDALONE_STUDIO_BLOCK = """rex.block_type{
  name = "com.moiz.mktg.studio",
  title = "Custom Studio",
}
"""
STANDALONE_LEGACY_BLOCK = """rex.block_type{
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


def plugin_owner(plugin, config):
    """Return the active plugin owner ('mktg rex-plugin' for command plugins, else Lua module name)."""
    module = plugin.get("module")
    if module:
        assert Path(plugin["module_file"]).resolve() == (config / (module + ".lua")).resolve(), plugin
        return module
    program = plugin.get("program")
    if program:
        assert Path(program).is_file(), plugin
        return "mktg rex-plugin"
    raise AssertionError(f"plugin lacks both module and program: {plugin}")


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
    def cli(*args, expected=0, extra_env=None):
        run_env = env if extra_env is None else dict(env, **extra_env)
        return json.loads(run([binary, *args, "--json"], run_env, expected))

    def check(modules, expected_owner):
        init.write_text(modules)
        report = json.loads(run([rex, "--autostart=false", "config", "check", init, "--json"], env))
        assert report["diagnostics"] == [], report["diagnostics"]
        plugins = report.get("plugins", [])
        assert len(plugins) == int(native), plugins
        actual_owner = None
        if native:
            plugin = plugins[0]
            assert plugin["name"] == "com.moiz.mktg" and plugin["enabled"] is True, plugin
            actual_owner = plugin_owner(plugin, config)
            if expected_owner == "__own__":
                assert actual_owner in OWN_OWNERS, (actual_owner, plugin)
            else:
                assert actual_owner == expected_owner, (actual_owner, expected_owner, plugin)
        actions = [item["name"] for item in report.get("actions", [])]
        if 'require("mktg")' in modules:
            assert len(actions) >= 3 and len(actions) == len(set(actions)), actions
            assert all(name.startswith("mktg_") for name in actions), actions
        else:
            assert actions == [], actions
        return report, actual_owner

    def verify_destinations(except_path=None):
        for path in destinations:
            if path != except_path:
                assert not os.path.lexists(path), path

    with TemporaryDirectory(prefix="mktg-rex-install-") as temp:
        home = Path(temp)
        config = home / "config" / "rex"
        helpers = home / ".local" / "bin"
        env = dict(
            HOME=temp,
            PATH=os.environ["PATH"],
            XDG_CONFIG_HOME=str(config.parent),
            MKTG_INSTALL_DIR=str(helpers),
            MKTG_CLI_ROOT=str(ROOT),
            MKTG_REX_BIN=str(rex),
            MKTG_BIN=str(binary),
        )
        # Fallback env forces Lua mktg_radar mode for setup-rex.sh compatibility checks.
        env_fallback = dict(env, MKTG_BIN=str(home / "no-such-mktg"))
        destinations = [(config if name.endswith(".lua") else helpers) / name for name in FILES]
        check_only = [SOURCES / "setup-rex.sh", "--check"]
        copy = [SOURCES / "setup-rex.sh", "--copy"]

        run(check_only, env_fallback)
        first = cli("setup-rex", "--dry-run")
        assert first["checked"] and first["changed"] and first["snippet"] == 'require("mktg")'
        assert first.get("verifyCommand") == "rex config check --json"
        if native:
            assert first.get("module") == "mktg rex-plugin", first
        else:
            assert first.get("module") is None, first
        fallback_plan = cli("setup-rex", "--dry-run", extra_env=dict(MKTG_BIN=str(home / "no-such-mktg")))
        assert fallback_plan["checked"] and fallback_plan["changed"]
        if native:
            assert fallback_plan.get("module") in OWN_OWNERS, fallback_plan
        assert not config.exists() and not helpers.exists()

        config.mkdir(parents=True)
        helpers.mkdir(parents=True)
        # Standalone com.moiz.mktg.studio, legacy com.moiz.mktg.radar, or compiled plugin
        # definitions in any *.lua file suppress snippet even before init.lua exists.
        for marker_name, marker_src in (
            ("custom_studio.lua", STANDALONE_STUDIO_BLOCK),
            ("custom_legacy.lua", STANDALONE_LEGACY_BLOCK),
            ("custom_cmd.lua", HOST_CMD),
        ):
            standalone = config / marker_name
            standalone.write_text(marker_src)
            plan_standalone = cli("setup-rex", "--dry-run")
            assert plan_standalone["checked"] and not plan_standalone["snippet"], (marker_name, plan_standalone)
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
                run(copy, env_fallback, 2)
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
        (config / "custom_studio.lua").write_text("return {}\n")
        studio = 'require("mktg")\n'
        host = "require ('existing_marketing')\n"
        inline_host = 'if rex.plugin then rex.plugin{name="com.moiz.mktg", module="custom_studio"} end\n'
        for modules, expected_owner in (
            (studio, "__own__"),
            (host, "custom_studio"),
            (host + studio, "custom_studio"),
            (studio + host, "custom_studio"),
            (studio + inline_host, "custom_studio"),
            ("-- " + host + studio, "__own__"),
        ):
            _, actual_owner = check(modules, expected_owner)
            result = cli("setup-rex")
            assert result.get("module") == (actual_owner if native else None), (result, actual_owner)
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
        assert plan.get("module") == ("custom_studio" if native else None)
        assert [link["status"] for link in plan["links"]] == [
            "would-install", "would-install", "conflict", "conflict"]
        assert "REX_INSTALL_CONFLICT" in json.dumps(cli("setup-rex", expected=2))
        run(copy, env_fallback, 2)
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
                '  rex.plugin{name="com.moiz.mktg", module="custom_studio"}\n'
                '  rex.plugin{name="com.moiz.mktg", module="other_studio"}\n'
                'end\n'
            )
        for extra in invalid:
            init.write_text(studio + extra)
            error = cli("setup-rex", expected=2)
            assert "REX_CONFIG" in json.dumps(error) and "private test marker" not in json.dumps(error)
            verify_destinations()
            run(copy, env_fallback, 2)
            verify_destinations()
        if native:
            init.write_text("-- require('mktg')\n" + host)
            (config / "existing_marketing.lua").write_text(HOST.replace("custom_studio", "missing_studio"))
            error = cli("setup-rex", expected=2)
            assert "REX_CONFIG" in json.dumps(error)
            verify_destinations()
            (config / "existing_marketing.lua").write_text(HOST)

        init.write_text(studio)
        run(copy + ["--dry-run"], env_fallback)
        verify_destinations()
        run(copy, env_fallback)
        run(copy, env_fallback)
        for path in destinations:
            assert not path.is_symlink() and path.read_bytes() == (SOURCES / path.name).read_bytes()
        check(studio + host, "custom_studio")
        check(host + studio, "custom_studio")
        browser_stand_in(home, helpers / "mktg-radar-open", env)
    print("PASS", "native" if native else "actions", "preflight, symlink, rollback, plugin, diagnostics, copy")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mktg", type=Path, default=ROOT / "blood/bin/mktg")
    parser.add_argument("--rex", required=True, type=Path)
    parser.add_argument("--native", action="store_true", help="Require exactly one enabled com.moiz.mktg plugin")
    args = parser.parse_args()
    smoke(Path(os.path.abspath(args.mktg)), Path(os.path.abspath(args.rex)), args.native)
