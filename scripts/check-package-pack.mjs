#!/usr/bin/env node
// The program carries a copy of the skills in blood/mktg/package.pack, made by hand. This says which part is no longer
// the file it was copied from, and which file of a skill has no part. It repairs nothing.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const PACK = "blood/mktg/package.pack";
const IGNORED = /(^|\/)(\.DS_Store|__pycache__)(\/|$)/;

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");
/** Empty lines before the next part belong to the pack and not to the file. */
const ended = (text) => text.replace(/\n+$/, "");

const pieces = read(PACK).split(/^=== (?=(?:[\w.-]+\/)*[\w.-]+$)/m).slice(1);
const parts = new Map(pieces.map((piece) => [piece.slice(0, piece.indexOf("\n")), piece.slice(piece.indexOf("\n") + 1)]));

const wrong = [];
for (const [rel, copy] of parts) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    wrong.push(`${rel}: is in the pack, and there is no such file`);
    continue;
  }
  const [theirs, ours] = [ended(read(rel)).split("\n"), ended(copy).split("\n")];
  const at = theirs.findIndex((line, i) => line !== ours[i]);
  if (at >= 0 || theirs.length !== ours.length) {
    wrong.push(`${rel}:${(at >= 0 ? at : theirs.length) + 1}: the pack says something else from this line on`);
  }
}
for (const name of fs.readdirSync(path.join(ROOT, "skills"), { recursive: true })) {
  const rel = `skills/${name.split(path.sep).join("/")}`;
  if (!IGNORED.test(rel) && fs.statSync(path.join(ROOT, rel)).isFile() && !parts.has(rel)) {
    wrong.push(`${rel}: is not in the pack`);
  }
}

if (wrong.length > 0) {
  console.error(`check-package-pack FAILED (${wrong.length}). Copy each file into its part of ${PACK}:`);
  for (const one of wrong) console.error(`  - ${one}`);
  process.exit(1);
}
console.log(`check-package-pack OK: ${parts.size} parts are the files they were copied from`);
