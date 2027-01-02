#!/usr/bin/env node
// Checks the lists that the package is made from:
// 1. Every entry in package.json#files exists on disk.
// 2. All host manifests and runtime adapters exist and reference valid paths.
// 3. skills-manifest.json names every folder in skills/, and no other.
// 4. tools/clis/manifest.json entries exist on disk.
// Whether Studio runs from the package: scripts/smoke-linux.mjs.
// package.json#bin points to bin/mktg.sh, which starts the program of the matching
// @moizibnyousaf/marketing-cli-<target> package, or leaves it to bin/mktg.cjs (docs/PACKAGING.md).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE_ONLY = process.argv.includes("--source-only");
const BUILD_ARTIFACTS = new Set(["blood/bin"]);
const PLATFORM_TARGETS = ["darwin-arm64", "linux-x64", "linux-arm64"];
const PLATFORM_SCOPE_PREFIX = "@moizibnyousaf/marketing-cli-";
const errors = [];

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
const files = Array.isArray(pkg.files) ? pkg.files : [];

// 1. Every package.json#files entry exists on disk (and never bundles host-specific blood/bin)
for (const entry of files) {
  const normEntry = entry.replace(/\\/g, "/").replace(/\/$/, "");
  if (BUILD_ARTIFACTS.has(normEntry) || normEntry.startsWith("blood/bin/")) {
    errors.push(`package.json#files must not bundle single-arch build artifact: ${entry}`);
    continue;
  }
  if (entry.includes("*")) continue;
  if (!fs.existsSync(path.join(ROOT, entry))) {
    errors.push(`package.json#files entry missing on disk: ${entry}`);
  }
}

