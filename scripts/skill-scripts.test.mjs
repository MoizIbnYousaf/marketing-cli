#!/usr/bin/env node
// What the scripts inside the skills promise.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");
const SKILLS = path.join(ROOT, "skills");
const TEARDOWN = path.join(SKILLS, "reverse-engineer-marketing", "scripts");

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
