#!/usr/bin/env node
// Validate grok-bot/cmo.template.json against the Grok Bot template recipe shape.
//
// Official docs describe sharing a template (identity, skills, routines) but do
// not publish a JSON schema. This validator follows:
// - https://docs.grok.com/grok-bot/bots.md (share a template; strip secrets)
// - https://docs.grok.com/grok-bot/skills-routines-and-automations.md
// - public marketplace recipes, whose fields are profile, memory, skills,
//   routines, plugins, gettingStarted
//
//   node scripts/validate-grok-bot-template.mjs
//   node scripts/validate-grok-bot-template.mjs path/to/template.json

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DEFAULT_FILE = path.join(ROOT, "grok-bot", "cmo.template.json");
const FILE = path.resolve(process.argv[2] || DEFAULT_FILE);

// Official docs do not name a byte cap. Public recipes observed in 2026 are tens
// of KB. Keep a conservative ceiling so a packed template cannot silently grow
// into a multi-megabyte dump of the whole repo.
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_PROFILE_DESCRIPTION = 500;
const MAX_SKILL_DESCRIPTION = 500;
const MAX_ROUTINES = 50; // docs.grok.com/grok-bot/routine-triggers.md

const SECRET_PATTERNS = [
  { name: "api-key-assignment", re: /(?:api[_-]?key|secret|token|password|passwd)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{8,}/i },
  { name: "bearer-token", re: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/ },
  { name: "aws-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: "github-pat", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: "private-key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "generic-sk", re: /\bsk-[A-Za-z0-9]{20,}\b/ },
];

