#!/usr/bin/env node
// Reject em dashes (U+2014) in newly authored / clean-room marketing-cli skill templates and brand docs.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const TARGETS = [
  "skills/marketing-brief/SKILL.md",
  "skills/conversion-tracking/SKILL.md",
  "skills/reverse-engineer-marketing/SKILL.md",
  "skills/marketing-loops/SKILL.md",
  "skills/competitive-intel/references/exa.md",
  "skills/remotion-video/SKILL.md",
  "skills/attribution/SKILL.md",
  "skills/ab-testing/SKILL.md",
  "skills/ads/SKILL.md",
  "skills/lead-generation/SKILL.md",
];

const hits = [];
for (const rel of TARGETS) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const lines = fs.readFileSync(full, "utf-8").split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (line.includes("\u2014")) {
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
