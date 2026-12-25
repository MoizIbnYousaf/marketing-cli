#!/usr/bin/env node
// No em dash (U+2014) in what people read: the skills.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const filesIn = (folder, kind) =>
  fs.readdirSync(path.join(ROOT, folder), { recursive: true }).filter((name) => kind.test(name)).map((name) => `${folder}/${name}`);
const TARGETS = [
  ...filesIn("skills", /\.md$/),
];
/** The one line that shows the mistake. */
const EXAMPLE = '| Em dash overuse | "skills \u2014 the core unit" |';

const hits = [];
for (const rel of TARGETS) {
  const full = path.join(ROOT, rel);
  const lines = fs.readFileSync(full, "utf-8").split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (line.includes("\u2014") && !line.startsWith(EXAMPLE)) {
      hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
    }
  });
}

if (hits.length > 0) {
  console.error(`check-em-dash FAILED (${hits.length} hit(s)):`);
  for (const h of hits) console.error(`  - ${h}`);
  process.exit(1);
}
console.log(`check-em-dash OK: 0 em dashes across ${TARGETS.length} checked files`);
