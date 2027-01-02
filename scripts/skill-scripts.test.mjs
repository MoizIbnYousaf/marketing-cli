#!/usr/bin/env node
// What the scripts inside the skills promise. Nothing leaves this computer: a server on localhost stands in for Typefully.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");
const SKILLS = path.join(ROOT, "skills");
const TEARDOWN = path.join(SKILLS, "reverse-engineer-marketing", "scripts");
const TYPEFULLY = path.join(SKILLS, "social-campaign", "scripts", "typefully.js");

function folder(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "skill-scripts-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function run(script, args, { cwd, env = {} }) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], { cwd, env: { PATH: process.env.PATH, HOME: cwd, ...env } });
    let [out, err] = ["", ""];
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("close", (code) => resolve({ code, out, err, json: () => JSON.parse(out) }));
  });
}

// --- teardown.mjs

test("teardown makes the folder of --out", async (t) => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, "old.csv"), "date,channel,kind,move,reach,link,evidence\n");
  fs.writeFileSync(path.join(dir, "new.csv"), "date,channel,kind,move,reach,link,evidence\n2026-05-01,x,post,Launch,10,,\n");
  const ran = await run(path.join(TEARDOWN, "teardown.mjs"), ["diff", "--old", "old.csv", "--new", "new.csv", "--out", "teardowns/harbor.example/new-moves.csv"], { cwd: dir });
  assert.equal(ran.code, 0, ran.out);
  assert.match(fs.readFileSync(path.join(dir, "teardowns/harbor.example/new-moves.csv"), "utf8"), /Launch/);
});

test("teardown answers through a linked folder too", async (t) => {
  const dir = folder(t);
  fs.symlinkSync(TEARDOWN, path.join(dir, "linked"));
  const ran = await run(path.join(dir, "linked", "teardown.mjs"), ["--help"], { cwd: dir });
  assert.match(ran.out, /^teardown\.mjs: /);
});

// --- typefully.js

