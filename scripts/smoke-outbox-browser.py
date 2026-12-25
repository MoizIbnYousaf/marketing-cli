"""Prove one-post browser handoffs in the real CLI and Studio with temporary, local data."""
import argparse
from datetime import datetime, timezone
import importlib.util
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import socket
import subprocess
import tempfile
import time


def driver():
    spec = importlib.util.spec_from_file_location("lab", Path(__file__).with_name("smoke-rex.py"))
    lab = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(lab)
    return lab


def operator(root, env):
    # No system opener, clipboard or live browser. Fail if a URL contains any of the approved copy.
    shim = root / "programs"
    shim.mkdir()
    (shim / "terminal-browser").write_text("""#!/bin/sh
set -eu
test "$#" = 2 && test "$1" = new-tab || exit 14
test "$REX_BLOCK" = block:00000000-0000-0000-0000-000000000001 || exit 15
test "$REX_SESSION" = session:00000000-0000-0000-0000-000000000002 || exit 16
test -z "$(env | grep -E '^(OSC7577_|MKTG_|TEST_PRIVATE)' || true)" || exit 17
case "$2" in
  'https://x.com/intent/post?text=') site=x ;;
  'https://www.instagram.com/') site=instagram ;;
  'https://www.youtube.com/upload') site=youtube ;;
  'https://www.linkedin.com/feed/') site=linkedin ;;
  *) exit 18 ;;
esac
echo "$site" >> "$HOME/opened"
test ! -e "$HOME/fail-open"
""")
    for other in ("wl-copy", "xclip", "xdg-open", "open", "pbcopy"):
        (shim / other).write_text('#!/bin/sh\ntouch "$HOME/other-opener"\nexit 19\n')
    for p in shim.iterdir():
        p.chmod(0o700)
    env.update(PATH=f"{shim}:{env['PATH']}", TEST_PRIVATE="fake",
               REX_BLOCK="block:00000000-0000-0000-0000-000000000001",
               REX_SESSION="session:00000000-0000-0000-0000-000000000002")


def seed(home, project, number, state, platform):
    ident = f"20260101-{number:010x}"
    stamp = "2026-01-01T12:00:00.000Z"
    folder = home / ".mktg/send/outbox" / ident
    folder.mkdir(parents=True)
    post = dict(version=1, id=ident, project=str(project), campaign=f"harbor-{number}",
                platform=platform, state=state, account=dict(id=platform + ":1", name="@harbor"),
                draft=dict(text=f"Sample {number} #tea & bread", media=[], title=None,
                           options={"privacy": "public"} if platform == "youtube" else {}),
                sendAt=stamp, createdAt=stamp, changedAt=stamp, nextTryAt=None,
                mayBeOut=state == "unclear", detail="Provider declined." if state == "failed" else None)
    (folder / "post.json").write_text(json.dumps(post))
    return ident


