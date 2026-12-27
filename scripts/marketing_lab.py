"""First start and the agent workflow using a real offline Studio PTY."""

from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
from time import monotonic

name = "Harbor Coffee"
business = "Harbor Coffee roasts beans for people who brew coffee at home."
first = "When your espresso tastes sour, grind a little finer before changing the dose."
brand = {
    "name": "Harbor Coffee (from: the owner's description)",
    "oneLine": business + " (from: the owner's description)",
    "for": "People who brew coffee at home (from: the owner)",
    "unlike": "A bag that has been open for weeks (guess: a common frustration)",
    "we": "Serve home brewers (from: the owner)",
    "sounds": "Plain and specific (from: the owner)",
    "says": [business + " (from: the owner)"],
    "never": ["seamless", "revolutionary"],
    "proof": ["Harbor Coffee roasts beans (from: the owner)"],
    "goal": {"outcome": "12 tasting reservations (guess: one table per week)",
             "start": 0, "target": 12, "by": str(date.today() + timedelta(days=30))},
    "post": {"text": first, "why": "A useful change someone can try with their next shot."},
}
topic = "How do I fix sour espresso at home?"
drinks = ["espresso", "filter coffee", "cold brew", "pour over coffee", "French press coffee"]
queries = [topic, "What grind works for strong espresso?", "How long do espresso beans stay fresh?",
           "How do you dial in espresso without a scale?"]
queries.extend(f"{q} {drink}?" for drink in drinks[1:]
               for q in ("How finely should I grind for", "Which light roast is best for",
                         "What temperature should I use for", "Does water hardness matter for"))
questions = {
    "brand": {"name": name, "domain": "harbor.example"},
    "competitors": [{"name": "Pier Roasters", "domain": "pier.example"}],
    "country": "US", "engines": ["claude"],
    "questions": [{"text": text, "stage": "learn", "buyer": "Home barista", "top": i < 3}
                  for i, text in enumerate(queries)],
}
url = "https://pier.example/news/tastings"
company = {"name": "Pier Cafe", "site": "pier.example", "url": url,
           "signal": {"kind": "asked", "say": "Seeking new local roasters for weekend tastings",
                      "url": url, "on": str(date.today())}}




