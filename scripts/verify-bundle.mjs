#!/usr/bin/env node
// Verify bundle integrity before publish/CI:
// 1. Every entry in package.json#files exists on disk.
// 2. Every transitive src/ file imported by studio/ is included in package.json#files.
// 3. All 14-host manifests and runtime adapters exist and reference valid paths.
// 4. skills-manifest.json has zero disk drift against skills/.
// 5. tools/clis/manifest.json entries exist on disk.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const errors = [];

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
const files = Array.isArray(pkg.files) ? pkg.files : [];

// 1. Every package.json#files entry exists on disk
for (const entry of files) {
  if (entry.includes("*")) continue;
  if (!fs.existsSync(path.join(ROOT, entry))) {
    errors.push(`package.json#files entry missing on disk: ${entry}`);
  }
}

// Helper: is relative path covered by package.json#files?
function isCoveredByFiles(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  return files.some((entry) => {
    const e = entry.replace(/\\/g, "/").replace(/\/$/, "");
    return norm === e || norm.startsWith(`${e}/`);
  });
}

// 2. Transitive src/ imports from studio/ must all be covered by package.json#files
const studioImports = new Set();
function walkStudio(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", ".turbo", "docs"].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkStudio(full);
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(e.name)) {
      const txt = fs.readFileSync(full, "utf-8");
      const re = /(?:from|import\s*\()\s*["'](\.\.\/[^"']*src\/[^"']+)["']/g;
      let m;
      while ((m = re.exec(txt)) !== null) {
        studioImports.add(path.resolve(path.dirname(full), m[1]));
      }
    }
  }
}
walkStudio(path.join(ROOT, "studio"));

function resolveTsFile(base) {
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, "index.ts")]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

const resolvedSrc = new Set();
const queue = [...studioImports].map(resolveTsFile).filter(Boolean);
while (queue.length > 0) {
  const current = queue.pop();
  if (resolvedSrc.has(current)) continue;
  resolvedSrc.add(current);
  const txt = fs.readFileSync(current, "utf-8");
  const re = /(?:from|export\s+(?:\*|\{[^}]*\})\s+from|import\s*\()\s*["'](\.[^"']+)["']/g;
  let m;
  while ((m = re.exec(txt)) !== null) {
    const next = resolveTsFile(path.resolve(path.dirname(current), m[1]));
    if (next && next.startsWith(path.join(ROOT, "src") + path.sep) && !resolvedSrc.has(next)) {
      queue.push(next);
    }
  }
}

for (const abs of [...resolvedSrc].sort()) {
  const rel = path.relative(ROOT, abs);
  if (!isCoveredByFiles(rel)) {
    errors.push(`studio transitive import missing from package.json#files: ${rel}`);
  }
}

// 3. Host manifests and declared paths
const manifestPaths = [
  "plugin.json",
  ".antigravity-plugin/plugin.json",
  ".claude-plugin/plugin.json",
  ".claude-plugin/marketplace.json",
  ".codex-plugin/plugin.json",
  ".agents/plugins/marketplace.json",
  ".cursor-plugin/plugin.json",
  ".omp-plugin/marketplace.json",
  ".kimi-plugin/plugin.json",
  ".grok-plugin/plugin.json",
  ".devin-plugin/plugin.json",
  "gemini-extension.json",
];

for (const mp of manifestPaths) {
  const full = path.join(ROOT, mp);
  if (!fs.existsSync(full)) {
    errors.push(`missing host manifest: ${mp}`);
    continue;
  }
  let json;
  try {
    json = JSON.parse(fs.readFileSync(full, "utf-8"));
  } catch (err) {
    errors.push(`invalid JSON in ${mp}: ${err.message}`);
    continue;
  }
  if (!isCoveredByFiles(mp)) {
    errors.push(`host manifest missing from package.json#files: ${mp}`);
  }
  if (mp === "plugin.json" && "$schema" in json) {
    errors.push("root plugin.json must not declare $schema");
  }
  if (typeof json.skills === "string" && !fs.existsSync(path.join(ROOT, json.skills))) {
    errors.push(`${mp} declares missing skills path: ${json.skills}`);
  }
  if (typeof json.hooks === "string" && !fs.existsSync(path.join(ROOT, json.hooks))) {
    errors.push(`${mp} declares missing hooks path: ${json.hooks}`);
  }
  if (typeof json.logo === "string" && !fs.existsSync(path.join(ROOT, json.logo))) {
    errors.push(`${mp} declares missing logo path: ${json.logo}`);
  }
}

// Runtime adapters
for (const adapter of [".opencode/plugins/marketing-cli.js", ".pi/extensions/marketing-cli.ts"]) {
  if (!fs.existsSync(path.join(ROOT, adapter))) {
    errors.push(`missing runtime adapter: ${adapter}`);
  } else if (!isCoveredByFiles(adapter)) {
    errors.push(`runtime adapter missing from package.json#files: ${adapter}`);
  }
}

// 4. skills-manifest.json <-> skills/ disk parity
const skillsManifest = JSON.parse(fs.readFileSync(path.join(ROOT, "skills-manifest.json"), "utf-8"));
const manifestSkillNames = Object.keys(skillsManifest.skills || {});
const diskSkillNames = fs
  .readdirSync(path.join(ROOT, "skills"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, "skills", d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();

for (const s of diskSkillNames) {
  if (!manifestSkillNames.includes(s)) errors.push(`skill on disk missing from manifest: ${s}`);
}
for (const s of manifestSkillNames) {
  if (!diskSkillNames.includes(s)) errors.push(`skill in manifest missing on disk: ${s}`);
}

// 5. tools/clis/manifest.json parity
const clisDir = path.join(ROOT, "tools/clis");
const clisManifestPath = path.join(clisDir, "manifest.json");
if (!fs.existsSync(clisManifestPath)) {
  errors.push("missing tools/clis/manifest.json");
} else {
  const clisManifest = JSON.parse(fs.readFileSync(clisManifestPath, "utf-8"));
  const entries = Array.isArray(clisManifest.clis)
    ? clisManifest.clis
    : Object.values(clisManifest.tools || clisManifest);
  for (const item of entries) {
    const file = typeof item === "string" ? item : item?.file || item?.script;
    if (file && !fs.existsSync(path.join(ROOT, file)) && !fs.existsSync(path.join(clisDir, file))) {
      errors.push(`tools/clis/manifest.json references missing file: ${file}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`verify-bundle FAILED (${errors.length} issue(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `verify-bundle OK: ${diskSkillNames.length} skills, ${manifestPaths.length} host manifests, ${resolvedSrc.size} studio src deps covered, 0 missing files.`,
);
