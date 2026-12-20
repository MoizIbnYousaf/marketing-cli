#!/usr/bin/env node
// Enforce skill description budgets, manifest/directory parity, and relative link integrity.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SKILLS_DIR = path.join(ROOT, "skills");
const MAX_DESC_LEN = 500;
const MAX_TOTAL_DESC = 24000;

function readFrontmatterDesc(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("description:")) {
      const rest = line.slice("description:".length).trim();
      if (rest === ">" || rest === "|" || rest === ">-" || rest === "|-") {
        const parts = [];
        for (let j = i + 1; j < lines.length; j++) {
          if (/^[ \t]+/.test(lines[j]) || lines[j].trim() === "") {
            if (lines[j].trim()) parts.push(lines[j].trim());
          } else {
            break;
          }
        }
        return parts.join(" ");
      }
      if ((rest.startsWith('"') && rest.endsWith('"')) || (rest.startsWith("'") && rest.endsWith("'"))) {
        try {
          if (rest.startsWith('"')) return JSON.parse(rest);
        } catch {}
        return rest.slice(1, -1);
      }
      return rest;
    }
  }
  return null;
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "skills-manifest.json"), "utf-8"));
const manifestSkills = new Set(Object.keys(manifest.skills || {}));
const diskSkills = fs
  .readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(SKILLS_DIR, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();

const errors = [];
let totalDesc = 0;

for (const s of diskSkills) {
  if (!manifestSkills.has(s)) errors.push(`disk skill missing from skills-manifest.json: ${s}`);
  const skillMd = path.join(SKILLS_DIR, s, "SKILL.md");
  const content = fs.readFileSync(skillMd, "utf-8");
  const desc = readFrontmatterDesc(content);
  if (desc === null || desc.trim().length === 0) {
    errors.push(`missing description in skills/${s}/SKILL.md`);
  } else {
    totalDesc += desc.length;
    if (desc.length > MAX_DESC_LEN) {
      errors.push(`description too long (${desc.length} > ${MAX_DESC_LEN}): ${s}`);
    }
  }

  // Check relative markdown links to references/ inside SKILL.md
  const linkRe = /\]\(((?:references|assets|scripts)\/[^)#\s]+)(?:#[^)]*)?\)/g;
  let lm;
  while ((lm = linkRe.exec(content)) !== null) {
    const target = path.join(SKILLS_DIR, s, lm[1]);
    if (!fs.existsSync(target)) {
      errors.push(`broken relative link in skills/${s}/SKILL.md -> ${lm[1]}`);
    }
  }
}

for (const s of manifestSkills) {
  if (!diskSkills.includes(s)) errors.push(`manifest skill missing on disk: ${s}`);
}

for (const [alias, dst] of Object.entries(manifest.redirects || {})) {
  if (!manifestSkills.has(dst)) errors.push(`redirect '${alias}' points to missing skill '${dst}'`);
}

for (const [s, meta] of Object.entries(manifest.skills || {})) {
  for (const dep of meta.depends_on || []) {
    if (!manifestSkills.has(dep)) errors.push(`skill '${s}' depends_on missing skill '${dep}'`);
  }
  for (const u of meta.routing?.unlocks || []) {
    if (!manifestSkills.has(u)) errors.push(`skill '${s}' routing.unlocks missing skill '${u}'`);
  }
  for (const r of meta.routing?.requires || []) {
    if (!manifestSkills.has(r)) errors.push(`skill '${s}' routing.requires missing skill '${r}'`);
  }
}

if (totalDesc > MAX_TOTAL_DESC) {
  errors.push(`total description chars (${totalDesc}) exceeds budget (${MAX_TOTAL_DESC})`);
}

if (errors.length > 0) {
  console.error(`check-versions FAILED (${errors.length} issue(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`check-versions OK: ${diskSkills.length} skills, ${totalDesc}/${MAX_TOTAL_DESC} description chars (0 > ${MAX_DESC_LEN})`);