def workflow(t, output, click, center, png, phone, day):
    """The agent and the simulated person use separate, real doors."""
    stubs = t.project.parent / "stubs"
    stubs.mkdir()
    home = Path(t.env["HOME"])
    opened = home / "handoff"
    first_attempt = home / "busy"
    first_attempt.touch()
    t.env["PATH"] = f"{stubs}:{t.env['PATH']}"
    t.env["REX_BLOCK"] = "block:00000000-0000-0000-0000-000000000001"
    t.env["REX_SESSION"] = "session:00000000-0000-0000-0000-000000000002"
    # Never invoke a real browser. Only record the type of destination.
    for program in ("xdg-open", "open", "terminal-browser"):
        command = stubs / program
        command.write_text("""#!/bin/sh
set -eu
[ "${0##*/}" = terminal-browser ] && [ "$#" = 2 ] && [ "$1" = new-tab ] || exit 2
[ "$REX_BLOCK" = block:00000000-0000-0000-0000-000000000001 ] || exit 2
[ "$REX_SESSION" = session:00000000-0000-0000-0000-000000000002 ] || exit 2
case "$2" in
    https://x.com/intent/post?text=When%20your%20espresso*) ;;
    https://x.com/harbor/status/1) echo receipt >> "$HOME/handoff"; exit 0 ;;
    *) echo unexpected >> "$HOME/handoff"; exit 2 ;;
esac
if [ -f "$HOME/busy" ]; then echo busy >> "$HOME/handoff"; exit 1; fi
echo draft >> "$HOME/handoff"
""")
        command.chmod(0o700)

    def cli(*args, payload=None, expect=0):
        extra = ["--input", json.dumps(payload)] if payload is not None else []
        return t.cli(*args, *extra, "--json", expect=expect)

    def action(what, **payload):
        return cli("studio", "do", what, "--as", "codex", payload=payload)

    def read(page):
        return cli("studio", "read", page)

    def wait_for(check, label):
        end = monotonic() + 7
        while not check():
            assert monotonic() < end, label
            t.settle(.08)
        t.settle()

    def nodes(label, role=None):
        return [node for node in t.screen()["nodes"] if label in (node["name"], node["value"])
                and (not role or node["role"] == role)]

    def press(label, role="button"):
        wait_for(lambda: nodes(label, role), label)
        x, y = center(nodes(label, role)[-1])
        assert 0 <= x < t.dims[2] and 0 <= y < t.dims[3], (label, x, y)
        t.write(click(x, y))
        t.settle(.52)

    def paste(label, value):
        press(label, "field")
        t.change(b"\033[200~" + value.encode() + b"\033[201~", label)

    def step():
        return cli("start", "--dry-run")["next"]["id"]

    # Resolve the exact executable first. Some Python runners prepend
    # the system bin directory to PATH, shadowing a user's new release.
    expected_version = json.loads((Path(__file__).resolve().parent.parent / "package.json").read_text())["version"]
    assert cli("--version")["version"] == expected_version
    cli("init", "--yes", "--skip-skills", "--dry-run")
    assert not list(t.project.iterdir())
    cli("init", "--yes", "--skip-skills")
    setup = cli("setup", "--host", "codex", "--dry-run")
    assert setup["host"] == "codex" and setup["dryRun"]
    assert not cli("accounts", "list")["accounts"]
    routes = {"x": "window", "instagram": "by-hand", "youtube": "by-hand", "linkedin": "by-hand"}
    assert {a["place"]: a["road"] for a in cli("accounts", "ways", *routes)["ways"]} == routes
    print("PASS fresh CLI, hook preview, X intent and three manual routes")

    with t:
        t.wait(lambda: t.frames, 7, "first start")
        wait_for(lambda: nodes("First, your business"), "business")
        t.snapshot(output / "start.png")
        paste("Your business", business)
        press("Go on")
        wait_for(lambda: step() == "brand", "business saved")
        cli("cmo", "take", "--as", "codex")
        assert cli("start", "brand", payload=brand)["next"]["id"] == "is-this-you"
        wait_for(lambda: nodes("Is this you?"), "review")
        t.snapshot(output / "brand.png")
        press("Yes")
        press("X It opens with the post in it")
        wait_for(lambda: nodes("Open in X"), "ready to hand off")
        assert not opened.exists()
        t.snapshot(output / "selected.png")
        press("Open in X")
        wait_for(lambda: nodes("Open X"), "retry available")
        assert opened.read_text().splitlines() == ["busy"]
        t.snapshot(output / "retry.png")
        first_attempt.unlink()
        press("Open X", "text")
        wait_for(lambda: opened.read_text().splitlines() == ["busy", "draft"], "retried once")
        wait_for(lambda: not nodes("Open X"), "stale retry dismissed")
        assert step() == "first-post" and nodes("Yes, it is out")
        assert not any(row["status"] == "posted" for row in read("posts"))
        t.snapshot(output / "opened.png")
        # Only this isolated project records the simulated person's receipt.
        paste("The link to your post", "x.com/harbor/status/1")
        press("Yes, it is out")
        wait_for(lambda: step() == "week", "receipt")
        wait_for(lambda: nodes("See it"), "receipt link")
        t.snapshot(output / "end.png")
        press("See it", None)
        wait_for(lambda: "receipt" in opened.read_text(), "receipt link opened")
        press("Not now")
        wait_for(lambda: step() == "cmo", "setup complete")
        assert opened.read_text().splitlines() == ["busy", "draft", "receipt"]
        assert read("brand")["name"] == name and "positioning.md" in cli("context")["files"]
        assert read("results")["dashboard"] and cli("status")["growth"]["target"] == 12
        print("PASS brand, failed opener, retry, human handoff, receipt link and Command Center")

        plan = t.project / "brand/keyword-plan.md"
        assert cli("brand", "update", payload={plan.name: "# Keyword plan\n\nCoffee at home.\n"})["written"]
        source = t.project / ".seo/keywords-sync.json"
        source.parent.mkdir(exist_ok=True)
        rows = [{"keyword": "home espresso", "volume": 900}, {"keyword": "coffee beans", "volume": 0}]
        source.write_text(json.dumps({"version": 1, "syncedAt": "2026-07-28T10:00:00.000Z", "keywords": rows}))
        before = plan.read_bytes()
        assert cli("seo", "sync-keywords", "--dry-run")["keywords"] == 2
        assert plan.read_bytes() == before
        assert cli("seo", "sync-keywords", "--confirm")["keywords"] == 2
        assert "home espresso" in plan.read_text()
        assert cli("seo", "status")["state"]["hasKeywordsSync"]
        assert "health" in cli("seo", "overview") and read("seo")
        assert cli("aeo", "questions", payload=questions)["next"]["who"] == "person"
        assert len(cli("aeo", "questions")["proposed"]["questions"]) == 20
        assert "counts" in cli("aeo") and read("aeo")
        assert cli("leads", "add", payload={"companies": [company]})["added"] == 1
        assert cli("leads", "list")["total"] == 1
        assert company["name"] in json.dumps(read("leads/all"))
        print("PASS two OpenSEO keywords, 20 proposed AEO questions and one lead in Studio")

        folder = t.project / "marketing" / "brand"
        folder.mkdir(exist_ok=True)
        logo = "marketing/brand/cup.png"
        png(t.project / logo, 240, 120, bytes([18, 106, 93]) * 240 * 120)
        assert cli("brand", "refs", "add", "cup", "--title", "Cup", "--category", "brand-design",
                   "--source", logo, "--when", "Review", "--idempotency-key", "tasting")["targetExists"]
        assert cli("brand", "refs", "verify", "--strict")["verified"]
        title = "Coffee tasting this Friday"
        (t.project / "marketing" / "tasting.html").write_text(
            "<!doctype html><title>Friday tasting</title><h1>Harbor Coffee</h1><p>Friday at ten</p>")
        due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        channels = ["x", "linkedin", "instagram"]
        post = {"title": title, "dueAt": due, "media": [{"path": logo, "kind": "image", "alt": "The tasting card"}],
                "versions": [{"platform": channel, "text": "Come by for a tasting this Friday at ten."}
                             for channel in channels]}
        made = action("post.create", **post)
        assert made["status"] == "working"
        ready = action("post.ready", id=made["id"])
        assert ready["status"] == "needs_you"
        assert title in json.dumps(read("calendar"))
        assert any(item["path"] == "marketing/tasting.html" for item in read("made")["made"])
        blocked = cli("studio", "do", "post.approve", "--as", "codex", expect=2,
                      payload={"id": made["id"], "rev": ready["rev"]})
        assert blocked["error"]["code"] == "NEEDS_YES"
        unchanged = read(f'posts/{made["id"]}')
        assert unchanged["status"] == "needs_you" and unchanged["approvedAt"] is None
        assert {v["platform"] for v in unchanged["versions"]} == set(channels)
        assert len(unchanged["media"]) == 1
        t.settle(.7)
        t.snapshot(output / "review.png")
        t.resize(phone)
        t.set_theme(day)
        t.snapshot(output / "phone-day.png")
        print("PASS local media, HTML, three-channel Calendar draft, NEEDS_YES and no approval")

    # Model account *selection* only. No providers, tokens or authorization.
    saved = home / ".mktg/send/accounts.json"
    saved.parent.mkdir(mode=0o700, exist_ok=True)
    saved.write_text(json.dumps({"version": 1, "accounts": [
        {"platform": p, "id": p + ":coffee", "name": name, "connectedAt": "2026-12-01T09:00:00.000Z",
         "signInUntil": None, "secrets": {}, "facts": {}} for p in routes]}))
    direct = {a["place"]: a for a in cli("accounts", "ways", *routes)["ways"]}
    assert all(direct[p]["road"] == "direct" for p in routes)
    assert direct["youtube"]["takes"].startswith("One MP4 or MOV video")
    assert "JPG" in direct["instagram"]["takes"]
    print("PASS direct route selection for four inert account records")