def exercise(root, binary):
    lab = driver()
    pane = lab.Terminal(binary, root, (147, 66, 1323, 1320), 0, "s", "/", seed=False)
    home = Path(pane.env["HOME"])
    operator(root, pane.env)
    log = home / "opened"

    def run(*args, ambient=None, expect=True):
        p = subprocess.run([binary, *args, "--json"], cwd=pane.project, env=ambient or pane.env,
                           capture_output=True, timeout=25)
        res = json.loads(p.stdout or p.stderr)
        if expect:
            assert not p.returncode and "error" not in res, (args[:3], p.returncode, res.get("error", {}).get("message"))
        return p.returncode, res

    def act(verb, body, *more, expect=True, agent="codex"):
        rc, reply = run("studio", "do", verb, "--as", agent, "--input", json.dumps(body), *more, expect=expect)
        if not expect:
            assert rc and "error" in reply, (verb, rc)
        return reply

    def contents(ident):
        return (home / ".mktg/send/outbox" / ident / "post.json").read_bytes()

    def check(ident, expected, *flags, expect=True):
        rc, body = run("outbox", "browser", ident, *flags, expect=expect)
        if not expect:
            assert rc and "error" in body
            return
        assert body["opened"] is expected and not body["copied"]
        assert body["handoff"]["expectedAccount"] == "@harbor"
        assert not body["handoff"]["automaticRetry"] and body["handoff"]["receiptRequired"]
        assert body["next"]["who"] == "agent" and "#tea" not in body["link"]
        return body

    # CLI preview does not require Rex. A real attempt without an anchor does not change the post.
    side = seed(home, pane.project, 1, "sign-in", "instagram")
    first = seed(home, pane.project, 2, "failed", "x")
    unsure = seed(home, pane.project, 3, "unclear", "youtube")
    other = seed(home, root, 4, "failed", "x")
    blocked = seed(home, pane.project, 5, "failed", "linkedin")
    reuse = seed(home, pane.project, 6, "sign-in", "youtube")
    original = contents(side)
    check(side, False, "--dry-run")
    outside = {k: v for k, v in pane.env.items() if k not in ("REX_BLOCK", "REX_SESSION")}
    assert run("outbox", "browser", side, ambient=outside, expect=False)[0]
    for ident in (unsure, other):
        check(ident, False, expect=False)
    assert contents(side) == original and not log.exists()
    print("PASS dry run, missing Rex, wrong project and uncertain delivery all leave the post alone", flush=True)

    # Two independent clients must see at most one handoff and a durable stop in the outbox.
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: run("outbox", "browser", side, expect=False), range(2)))
    assert len([1 for rc, _ in results if not rc]) == 1 and log.read_text().splitlines() == ["instagram"]
    held = json.loads(contents(side))
    assert held["state"] == "yours" and held["browserAt"] and held["account"]["name"] == "@harbor"
    assert not run("outbox", "run")[1]["changed"]
    assert run("outbox", "retry", side, "--dry-run", expect=False)[0]
    assert run("outbox", "open", side, expect=False)[0]
    assert contents(side) != original
    (home / "fail-open").touch()
    no = check(blocked, False)
    assert no["handoff"]["reservedAt"] and json.loads(contents(blocked))["state"] == "yours"
    (home / "fail-open").unlink()
    check(blocked, False, expect=False)
    assert log.read_text().splitlines() == ["instagram", "linkedin"]
    print("PASS racing clients, interrupted opener and explicit retry cannot duplicate a handoff", flush=True)

    def find_post(ident, needs, status=None):
        deadline = time.monotonic() + 13
        seen = []
        while True:
            pane.settle(.25)
            rows = pane.cli("studio", "read", "posts", "--json")
            for post in rows:
                for d in post.get("delivery", []):
                    if d.get("outbox") != ident:
                        continue
                    seen = (post["status"], d["state"], d.get("needs"))
                    if d.get("needs") == needs and (status is None or post["status"] == status):
                        return post
            assert time.monotonic() < deadline, (ident, needs, seen)

    with pane:
        pane.wait(lambda: pane.frames, 9, "first frame")
        pane.settle(.7)
        pane.cli("cmo", "take", "--as", "codex", "--json")
        failed = find_post(first, "retry")
        assert failed["delivery"][0]["adapter"] == "direct"
        act("outbox.browser", dict(id=unsure), expect=False)
        act("outbox.browser", dict(id=other), expect=False)
        act("outbox.browser", dict(id=first, url="https://not-a-provider.example/"), expect=False)
        draft = act("outbox.browser", dict(id=first), "--dry-run")
        assert draft["handoff"]["dryRun"] and not draft["opened"]
        assert draft["handoff"]["draft"]["text"] == "Sample 2 #tea & bread"
        assert log.read_text().splitlines() == ["instagram", "linkedin"]
        held = act("outbox.browser", dict(id=reuse, useExisting=True))
        assert held["handoff"]["useExisting"] and held["handoff"]["reservedAt"] and not held["opened"]
        assert held["handoff"]["draft"]["options"] == {"privacy": "public"}
        assert log.read_text().splitlines() == ["instagram", "linkedin"]
        result = act("outbox.browser", dict(id=first))
        assert result["opened"] and result["handoff"]["reservedAt"]
        assert log.read_text().splitlines() == ["instagram", "linkedin", "x"]
        act("outbox.browser", dict(id=first), expect=False)
        found = find_post(first, "post")
        assert found["id"] == failed["id"] and found["delivery"][0]["state"] == "handed_over"
        assert not found["delivery"][0].get("url")
        assert len(log.read_text().splitlines()) == 3 and not (home / "other-opener").exists()
        print("PASS real Studio action opens only the known site and synchronizes one waiting receipt", flush=True)
        receipt = dict(id=first, account="@harbor", platform="x", url="https://x.com/harbor/status/123456789",
                       reservedAt=result["handoff"]["reservedAt"],
                       verifiedAt=datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"))
        before = contents(first)
        for wrong in [dict(account="@other"), dict(url="https://x.com/another/status/123456789"),
                      dict(verifiedAt="2099-01-01T00:00:00Z"), dict(id=side)]:
            act("outbox.receipt", dict(receipt, **wrong), expect=False)
        act("outbox.receipt", receipt, agent="another", expect=False)
        assert act("outbox.receipt", receipt, "--dry-run")["dryRun"]
        assert contents(first) == before
        assert act("outbox.receipt", receipt)["url"] == receipt["url"]
        saved = contents(first)
        assert act("outbox.receipt", receipt)["url"] == receipt["url"] and contents(first) == saved
        assert json.loads(saved)["state"] == "sent"
        assert json.loads(saved)["browserReceipt"]["agent"] == "codex"
        verified = find_post(first, None)
        assert verified["delivery"][0]["url"] == receipt["url"] and verified["delivery"][0]["state"] == "sent"
        assert len(log.read_text().splitlines()) == 3 and not (home / "other-opener").exists()
        print("PASS an authorized CMO receipt closes the exact item, replays cleanly and sends nothing", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--binary", required=True, type=Path)
    args = parser.parse_args()
    if not __debug__ or {name for _, name in socket.if_nameindex()} != {"lo"}:
        parser.error("Run with checks enabled and loopback only")
    with tempfile.TemporaryDirectory() as temp:
        exercise(Path(temp).resolve(), args.binary.resolve())