// 1a. Multi-arch optionalDependencies must match package.json#version
const optDeps = pkg.optionalDependencies && typeof pkg.optionalDependencies === "object" ? pkg.optionalDependencies : {};
for (const target of PLATFORM_TARGETS) {
  const name = `${PLATFORM_SCOPE_PREFIX}${target}`;
  if (optDeps[name] !== pkg.version) {
    errors.push(`package.json#optionalDependencies["${name}"] must equal ${pkg.version} (got ${JSON.stringify(optDeps[name])})`);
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

function isExecutableFile(absPath) {
  try {
    if (!fs.statSync(absPath).isFile()) return false;
    fs.accessSync(absPath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// 1b. Binary entrypoint checks
const binRel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.mktg;
if (typeof binRel !== "string" || binRel.trim() === "") {
  errors.push("package.json#bin.mktg is missing");
} else {
  const normBin = binRel.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!isCoveredByFiles(normBin)) {
    errors.push(`package.json#bin.mktg missing from package.json#files: ${normBin}`);
  }
  const binAbs = path.join(ROOT, normBin);
  const isBuildArtifact = [...BUILD_ARTIFACTS].some(
    (prefix) => normBin === prefix || normBin.startsWith(`${prefix}/`),
  );
  if (!SOURCE_ONLY || !isBuildArtifact) {
    if (!fs.existsSync(binAbs)) {
      errors.push(`package.json#bin.mktg missing on disk: ${normBin}`);
    } else if (!isExecutableFile(binAbs)) {
      errors.push(`package.json#bin.mktg is not executable: ${normBin}`);
    }
  }
}

// 1c. The launcher starts the program without Node, wherever a package manager puts it, and passes on what was typed.
// Yarn 2 and newer start it with Node, and that has to end the same way.
const target = `${process.platform}-${process.arch}`;
const launcher = path.join(ROOT, "bin/mktg.sh");
if (PLATFORM_TARGETS.includes(target) && fs.existsSync(launcher)) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mktg launcher ")));
  try {
    const script = (file, text) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
    };
    const program = `@moizibnyousaf/marketing-cli-${target}/bin/mktg`;
    script(path.join(tmp, "tools/node"), "echo node; exit 9");
    for (const [name, near] of [["inside", "marketing-cli/node_modules"], ["beside", "."], ["missing", null]]) {
      const modules = path.join(tmp, name, "node_modules");
      const root = path.join(modules, "marketing-cli");
      fs.mkdirSync(path.join(root, "bin"), { recursive: true });
      fs.mkdirSync(path.join(modules, ".bin"));
      for (const file of ["mktg.sh", "mktg.cjs", "why.sh", "package.json"]) fs.copyFileSync(path.join(ROOT, "bin", file), path.join(root, "bin", file));
      fs.chmodSync(path.join(root, "bin/mktg.sh"), 0o755);
      fs.writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
      fs.writeFileSync(path.join(root, "skills-manifest.json"), "{}");
      fs.symlinkSync("../marketing-cli/bin/mktg.sh", path.join(modules, ".bin/mktg"));
      if (near) script(path.join(modules, near, program), '[ "$1" = --version ] && exit; echo "$MKTG_CLI_ROOT|$#|$2"; exit 3');
      const env = { ...process.env, PATH: `${path.join(tmp, "tools")}:${process.env.PATH}` };
      delete env.MKTG_CLI_ROOT;
      const command = path.join(modules, ".bin/mktg");
      for (const [by, start] of [["itself", [command]], ["Node", [process.execPath, command]]]) {
        if (!near && by === "Node") continue;
        const ran = spawnSync(start[0], [...start.slice(1), "list", "a  $b"], { encoding: "utf8", env });
        const said = `${ran.stdout ?? ""}${ran.stderr ?? ""}`.trim();
        const [wanted, code] = near ? [`${root}|2|a  $b`, 3] : ["node", 9];
        if (said !== wanted || ran.status !== code) {
          errors.push(`bin/mktg.sh started by ${by}, program ${name}: expected "${wanted}" and exit ${code}, got "${said}" and exit ${ran.status}`);
        }
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// 1d. What a Linux lacks is said in the same words by the installer, which goes out alone, and by the launcher of npm.
const whatLinuxLacks = (file) => fs.readFileSync(path.join(ROOT, file), "utf-8").split(/^# --- .*\n/m)[1];
if (!whatLinuxLacks("install.sh") || whatLinuxLacks("install.sh") !== whatLinuxLacks("bin/why.sh")) {
  errors.push("install.sh and bin/why.sh say something else about a Linux that is too old or lacks a library. Copy the part between the two `# ---` lines");
}

if (!SOURCE_ONLY) {
  const bloodBinDir = path.join(ROOT, "blood/bin");
  if (fs.existsSync(bloodBinDir)) {
    const nativeMktg = path.join(bloodBinDir, "mktg");
    if (!fs.existsSync(nativeMktg)) {
      errors.push("blood/bin exists but blood/bin/mktg is missing");
    } else if (!isExecutableFile(nativeMktg)) {
      errors.push("blood/bin/mktg is not executable");
    }
  }
}

// 2. Host manifests and declared paths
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

// OpenCode 1 loads a package only when it names its server part. OpenCode 2 turns a plugin off that leaves out the place of a skill.
const OPENCODE = "./.opencode/plugins/marketing-cli.js";
if (pkg.exports?.["./server"] !== OPENCODE) errors.push(`package.json#exports["./server"] must be ${OPENCODE}`);
const { default: opencode } = await import(new URL(`.${OPENCODE}`, import.meta.url));
const added = [];
const collect = { transform: async (change) => change({ add: (one) => added.push(one) }) };
await opencode.setup({ skill: collect, command: { transform: async () => {} } });
if (added.length === 0 || added.some((skill) => !fs.existsSync(skill.location ?? ""))) errors.push(`${OPENCODE} registers a skill without its location`);

// 3. skills-manifest.json <-> skills/ disk parity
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

// 4. tools/clis/manifest.json parity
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
  `verify-bundle OK: ${diskSkillNames.length} skills, ${manifestPaths.length} host manifests, 0 missing files.`,
);
