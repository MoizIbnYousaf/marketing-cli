"""Read a new local YouTube profile with both the candidate and a previous mktg.

Run with an empty temporary HOME and loopback only. Nothing can leave this test
directory. The outbox entry is already cancelled, and no sending command runs.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile


PLACES = ("x", "instagram", "youtube", "linkedin")


def check(old, new, project, home, direct):
    def run(binary, *args, data=None):
        extra = ["--input", json.dumps(data)] if data else []
        env = dict(HOME=str(home), MKTG_PROJECT_ROOT=str(project), PATH=f"{binary.parent}:/usr/bin:/bin",
                   MKTG_BROWSER="none", MKTG_STUDIO_OPEN="false", LANG="C.UTF-8", TZ="UTC")
        p = subprocess.run([binary, *args, *extra, "--json"], cwd=project, env=env,
                           capture_output=True, timeout=15)
        assert not p.returncode, (binary.name, args[:2], p.returncode)
        return json.loads(p.stdout)

    def protected():
        return {p.relative_to(send): (p.stat().st_ino, p.stat().st_mtime_ns, p.read_bytes())
                for p in send.rglob("*") if p.is_file()}

    def status(binary):
        return (run(binary, "outbox", "list"), run(binary, "accounts", "list"),
                run(binary, "accounts", "ways", *PLACES), run(binary, "publish", "--native-list-posts"))

    def profiles(binary):
        data = run(binary, "publish", "--adapter", "mktg-native", "--list-integrations")
        assert data["providersState"] == "present"
        return {row["identifier"]: row for row in data["integrations"]}

    project.mkdir()
    home.mkdir(mode=0o700)
    send = home / ".mktg/send"
    key = "20261222-000000000a"
    cancelled = send / "outbox" / key / "post.json"
    cancelled.parent.mkdir(parents=True, mode=0o700)
    stamp = "2026-12-22T09:00:00.000Z"
    cancelled.write_text(json.dumps(dict(
        version=1, id=key, project=str(project), campaign="beans", platform="youtube",
        account=dict(id="youtube", name=""), draft=dict(text="Cancelled sample", title=None, media=[], options={}),
        sendAt=stamp, createdAt=stamp, state="cancelled", tries=0, mayBeOut=False, nextTryAt=None,
        detail=None, remoteId=None, url=None, changedAt=stamp)))
    if direct:
        (send / "accounts.json").write_text(json.dumps(dict(version=1, accounts=[
            dict(platform="youtube", id="youtube:coffee", name="Harbor Films",
                 connectedAt=stamp, signInUntil=None, secrets={}, facts={})])))
    put = ("publish", "--native-upsert-provider")
    for place in ("x", "instagram", "linkedin"):
        run(old, *put, data=dict(identifier=place, name="Harbor", profile="@harbor"))
    before, other = status(old), profiles(old)
    assert [post["id"] for post in before[0]["posts"]] == [key] and not before[0]["damaged"]
    assert not before[0]["timer"]["on"] and not before[3]["posts"]
    assert set(other) == set(PLACES) - {"youtube"}
    snapshot = protected()
    store = project / ".mktg/native-publish/providers.json"
    original = store.read_bytes()
    channel = dict(identifier="youtube", name="Harbor Coffee", profile="@harbor")
    preview = run(new, *put, "--dry-run", data=channel)
    assert preview["dryRun"] and preview["localOnly"] and store.read_bytes() == original
    created = run(new, *put, data=channel)
    assert created["localOnly"] and created["provider"]["connectionMethod"] == "manual"
    updated = run(new, *put, data=dict(channel, profile="harbor", name="Harbor Films"))
    assert updated["provider"]["id"] == created["provider"]["id"]
    saved = store.read_bytes()
    assert len(json.loads(saved)["providers"]) == len(PLACES)
    for binary in (old, new):
        got = profiles(binary)
        assert set(got) == set(PLACES)
        assert all(got[p]["id"] == other[p]["id"] for p in other)
        record = got["youtube"]
        assert record["profile"] == "harbor" and record["name"] == "Harbor Films"
        assert record["id"] == created["provider"]["id"] and not record["disabled"]
        if binary == new:
            assert record["localOnly"] and record["connectionMethod"] == "manual"
        after = status(binary)
        assert after == before, "account, route, timer, outbox or local queue changed"
        route = next(item for item in after[2]["ways"] if item["place"] == "youtube")
        assert route["road"] == ("direct" if direct else "by-hand")
        assert store.read_bytes() == saved and protected() == snapshot
    print("PASS previous and candidate read the same YouTube profile. Four routes, outbox, timer and queue unchanged.",
          "Inert sending account." if direct else "Manual handoff.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("candidate", type=Path)
    args = parser.parse_args()
    assert {line.split(":")[0].strip() for line in Path("/proc/net/dev").read_text().splitlines()[2:]} == {"lo"}
    for connected in (False, True):
        with tempfile.TemporaryDirectory(dir="/tmp", prefix="mktg-profile.") as root:
            check(args.previous.resolve(), args.candidate.resolve(),
                  Path(root) / "Harbor Coffee", Path(root) / "home", connected)
