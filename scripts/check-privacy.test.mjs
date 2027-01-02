#!/usr/bin/env node

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { addresses, problems } from "./check-privacy.mjs";

test("a service that the page leaves out, and an address that nobody knows, are both named", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "check-privacy-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const at = path.join(root, "blood/core");
  fs.mkdirSync(at, { recursive: true });
  fs.writeFileSync(path.join(at, "a.blood"), [
    'const A: str = "https://us.posthog.com"',
    "/// https://only-in-a-comment.com",
    'const B: str = "https://harbor.example/page"',
    'const C: str = "https://new-service.com/v1"',
    'test "x" {',
    '    assert "https://only-in-a-test.com" != ""',
    "}",
  ].join("\n"));
  fs.writeFileSync(path.join(at, "a_tests.blood"), 'const D: str = "https://also-a-test.com"');
  const found = addresses(root);
  assert.deepEqual([...found.keys()].sort(), ["new-service.com", "us.posthog.com"]);
  const all = problems(found, "| PostHog | a key | requests |");
  assert.equal(all.length, 1);
  assert.match(all[0], /^new-service\.com \(blood\/core\/a\.blood:4\) is not known/);
  assert.match(problems(new Map([["us.posthog.com", ["x:1"]]]), "nothing")[0], /does not name PostHog/);
});