/** One social set, 7, with a draft, 101, and a post that goes out by itself, 102. */
async function typefully(t) {
  const post = (text) => ({ x: { enabled: true, posts: [{ text, media_ids: [], quote_post_url: null }], settings: null } });
  const drafts = {
    101: { id: 101, social_set_id: 7, status: "draft", scheduled_date: null, updated_at: "1", platforms: post("We open at seven.") },
    102: { id: 102, social_set_id: 7, status: "scheduled", scheduled_date: "2031-01-05T09:00:00Z", updated_at: "1", platforms: post("Closed on Monday.") },
  };
  const writes = [];
  const server = http.createServer(async (req, res) => {
    let text = "";
    for await (const part of req) text += part;
    const say = (v, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
    const id = /\/drafts\/(\d+)$/.exec(req.url)?.[1];
    if (req.method === "GET") return say(id ? drafts[id] : { id: 7, name: "Harbor", username: "harbor", platforms: { x: { profile_url: "https://x.com/harbor" } } });
    const body = JSON.parse(text);
    writes.push({ method: req.method, url: req.url, body });
    if (body.platforms?.x?.posts?.[0]?.text === "Break.") return say({ detail: "no" }, 500);
    const draft = id ? drafts[id] : { id: 103, social_set_id: 7, updated_at: "1", scheduled_date: null, status: "draft" };
    Object.assign(draft, { platforms: { ...draft.platforms, ...body.platforms } });
    if (body.publish_at === "now") draft.status = "published";
    else if (body.publish_at) Object.assign(draft, { status: "scheduled", scheduled_date: body.publish_at });
    say(draft);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const cwd = folder(t);
  const env = { TYPEFULLY_API_KEY: "a-made-up-key", TYPEFULLY_API_BASE: `http://127.0.0.1:${server.address().port}` };
  return { cwd, drafts, writes, ask: (...args) => run(TYPEFULLY, args, { cwd, env }), record: () => JSON.parse(fs.readFileSync(path.join(cwd, "marketing/yes.json"), "utf8")).yes };
}
const YES = ["--yes-by", "Ana Bell", "--said", "yes, put it out"];
/** Their yes to what was asked, with the code of it. */
const yesTo = (asked) => [...YES, "--yes-to", asked.json().error.yes.code];

test("typefully.js publishes nothing without the person's yes, and then once", async (t) => {
  const s = await typefully(t);
  const asked = await s.ask("drafts:publish", "7", "101");
  assert.equal(asked.code, 2);
  const { error } = asked.json();
  assert.equal(error.code, "NEEDS_YES");
  assert.deepEqual(error.yes.leaves, [{ what: "draft 101 (Typefully)", parts: { through: "Typefully", account: "Harbor @harbor (social set 7)", to: "x https://x.com/harbor", when: "now", text: "We open at seven." } }]);
  assert.match(error.yes.command, /^node \S+typefully\.js drafts:publish 7 101 --yes-by "<their name>" --said "<their words>" --yes-to [0-9a-f]{8}$/);
  assert.deepEqual([s.writes, fs.existsSync(path.join(s.cwd, "marketing"))], [[], false]);

  for (const no of [["--yes-by", "Claude", "--said", "yes"], ["--yes-by", "Ana Bell"], ["--yes-by", "<their name>", "--said", "<their words>"], ["--yes-by", "the user", "--said", "ok"]]) {
    const refused = await s.ask("drafts:publish", "7", "101", ...no);
    assert.deepEqual([refused.code, refused.json().error.code, s.writes.length], [2, "NEEDS_YES", 0], no.join(" "));
  }

  // Somebody changed it in Typefully between the question and the yes.
  s.drafts[101].platforms.x.posts[0].text = "We open at eight.";
  const other = await s.ask("drafts:publish", "7", "101", ...yesTo(asked));
  assert.deepEqual([other.json().error.yes.changed, s.writes.length], [["draft 101 (Typefully): text"], 0]);
  // The refused command once more, and a yes without the code: that they see it now makes no yes of an old one.
  for (const old of [yesTo(asked), YES]) {
    const refused = await s.ask("drafts:publish", "7", "101", ...old);
    assert.match(refused.json().error.message, /missing or an old one/);
  }
  assert.equal(s.writes.length, 0);

  const sent = await s.ask("drafts:publish", "7", "101", ...yesTo(other));
  assert.equal(sent.code, 0, sent.out);
  assert.deepEqual(s.writes.map((w) => [w.method, w.body]), [["PATCH", { publish_at: "now" }]]);
  const [line] = s.record();
  assert.deepEqual([line.who, line.said, line.how, line.outcome, line.covers.length], ["Ana Bell", "yes, put it out", "passed on by an agent", "Typefully took it: published, draft 101.", 1]);

  s.drafts[101].status = "draft";
  const again = await s.ask("drafts:publish", "7", "101", ...yesTo(other));
  assert.match(again.json().error.message, /good for one go/);
  assert.equal(s.writes.length, 1);
});

test("typefully.js asks before a time, a link for everybody and new words in a scheduled post", async (t) => {
  const s = await typefully(t);
  const create = ["drafts:create", "7", "--platform", "x", "--text", "Straight out"];
  const later = "2031-02-01T09:00:00Z";
  for (const args of [
    [...create, "--schedule", "now"], [...create, "--schedule", later], [...create, "--share"], ["create-draft", "Straight out", "--social-set-id", "7", "--platform", "x", "--schedule", "now"],
    ["drafts:schedule", "7", "101", "--time", "next-free-slot"], ["drafts:update", "7", "101", "--schedule", later], ["drafts:update", "7", "102", "--text", "Open on Monday.", "--confirm-scheduled"],
  ]) {
    const asked = await s.ask(...args);
    assert.deepEqual([asked.code, asked.json().error.code, s.writes.length], [2, "NEEDS_YES", 0], args.join(" "));
  }
  // The yes is for what was shown last, and that was another one.
  const asked = await s.ask(...create, "--schedule", later, ...YES);
  assert.match(asked.json().error.message, /not what they were asked about/);
  const sent = await s.ask(...create, "--schedule", later, ...yesTo(asked));
  assert.deepEqual([sent.code, s.writes[0].body.publish_at], [0, later], sent.out);
  assert.equal((await s.ask(...create, "--schedule", later, ...yesTo(asked))).code, 2);

  // A try that fails uses the yes up as well, and the record says so.
  const shown = await s.ask("drafts:create", "7", "--platform", "x", "--text", "Break.", "--schedule", "now");
  const broken = await s.ask("drafts:create", "7", "--platform", "x", "--text", "Break.", "--schedule", "now", ...yesTo(shown));
  assert.equal(broken.code, 1);
  assert.match(s.record()[0].outcome, /^It stopped: HTTP 500/);
});

test("typefully.js takes no yes to something that was never shown", async (t) => {
  const s = await typefully(t);
  for (const extra of [[], ["--yes-to", "0123abcd"]]) {
    const first = await s.ask("drafts:publish", "7", "101", ...YES, ...extra);
    assert.deepEqual([first.code, first.json().error.code, s.writes.length], [2, "NEEDS_YES", 0]);
    if (!extra.length) assert.match(first.json().error.message, /not shown this yet/);
  }
});

test("typefully.js asks for nothing when nothing goes out", async (t) => {
  const s = await typefully(t);
  for (const args of [
    ["drafts:create", "7", "--platform", "x", "--text", "A private draft"], ["drafts:update", "7", "101", "--text", "Other words"],
    ["drafts:publish", "7", "101", "--dry-run"], ["drafts:get", "7", "101"],
  ]) assert.equal((await s.ask(...args)).code, 0, args.join(" "));
  assert.equal(s.writes.length, 2);
  assert.equal(fs.existsSync(path.join(s.cwd, "marketing")), false);
});

test("typefully.js writes the yes into the project, never into the skill or through a link", async (t) => {
  const s = await typefully(t);
  const env = { TYPEFULLY_API_KEY: "a-made-up-key", TYPEFULLY_API_BASE: "http://127.0.0.1:1" };
  const { granted, NeedsYes } = createRequire(import.meta.url)(path.join(path.dirname(TYPEFULLY), "yes.cjs"));
  const ask = (root) => () => granted({ root, skill: path.dirname(path.dirname(TYPEFULLY)), subject: "s", say: "?", about: [], leaves: [{ what: "w", parts: { text: "t" } }], argv: [], passed: { by: "Ana Bell", said: "yes" } });
  assert.throws(ask(path.dirname(TYPEFULLY)), (e) => e instanceof NeedsYes && /folder of the project/.test(e.message));
  fs.symlinkSync(folder(t), path.join(s.cwd, "marketing"));
  assert.throws(ask(s.cwd), (e) => e instanceof NeedsYes && /is a link/.test(e.message));
  assert.equal((await run(TYPEFULLY, ["--help"], { cwd: s.cwd, env })).code, 0);
});

test("who is no person is the same list in the program and in yes.cjs", () => {
  const { NOT_A_PERSON } = createRequire(import.meta.url)(path.join(path.dirname(TYPEFULLY), "yes.cjs"));
  const blood = fs.readFileSync(path.join(ROOT, "blood/core/words/person.blood"), "utf8");
  const list = /const NOT_A_PERSON[^=]*= \[\n([\s\S]*?)\n\]/.exec(blood)[1].split("\n").map((line) => JSON.parse(line.trim().replaceAll("$$", "$")));
  assert.deepEqual(NOT_A_PERSON, list);
});

// --- The picture script in image-gen

test("the picture script of image-gen saves what was paid for, in a project without a folder for pictures", (t) => {
  const dir = folder(t);
  const script = /```python\n(import io, os\n[\s\S]*?)```/.exec(fs.readFileSync(path.join(SKILLS, "image-gen", "SKILL.md"), "utf8"))[1];
  // Stand-ins for the two libraries. This Client refuses to answer, as a paid one cannot, while the folder is missing.
  const files = {
    "make.py": script,
    "google/__init__.py": "",
    "google/genai/__init__.py": [
      "import pathlib", "from types import SimpleNamespace as S", "class Client:", "    def __init__(self, api_key): self.models = self",
      "    def generate_content(self, **asked):", "        assert pathlib.Path('marketing/images').is_dir(), 'paid, and nowhere to put it'",
      "        return S(parts=[S(inline_data=S(data=b'picture'), text=None)])", "",
    ].join("\n"),
    "google/genai/types.py": "def GenerateContentConfig(**a): return a\ndef ImageConfig(**a): return a\n",
    "PIL/__init__.py": "",
    "PIL/Image.py": "class open:\n    def __init__(self, data): self.data = data\n    def save(self, to):\n        with __builtins__['open'](to, 'wb') as f: f.write(self.data.read())\n",
  };
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  const ran = spawnSync("python3", ["make.py"], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH, GEMINI_API_KEY: "a-made-up-key", GEMINI_IMAGE_MODEL: "a-made-up-model" } });
  assert.equal(ran.status, 0, ran.stderr);
  const saved = fs.readdirSync(path.join(dir, "marketing/images"), { recursive: true }).filter((name) => name.endsWith(".png"));
  assert.deepEqual(saved.map((name) => fs.readFileSync(path.join(dir, "marketing/images", name), "utf8")), ["picture"]);
});
