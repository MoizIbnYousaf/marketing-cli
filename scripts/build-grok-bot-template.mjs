#!/usr/bin/env node
// Build grok-bot/cmo.template.json from grok-bot/source plus canonical skills/.
//
//   node scripts/build-grok-bot-template.mjs           # write the template
//   node scripts/build-grok-bot-template.mjs --check   # fail if the committed file is stale
//
// Mapped skills are packed from skills/<name>/SKILL.md so they stay in sync with
// the rest of the repo. If a later Grok Bot native-support export lands at
// grok-bot/exported-skills/<name>.md, that file is used instead of SKILL.md.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "grok-bot", "source");
const OUT = path.join(ROOT, "grok-bot", "cmo.template.json");
const NATIVE_EXPORT = path.join(ROOT, "grok-bot", "exported-skills");
const CHECK = process.argv.includes("--check");

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function readText(file) {
  return fs.readFileSync(file, "utf8").replace(/\s+$/, "") + "\n";
}

function parseSkill(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { description: "", body: markdown.trim() + "\n" };
  }
  const lines = match[1].split(/\r?\n/);
  let description = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("description:")) continue;
    const rest = line.slice("description:".length).trim();
    if ((rest.startsWith('"') && rest.endsWith('"')) || (rest.startsWith("'") && rest.endsWith("'"))) {
      try {
        description = rest.startsWith('"') ? JSON.parse(rest) : rest.slice(1, -1);
      } catch {
        description = rest.slice(1, -1);
      }
    } else {
      description = rest;
    }
    break;
  }
  return { description, body: match[2].replace(/^\uFEFF/, "").trim() + "\n" };
}

function mappedSkillSource(name) {
  const exported = path.join(NATIVE_EXPORT, `${name}.md`);
  if (fs.existsSync(exported)) return { file: exported, from: "exported-skills" };
  const skill = path.join(ROOT, "skills", name, "SKILL.md");
  if (!fs.existsSync(skill)) {
    throw new Error(`mapped skill missing: ${name}`);
  }
  return { file: skill, from: "skills" };
}

function packMappedSkill(name) {
  const source = mappedSkillSource(name);
  const parsed = parseSkill(fs.readFileSync(source.file, "utf8"));
  if (!parsed.description) {
    throw new Error(`${source.file} has no description`);
  }
  const content = [
    `# ${name}`,
    "",
    parsed.description,
    "",
    "## How this Grok Bot uses it",
    "",
    "This skill is packed from marketing-cli so the template stays in sync with the repo.",
    `Canonical source: \`${path.relative(ROOT, source.file)}\`.`,
    "After marketing-cli is installed, prefer the installed copy if it is newer, and read the references that file names.",
    "Always pass `--json` to mktg. Always `--dry-run` before a mutation.",
    "Follow the approval-gate skill: nothing posts, schedules, DMs, emails, connects an account, or spends money without the owner's explicit yes on the exact copy, account, and time.",
    "Record that yes with `--yes-by \"<their name>\" --said \"<their words>\"`. There is no standing permission for X, email, or paid spend.",
    "",
    "## Playbook",
    "",
    parsed.body.trim(),
    "",
  ].join("\n");
  return {
    name,
    description: parsed.description,
    content,
  };
}

function packLocalSkill(entry) {
  return {
    name: entry.name,
    description: entry.description,
    content: readText(path.join(SOURCE, entry.file)),
  };
}

export function buildTemplate() {
  const profile = readJson(path.join(SOURCE, "profile.json"));
  const memory = readJson(path.join(SOURCE, "memory.json"));
  const plugins = readJson(path.join(SOURCE, "plugins.json"));
  const skillMap = readJson(path.join(SOURCE, "skills.json"));
  const routineMap = readJson(path.join(SOURCE, "routines.json"));

  const skills = [
    ...skillMap.localSkills.map(packLocalSkill),
    ...skillMap.mappedSkills.map(packMappedSkill),
  ];

  const routines = routineMap.map((entry) => ({
    slug: entry.slug,
    name: entry.name,
    description: entry.description,
    content: readText(path.join(SOURCE, "routines", entry.file)),
  }));

  return {
    profile,
    memory,
    skills,
    routines,
    plugins,
    gettingStarted: { skill: skillMap.gettingStarted },
  };
}

function stableStringify(value) {
  return JSON.stringify(value, null, 2) + "\n";
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMain) {
  const built = stableStringify(buildTemplate());
  if (CHECK) {
    if (!fs.existsSync(OUT)) {
      console.error(`missing ${path.relative(ROOT, OUT)}; run node scripts/build-grok-bot-template.mjs`);
      process.exit(1);
    }
    const current = fs.readFileSync(OUT, "utf8");
    if (current !== built) {
      console.error("grok-bot/cmo.template.json is stale. Run node scripts/build-grok-bot-template.mjs");
      process.exit(1);
    }
    console.log("build-grok-bot-template OK: committed template matches source");
    process.exit(0);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, built);
  console.log(`wrote ${path.relative(ROOT, OUT)} (${Buffer.byteLength(built)} bytes)`);
}
