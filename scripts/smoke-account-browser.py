"""Exercise the account opener and identity/context guards with a throwaway HOME and loopback only.

Run under an isolated loopback-only network sandbox (for example, Linux netns or
a macOS loopback-only sandbox-exec profile). Every opener is a stand-in.
No URL, query string, credential or callback is written to the log.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import parse_qs, urlencode, urlsplit


BLOCK = "block:00000000-0000-0000-0000-000000000001"
SESSION = "session:00000000-0000-0000-0000-000000000002"
SERVER = "unix:///tmp/harbor-test.sock"
APPS = {
    "x": ("harbor-local", "/i/oauth2/authorize"),
    "linkedin": ("harbor-local", "/oauth/v2/authorization"),
    "youtube": ("harbor-local.apps.googleusercontent.com", "/o/oauth2/v2/auth"),
}
CANARY = "stand-in-not-a-key"
SYSTEM_OPENER = "open" if sys.platform == "darwin" else "xdg-open"


def browser(name):
    home = Path(os.environ["HOME"])
    mode, place, port = (home / "scenario").read_text().split()
    if name == "terminal-browser":
        assert len(sys.argv) == 3 and sys.argv[1] == "new-tab"
        target = [os.environ["REX_BLOCK"], os.environ.get("REX_SESSION"), os.environ["REX_SERVER"]]
        assert target == [BLOCK, SESSION, SERVER]
    else:
        assert len(sys.argv) == 2 and mode in {"desktop", "operator", "guarded", "busy"}
        if mode in {"operator", "guarded", "busy"}:
            assert os.environ["HARBOR_GRANT_WINDOW"] == "harbor-1"
            assert os.environ["REX_BLOCK"] == BLOCK
    assert not any(k.startswith(("MKTG_", "OSC7577_", "GH_")) for k in os.environ)
    page = urlsplit(sys.argv[-1])
    assert page.scheme == "http" and page.netloc == "127.0.0.1:1"
    assert CANARY not in sys.argv[-1] and page.path == APPS[place][1]
    args = parse_qs(page.query, strict_parsing=True)
    assert not {"access_token", "refresh_token", "client_secret", "code_verifier", "code"} & args.keys()
    assert args["client_id"] == [APPS[place][0]] and args["response_type"] == ["code"]
    if place != "linkedin":
        assert args["code_challenge_method"] == ["S256"] and args["code_challenge"]
    host = "localhost" if place == "linkedin" else "127.0.0.1"
    assert args["redirect_uri"] == [f"http://{host}:{port}/signed-in"]
    assert len(args["state"]) == 1 and args["state"][0]
    with (home / "seen").open("a") as record:
        print(name, mode, place, file=record)
    if mode == "busy":
        print("stand-in opener diagnostic", file=sys.stderr)
        return 1
    if mode == "accepted":
        # A second waiter can check the same request while a tab is starting.
        time.sleep(0.35)
        return 0
    # Explicit denial. The listener must already own the door when we run.
    query = urlencode({"error": "access_denied", "state": args["state"][0]})
    with socket.create_connection(("127.0.0.1", int(port)), timeout=2) as client:
        client.sendall(f"GET /signed-in?{query} HTTP/1.1\r\nHost: {host}:{port}\r\n\r\n".encode())
    return 0


def check(binary, root, place, desktop=False):
    home, project, tools = root / "home", root / "Harbor Coffee", root / "tools"
    home.mkdir()
    (project / "marketing").mkdir(parents=True)
    tools.mkdir()
    # A project file cannot select an opener, a Rex destination or an opener context.
    (project / ".env.local").write_text(
        "MKTG_ACCOUNT_OPENER=system\nMKTG_OPENER_CONTEXT=elsewhere\n"
        "REX_BLOCK=block:elsewhere\nREX_SESSION=session:elsewhere\n"
    )
    for name in ("terminal-browser", "open", "xdg-open"):
        path = tools / name
        path.write_text(f"#!{sys.executable} -B\n" + Path(__file__).read_text())
        path.chmod(0o700)
    with socket.socket() as lease:
        lease.bind(("127.0.0.1", 0))
        port = lease.getsockname()[1]
    prefix = "MKTG_" + place.upper()
    env = {
        "PATH": str(tools), "HOME": str(home), "MKTG_SIGN_IN_PORT": str(port),
        "MKTG_PROJECT_ROOT": str(project), "STUDIO_PORT": "43268", "LANG": "C.UTF-8", "TZ": "UTC",
        prefix + "_CLIENTID": APPS[place][0], prefix + "_CLIENTSECRET": CANARY,
        prefix + "_API": "http://127.0.0.1:1", "GH_TOKEN": CANARY, "OSC7577_TOKEN": CANARY,
    }
    if not desktop:
        env.update(REX_BLOCK=BLOCK, REX_SESSION=SESSION, REX_SERVER=SERVER, SSH_TTY="/dev/pts/1")

    def run(*args, code=0):
        proc = subprocess.run([binary, *args, "--json"], env=env, cwd=project,
                              stdin=subprocess.DEVNULL, capture_output=True, timeout=15)
        assert proc.returncode == code, (place, args[:2], proc.returncode, proc.stdout[:200], proc.stderr[:200])
        assert CANARY.encode() not in proc.stdout + proc.stderr
        assert b"stand-in opener diagnostic" not in proc.stdout + proc.stderr
        assert b"state=" not in proc.stderr and b"code_challenge" not in proc.stderr and b"/oauth" not in proc.stderr
        return json.loads(proc.stdout or proc.stderr)

    def mode(value):
        (home / "scenario").write_text(f"{value} {place} {port}")

    def seen():
        log = home / "seen"
        return log.read_text().splitlines() if log.exists() else []

    if desktop:
        mode("desktop")
        result = run("accounts", "add", place, code=4)
        assert result["error"]["code"] == "CONNECT_FAILED" and "said no" in result["error"]["message"]
        assert seen() == [f"{SYSTEM_OPENER} desktop {place}"]
    else:
        if place == "youtube":
            # Schema exposes --expect-account and invalid identities fail before any sign-in.
            add_schema = next(s for s in run("schema", "accounts")["subcommands"] if s["name"] == "add")
            assert any(f["name"] == "--expect-account" and f["type"] == "string" for f in add_schema["flags"])
            for bad_args in (
                ("accounts", "add", "youtube", "--expect-account", "@harbor", "--dry-run"),
                ("accounts", "add", "x", "--expect-account", "instagram:harbor", "--dry-run"),
                ("accounts", "add", "instagram", "--expect-account", "@", "--dry-run"),
                ("accounts", "list", "--expect-account", "x:1", "--dry-run"),
            ):
                assert run(*bad_args, code=2)["error"]["code"] == "INVALID_ARGS"
            # A direct Instagram route needs a real account first.
            assert run("accounts", "connect", "instagram", "--road", "direct", code=2)["error"]["code"] == "INVALID_ARGS"
            assert run("accounts", "add", "instagram", "--with-key", code=2)["error"]["code"] == "NEEDS_PERSON"
            manual = run("accounts", "connect", "instagram")
            assert manual["road"] == "by-hand" and not manual["opened"] and not manual["link"]
            key = run("accounts", "connect", "discord")
            assert key["state"] == "key" and not key["link"]
            assert not run("accounts", "wait", key["connect"], "--seconds", "0")["opened"]
            assert not seen()
            print("PASS --expect-account schema/refusals and Instagram manual-only check with no browser launch")

        mode("busy")
        run("accounts", "add", place, "--dry-run")
        assert not seen()
        failed = run("accounts", "add", place, code=2)
        assert failed["error"]["code"] == "OPEN_FAILED"
        assert "oauth" not in json.dumps(failed).lower()
        retry = re.fullmatch(r"mktg accounts wait (\S+) --json", failed["next"]["command"])
        assert retry and seen() == ["terminal-browser busy " + place]
        wait = ("accounts", "wait", retry[1])
        for flag in ("--no-open", "--dry-run"):
            pending = run(*wait, "--seconds", "0", flag)
            assert pending["state"] == "waiting" and pending["opened"] is False
        assert seen() == ["terminal-browser busy " + place]

        # Retrying from a changed Rex pane, missing Rex context, or different opener mode must fail closed.
        saved_env = env.copy()
        for mutate in (
            lambda e: e.pop("REX_BLOCK", None),
            lambda e: e.__setitem__("REX_BLOCK", "block:other"),
            lambda e: e.__setitem__("REX_SESSION", "session:other"),
            lambda e: e.__setitem__("REX_SERVER", "unix:///tmp/other.sock"),
            lambda e: e.__setitem__("MKTG_ACCOUNT_OPENER", "system"),
        ):
            env.clear()
            env.update(saved_env)
            mutate(env)
            blocked = run(*wait, "--seconds", "0", code=2)
            assert blocked["error"]["code"] == "OPEN_FAILED" and "original launcher" in blocked["error"]["message"]
            assert not run(*wait, "--seconds", "0", "--no-open")["opened"]
        env.clear()
        env.update(saved_env)
        assert len(seen()) == 1

        # Concurrent waiters in the original Rex context open the tab once.
        mode("accepted")
        with ThreadPoolExecutor(max_workers=3) as pool:
            waiting = list(pool.map(lambda _: run(*wait, "--seconds", "0"), range(3)))
        assert any(w["opened"] for w in waiting)
        assert all(w["state"] == "waiting" and w["link"] == pending["link"] for w in waiting)
        assert run(*wait, "--seconds", "0")["opened"]
        assert seen() == ["terminal-browser busy " + place, "terminal-browser accepted " + place], seen()

        mode("decline")
        denied = run("accounts", "add", place, code=4)
        assert denied["error"]["code"] == "CONNECT_FAILED" and "said no" in denied["error"]["message"]
        assert len(seen()) == 3 and seen()[-1] == "terminal-browser decline " + place

        # Operator launcher with MKTG_ACCOUNT_OPENER=system + MKTG_OPENER_CONTEXT + private PATH wrapper.
        bridge = root / "operator-bin"
        bridge.mkdir(exist_ok=True)
        wrapper = bridge / SYSTEM_OPENER
        wrapper.write_bytes((tools / SYSTEM_OPENER).read_bytes())
        wrapper.chmod(0o700)
        env.update(
            PATH=f"{bridge}:{tools}",
            MKTG_ACCOUNT_OPENER="system",
            MKTG_OPENER_CONTEXT="harbor-1",
            HARBOR_GRANT_WINDOW="harbor-1",
        )
        mode("busy")
        guarded_fail = run("accounts", "add", place, "--with-key", code=2)
        assert guarded_fail["error"]["code"] == "OPEN_FAILED"
        guarded_retry = re.fullmatch(r"mktg accounts wait (\S+) --json", guarded_fail["next"]["command"])
        assert guarded_retry and len(seen()) == 4 and seen()[-1] == f"{SYSTEM_OPENER} busy {place}"

        # Changing operator context or swapping PATH away from the private wrapper refuses retry.
        guarded_env = env.copy()
        for mutate in (
            lambda e: e.pop("MKTG_OPENER_CONTEXT", None),
            lambda e: e.__setitem__("MKTG_OPENER_CONTEXT", "harbor-2"),
            lambda e: e.__setitem__("PATH", str(tools)),
        ):
            env.clear()
            env.update(guarded_env)
            mutate(env)
            blocked = run("accounts", "wait", guarded_retry[1], "--seconds", "0", code=2)
            assert blocked["error"]["code"] == "OPEN_FAILED" and "original launcher" in blocked["error"]["message"]
            assert not run("accounts", "wait", guarded_retry[1], "--seconds", "0", "--no-open")["opened"]
        assert len(seen()) == 4

        # Returning to the exact original launcher context allows the retry.
        env.clear()
        env.update(guarded_env)
        mode("guarded")
        resumed = run("accounts", "wait", guarded_retry[1], "--seconds", "3")
        assert resumed["state"] == "refused" and "said no" in resumed["why"]
        assert len(seen()) == 5 and seen()[-1] == f"{SYSTEM_OPENER} guarded {place}"

        # Unknown MKTG_ACCOUNT_OPENER fails closed without launching any browser.
        env["MKTG_ACCOUNT_OPENER"] = "unknown"
        typo = run("accounts", "add", place, code=2)
        assert typo["error"]["code"] == "OPEN_FAILED" and len(seen()) == 5
        assert not list((home / ".mktg/send/connecting").glob("*.lock"))

    assert not run("accounts", "list")["accounts"]
    assert not run("outbox", "list")["posts"]
    print("PASS", place, "desktop" if desktop else "Rex + SSH, opener fingerprint binding, dry, retry, 3 waiters, operator")


def main():
    if Path(sys.argv[0]).name in {"terminal-browser", "open", "xdg-open"}:
        return browser(Path(sys.argv[0]).name)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("--allow-host-net", action="store_true", help="Allow running outside a Linux lo-only netns (for example, under a macOS loopback-only sandbox-exec profile)")
    args = parser.parse_args()
    binary = args.binary.resolve(strict=True)
    if not __debug__:
        parser.error("Run with Python assertions enabled (no -O)")
    if sys.platform.startswith("linux") and not args.allow_host_net:
        if {name for _, name in socket.if_nameindex()} != {"lo"}:
            parser.error("Run with loopback-only network isolation (or pass --allow-host-net)")
    for place, desktop in [(x, False) for x in APPS] + [("youtube", True)]:
        with tempfile.TemporaryDirectory() as directory:
            check(binary, Path(directory), place, desktop)


if __name__ == "__main__":
    sys.exit(main())
