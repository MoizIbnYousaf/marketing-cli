#!/usr/bin/env node

// Single-source the skill count, version, and descriptions across every public
// host manifest and surface.
//
// Source of truth:
//   - skills-manifest.json (skill counts: marketingSkillCount = total - 1, totalSkillCount = total)
//   - agents-manifest.json (agent count)
//   - package.json (canonical name and version)
//
// Modes:
//   node scripts/derive-counts.cjs          Write updated counts/descriptions in place
//   node scripts/derive-counts.cjs --check  Read-only CI parity check (exit 1 on drift)

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const CHECK_MODE = process.argv.includes("--check");

const log = (message) => {
  if (process.env.MKTG_PREPACK_QUIET !== "1") {
    console.error(`[derive-counts] ${message}`);
  }
};

// ---------------------------------------------------------------------------
// Source of truth
// ---------------------------------------------------------------------------

const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf-8"));
const canonicalName = pkg.name;
const canonicalVersion = pkg.version;

const skillsManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "skills-manifest.json"), "utf-8"));
const skillKeys =
  skillsManifest.skills && typeof skillsManifest.skills === "object"
    ? Object.keys(skillsManifest.skills)
    : null;
if (!skillKeys || skillKeys.length === 0) {
  console.error("[derive-counts] skills-manifest.json has no .skills entries - refusing to run.");
  process.exit(1);
}
if (!skillKeys.includes("cmo")) {
  console.error("[derive-counts] skills-manifest.json missing the `cmo` entry - refusing to run.");
  process.exit(1);
}
const totalSkillCount = skillKeys.length;
const marketingSkillCount = totalSkillCount - 1;

const agentsManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "agents-manifest.json"), "utf-8"));
const agentKeys =
  agentsManifest.agents && typeof agentsManifest.agents === "object"
    ? Object.keys(agentsManifest.agents)
    : null;
if (!agentKeys || agentKeys.length === 0) {
  console.error("[derive-counts] agents-manifest.json has no .agents entries - refusing to run.");
  process.exit(1);
}
const agentCount = agentKeys.length;

// Canonical strings derived from the counts.
const PLUGIN_DESCRIPTION = `Agent-native marketing playbook CLI: ${totalSkillCount} skills, ${agentCount} research/review agents, brand memory, and /cmo orchestration.`;
const PACKAGE_DESCRIPTION = `Agent-native marketing playbook: ${totalSkillCount} skills, ${agentCount} research/review agents, brand memory that compounds, plus a local Studio dashboard (beta). One install, then /cmo in Claude Code walks you through a 4-question setup wizard. CLI for the agent, Studio for the human.`;
const CODEX_LONG_DESCRIPTION = `Install one CLI and give your agent ${marketingSkillCount} marketing skills, ${agentCount} research/review agents, persistent brand memory, native publishing workflows, and a local marketing studio.`;

// ---------------------------------------------------------------------------
// JSON field patches across all 14-host native manifests
// ---------------------------------------------------------------------------