const PERSONAL_PATTERNS = [
  { name: "email", re: /\b(?!test@gmail\.com\b)[A-Z0-9._%+-]+@(?!example\.com\b|example\.org\b|harborcoffee\.example\b|mail\.harborcoffee\.example\b|resend\.dev\b)[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { name: "riceapple", re: /riceapple/i },
  { name: "moiz", re: /\bMoiz Ibn\b|\bMoizIbnYousaf\b/ },
];

const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireString(obj, key, where) {
  if (typeof obj[key] !== "string" || obj[key].trim() === "") {
    fail(`${where}.${key} must be a non-empty string`);
    return "";
  }
  return obj[key];
}

function scanText(text, where) {
  for (const rule of SECRET_PATTERNS) {
    if (rule.re.test(text)) fail(`${where} looks like it contains a secret (${rule.name})`);
  }
  for (const rule of PERSONAL_PATTERNS) {
    if (rule.re.test(text)) fail(`${where} contains personal or project-specific data (${rule.name})`);
  }
  if (text.includes("\u2014")) fail(`${where} contains an em dash`);
}

if (!fs.existsSync(FILE)) {
  console.error(`missing template: ${FILE}`);
  process.exit(1);
}

const raw = fs.readFileSync(FILE);
if (raw.length > MAX_BYTES) {
  fail(`template is ${raw.length} bytes; limit is ${MAX_BYTES}`);
}

let template;
try {
  template = JSON.parse(raw.toString("utf8"));
} catch (error) {
  console.error(`invalid JSON: ${error.message}`);
  process.exit(1);
}

if (!isObject(template)) {
  console.error("template must be a JSON object");
  process.exit(1);
}

const allowedTop = new Set(["profile", "memory", "skills", "routines", "plugins", "gettingStarted"]);
for (const key of Object.keys(template)) {
  if (!allowedTop.has(key)) fail(`unexpected top-level field: ${key}`);
}
for (const key of allowedTop) {
  if (!(key in template)) fail(`missing top-level field: ${key}`);
}

if (!isObject(template.profile)) fail("profile must be an object");
else {
  const name = requireString(template.profile, "name", "profile");
  const description = requireString(template.profile, "description", "profile");
  if (description.length > MAX_PROFILE_DESCRIPTION) {
    fail(`profile.description is ${description.length} chars; keep the storefront label short`);
  }
  const sentences = description.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length < 1 || sentences.length > 2) {
    fail(`profile.description should be 1-2 sentences, found ${sentences.length}`);
  }
  scanText(name, "profile.name");
  scanText(description, "profile.description");
  if (template.profile.title) scanText(String(template.profile.title), "profile.title");
}

if (!Array.isArray(template.memory) || template.memory.length === 0) fail("memory must be a non-empty array");
else {
  template.memory.forEach((item, i) => {
    const where = `memory[${i}]`;
    if (!isObject(item)) return fail(`${where} must be an object`);
    if (item.kind !== "profile" && item.kind !== "log") fail(`${where}.kind must be profile or log`);
    requireString(item, "createdAt", where);
    const content = requireString(item, "content", where);
    scanText(content, `${where}.content`);
  });
}

const skillNames = new Set();
if (!Array.isArray(template.skills) || template.skills.length === 0) fail("skills must be a non-empty array");
else {
  template.skills.forEach((item, i) => {
    const where = `skills[${i}]`;
    if (!isObject(item)) return fail(`${where} must be an object`);
    const name = requireString(item, "name", where);
    const description = requireString(item, "description", where);
    const content = requireString(item, "content", where);
    if (description.length > MAX_SKILL_DESCRIPTION) {
      fail(`${where}.description is ${description.length} chars; max ${MAX_SKILL_DESCRIPTION}`);
    }
    if (skillNames.has(name)) fail(`duplicate skill name: ${name}`);
    skillNames.add(name);
    scanText(name, `${where}.name`);
    scanText(description, `${where}.description`);
    scanText(content, `${where}.content`);
  });
}

if (!Array.isArray(template.routines)) fail("routines must be an array");
else {
  if (template.routines.length > MAX_ROUTINES) {
    fail(`routines has ${template.routines.length} entries; Grok Bot allows ${MAX_ROUTINES} per bot`);
  }
  const slugs = new Set();
  template.routines.forEach((item, i) => {
    const where = `routines[${i}]`;
    if (!isObject(item)) return fail(`${where} must be an object`);
    const slug = requireString(item, "slug", where);
    requireString(item, "name", where);
    const description = requireString(item, "description", where);
    const content = requireString(item, "content", where);
    if (slugs.has(slug)) fail(`duplicate routine slug: ${slug}`);
    slugs.add(slug);
    if (!/[.!?]$/.test(description.trim())) {
      fail(`${where}.description should be one sentence`);
    }
    if (!/draft/i.test(content) || !/does not post|do not post|none of them posts|It does not post/i.test(content)) {
      fail(`${where}.content must say the routine drafts and does not post`);
    }
    if (!/\{[a-z_]+\}/.test(content)) {
      fail(`${where}.content needs fill-in placeholders such as {project_path}`);
    }
    scanText(description, `${where}.description`);
    scanText(content, `${where}.content`);
  });
}

if (!Array.isArray(template.plugins)) fail("plugins must be an array");
else {
  template.plugins.forEach((item, i) => {
    const where = `plugins[${i}]`;
    if (!isObject(item)) return fail(`${where} must be an object`);
    const pluginId = requireString(item, "pluginId", where);
    if (!/^[0-9]+$/.test(pluginId)) fail(`${where}.pluginId must be a marketplace id`);
    if (item.name) scanText(String(item.name), `${where}.name`);
    if (item.description) scanText(String(item.description), `${where}.description`);
    for (const key of Object.keys(item)) {
      if (!["pluginId", "name", "description"].includes(key)) {
        fail(`${where} has unexpected field ${key}; plugins carry marketplace ids, not secrets`);
      }
    }
  });
}

if (!isObject(template.gettingStarted)) fail("gettingStarted must be an object");
else {
  const skill = requireString(template.gettingStarted, "skill", "gettingStarted");
  if (!skillNames.has(skill)) {
    fail(`gettingStarted.skill "${skill}" is not one of the included skills`);
  }
}

const requiredSkills = ["getting-started", "approval-gate", "cmo", "social-campaign", "ai-seo", "seo-content", "competitive-intel"];
for (const name of requiredSkills) {
  if (!skillNames.has(name)) fail(`missing required skill: ${name}`);
}

const blob = raw.toString("utf8");
scanText(blob, "template");

if (!/marketing\/yes\.json/.test(blob) || !/--yes-by/.test(blob) || !/--said/.test(blob)) {
  fail("template must tell the bot to record the owner's yes in marketing/yes.json with --yes-by and --said");
}
if (!/no standing permission for X, email, or paid/i.test(blob)) {
  fail("template must say there is no standing permission for X, email, or paid spend");
}

if (errors.length) {
  console.error(`validate-grok-bot-template FAILED (${errors.length}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`validate-grok-bot-template OK: ${path.relative(ROOT, FILE) || FILE}`);
console.log(`  bytes: ${raw.length}`);
console.log(`  skills: ${template.skills.length}`);
console.log(`  routines: ${template.routines.length}`);
console.log(`  memory: ${template.memory.length}`);
console.log(`  plugins: ${template.plugins.length}`);
console.log(`  gettingStarted: ${template.gettingStarted.skill}`);
if (warnings.length) {
  for (const warning of warnings) console.log(`  warning: ${warning}`);
}
