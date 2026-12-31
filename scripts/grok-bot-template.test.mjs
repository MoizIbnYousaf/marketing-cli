#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { buildTemplate } from "./build-grok-bot-template.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEMPLATE = path.join(ROOT, "grok-bot", "cmo.template.json");
const VALIDATE = path.join(ROOT, "scripts", "validate-grok-bot-template.mjs");
const BUILD = path.join(ROOT, "scripts", "build-grok-bot-template.mjs");

function run(script, args = []) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

test("committed template matches a fresh build", () => {
  const check = run(BUILD, ["--check"]);
  assert.equal(check.status, 0, check.stderr || check.stdout);
});

test("validator accepts the committed template", () => {
  const result = run(VALIDATE);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /validate-grok-bot-template OK/);
});

test("gettingStarted names an included skill", () => {
  const template = JSON.parse(fs.readFileSync(TEMPLATE, "utf8"));
  const names = template.skills.map((skill) => skill.name);
  assert.ok(names.includes(template.gettingStarted.skill));
  assert.equal(template.gettingStarted.skill, "getting-started");
});

test("mapped skills are packed from canonical SKILL.md files", () => {
  const built = buildTemplate();
  const cmo = built.skills.find((skill) => skill.name === "cmo");
  assert.ok(cmo);
  const source = fs.readFileSync(path.join(ROOT, "skills", "cmo", "SKILL.md"), "utf8");
  assert.match(cmo.content, /mktg cmo brief/);
  assert.match(source, /mktg cmo brief/);
  assert.match(cmo.content, /Canonical source: `skills\/cmo\/SKILL.md`/);
});

test("routines only draft and ask", () => {
  const template = JSON.parse(fs.readFileSync(TEMPLATE, "utf8"));
  assert.equal(template.routines.length, 3);
  for (const routine of template.routines) {
    assert.match(routine.content, /does not post/i);
    assert.match(routine.content, /\{project_path\}/);
  }
});

test("validator rejects a missing gettingStarted skill", () => {
  const template = JSON.parse(fs.readFileSync(TEMPLATE, "utf8"));
  template.gettingStarted.skill = "not-a-skill";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "grok-bot-template-"));
  const file = path.join(dir, "bad.json");
  fs.writeFileSync(file, JSON.stringify(template, null, 2));
  const result = run(VALIDATE, [file]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /gettingStarted\.skill/);
});

test("validator rejects secrets and personal data", () => {
  const template = JSON.parse(fs.readFileSync(TEMPLATE, "utf8"));
  template.memory.push({
    kind: "log",
    createdAt: "2026-12-31",
    content: "Contact owner@example.com with api_key=abcd1234secret",
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "grok-bot-template-"));
  const file = path.join(dir, "secret.json");
  fs.writeFileSync(file, JSON.stringify(template, null, 2));
  const result = run(VALIDATE, [file]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /secret|personal/i);
});