/** @type {Array<{file: string, required?: boolean, patches: Array<{path: ReadonlyArray<string|number>, value: string}>}>} */
const JSON_PATCHES = [
  { file: "package.json", required: true, patches: [{ path: ["description"], value: PACKAGE_DESCRIPTION }] },
  { file: "plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".antigravity-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".claude-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".claude-plugin/marketplace.json", required: true, patches: [
    { path: ["plugins", 0, "name"], value: canonicalName },
    { path: ["plugins", 0, "version"], value: canonicalVersion },
    { path: ["plugins", 0, "description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".codex-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
    { path: ["interface", "longDescription"], value: CODEX_LONG_DESCRIPTION },
  ] },
  { file: ".cursor-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".omp-plugin/marketplace.json", required: true, patches: [
    { path: ["plugins", 0, "name"], value: canonicalName },
    { path: ["plugins", 0, "version"], value: canonicalVersion },
    { path: ["plugins", 0, "description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".kimi-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
    { path: ["interface", "longDescription"], value: CODEX_LONG_DESCRIPTION },
  ] },
  { file: ".grok-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: ".devin-plugin/plugin.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
  { file: "gemini-extension.json", required: true, patches: [
    { path: ["name"], value: canonicalName },
    { path: ["version"], value: canonicalVersion },
    { path: ["description"], value: PLUGIN_DESCRIPTION },
  ] },
];

const getAt = (root, p) => {
  let cursor = root;
  for (const key of p) {
    if (cursor === null || typeof cursor !== "object") return undefined;
    cursor = cursor[key];
  }
  return cursor;
};

const setAt = (root, p, value) => {
  let cursor = root;
  for (let i = 0; i < p.length - 1; i++) {
    cursor = cursor[p[i]];
    if (cursor === null || typeof cursor !== "object") {
      throw new Error(`derive-counts: missing intermediate at ${p.slice(0, i + 1).join(".")}`);
    }
  }
  cursor[p[p.length - 1]] = value;
};

const drifts = [];
let touched = 0;

for (const { file, required, patches } of JSON_PATCHES) {
  const fullPath = path.join(REPO_ROOT, file);
  if (!fs.existsSync(fullPath)) {
    if (required && CHECK_MODE) {
      drifts.push(`missing required manifest: ${file}`);
    } else {
      log(`skipping missing file: ${file}`);
    }
    continue;
  }
  const before = fs.readFileSync(fullPath, "utf-8");
  const json = JSON.parse(before);
  if (CHECK_MODE) {
    for (const { path: p, value } of patches) {
      const actual = getAt(json, p);
      if (actual !== value) {
        drifts.push(`${file} [${p.join(".")}]: expected ${JSON.stringify(value)}, got ${JSON.stringify(actual)}`);
      }
    }
  } else {
    for (const { path: p, value } of patches) setAt(json, p, value);
    const after = JSON.stringify(json, null, 2) + "\n";
    if (after !== before) {
      fs.writeFileSync(fullPath, after);
      log(`rewrote ${file}`);
      touched++;
    }
  }
}

// Host-specific structural invariants in --check mode
if (CHECK_MODE) {
  const rootPluginPath = path.join(REPO_ROOT, "plugin.json");
  if (fs.existsSync(rootPluginPath)) {
    const rootPlugin = JSON.parse(fs.readFileSync(rootPluginPath, "utf-8"));
    if ("$schema" in rootPlugin) {
      drifts.push("plugin.json must remain schema-less (no $schema key)");
    }
  }
  const codexMarketPath = path.join(REPO_ROOT, ".agents/plugins/marketplace.json");
  if (!fs.existsSync(codexMarketPath)) {
    drifts.push("missing required manifest: .agents/plugins/marketplace.json");
  } else {
    const cm = JSON.parse(fs.readFileSync(codexMarketPath, "utf-8"));
    const src = cm.plugins?.[0]?.source;
    if (!src || src.source !== "local" || src.path !== "./") {
      drifts.push('.agents/plugins/marketplace.json must use {"source": "local", "path": "./"}');
    }
  }
  const ompMarketPath = path.join(REPO_ROOT, ".omp-plugin/marketplace.json");
  if (fs.existsSync(ompMarketPath)) {
    const om = JSON.parse(fs.readFileSync(ompMarketPath, "utf-8"));
    if (!om.plugins?.[0]?.version) {
      drifts.push(".omp-plugin/marketplace.json plugins[0].version is required for omp updates");
    }
  }
  for (const requiredFile of [".opencode/plugins/marketing-cli.js", ".pi/extensions/marketing-cli.ts"]) {
    if (!fs.existsSync(path.join(REPO_ROOT, requiredFile))) {
      drifts.push(`missing required host adapter: ${requiredFile}`);
    }
  }
  if (!pkg.pi || !Array.isArray(pkg.pi.extensions) || !Array.isArray(pkg.pi.skills)) {
    drifts.push("package.json missing pi.{extensions,skills} config");
  }
}

// ---------------------------------------------------------------------------
// Markdown / TS surface patches - anchored regex on count tokens.
// ---------------------------------------------------------------------------

/** @type {Array<{file: string, replacements: Array<{pattern: RegExp, replacement: string}>}>} */
const TEXT_PATCHES = [
  {
    file: "studio/README.md",
    replacements: [
      { pattern: /(\d+)\s+marketing\s+skills/g, replacement: `${marketingSkillCount} marketing skills` },
      { pattern: /(\d+)\s+skills(\s+\+\s+studio launcher)/g, replacement: `${totalSkillCount} skills$2` },
    ],
  },
  {
    file: "studio/CLAUDE.md",
    replacements: [
      { pattern: /(\d+)\s+marketing\s+skills/g, replacement: `${marketingSkillCount} marketing skills` },
      { pattern: /\b(\d+)\s+skills(?![-\w)])/g, replacement: `${totalSkillCount} skills` },
    ],
  },
  {
    file: "studio/app/layout.tsx",
    replacements: [
      {
        pattern: /(powered by \/cmo[^"]*?)(\d+)(\s+skills)/g,
        replacement: `$1${totalSkillCount}$3`,
      },
    ],
  },
];

for (const { file, replacements } of TEXT_PATCHES) {
  const fullPath = path.join(REPO_ROOT, file);
  if (!fs.existsSync(fullPath)) {
    log(`skipping missing file: ${file}`);
    continue;
  }
  const before = fs.readFileSync(fullPath, "utf-8");
  let after = before;
  for (const { pattern, replacement } of replacements) {
    after = after.replace(pattern, replacement);
  }
  if (CHECK_MODE) {
    if (after !== before) {
      drifts.push(`${file} has stale skill count (run node scripts/derive-counts.cjs)`);
    }
  } else if (after !== before) {
    fs.writeFileSync(fullPath, after);
    log(`rewrote ${file}`);
    touched++;
  }
}

if (CHECK_MODE) {
  if (drifts.length > 0) {
    console.error(`[derive-counts] --check FAILED (${drifts.length} drift(s)):`);
    for (const d of drifts) console.error(`  - ${d}`);
    process.exit(1);
  }
  console.log(`[derive-counts] --check OK: ${marketingSkillCount} marketing + 1 orchestrator = ${totalSkillCount} skills, ${agentCount} agents, v${canonicalVersion} across all host manifests.`);
} else {
  log(`done. counts: ${marketingSkillCount} marketing skills + 1 orchestrator = ${totalSkillCount} total. files touched: ${touched}.`);
}
