#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const packageRoot = path.resolve(__dirname, "..");
const skillsSource = path.join(packageRoot, "skills");
const agentsSource = path.join(packageRoot, "agents");
const skillsManifestPath = path.join(packageRoot, "skills-manifest.json");
const agentsManifestPath = path.join(packageRoot, "agents-manifest.json");

const isGlobalInstall =
  process.env.npm_config_global === "true" ||
  process.env.npm_config_global === "1" ||
  process.env.MKTG_POSTINSTALL_FORCE === "1";

const log = (message) => {
  if (process.env.MKTG_POSTINSTALL_QUIET !== "1") {
    console.error(message);
  }
};

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, "utf8"));

// Mirror of src/core/hosts.ts (plain CJS, zero deps) so postinstall supports
// Claude Code, Codex, Antigravity, Cursor, OpenCode, Pi, Cline, and Windsurf.
const HOST_DEFINITIONS = {
  claude: {
    skillsDir: (home) => path.join(home, ".claude", "skills"),
    agentsDir: (home) => path.join(home, ".claude", "agents"),
    parentDir: (home) => path.join(home, ".claude"),
    detectDirs: (home) => [path.join(home, ".claude")],
  },
  codex: {
    skillsDir: (home) => path.join(home, ".agents", "skills"),
    agentsDir: (home) => path.join(home, ".codex", "agents"),
    parentDir: (home) => path.join(home, ".codex"),
    detectDirs: (home) => [path.join(home, ".codex")],
  },
  antigravity: {
    skillsDir: (home) => path.join(home, ".gemini", "config", "plugins", "marketing-cli", "skills"),
    agentsDir: (home) => path.join(home, ".gemini", "config", "plugins", "marketing-cli", "agents"),
    parentDir: (home) => path.join(home, ".gemini", "config", "plugins", "marketing-cli"),
    detectDirs: (home) => [
      path.join(home, ".gemini", "config", "plugins"),
      path.join(home, ".gemini", "antigravity"),
    ],
  },
  cursor: {
    skillsDir: (home) => path.join(home, ".cursor", "skills"),
    agentsDir: (home) => path.join(home, ".cursor", "agents"),
    parentDir: (home) => path.join(home, ".cursor"),
    detectDirs: (home) => [path.join(home, ".cursor")],
  },
  opencode: {
    skillsDir: (home) => path.join(home, ".config", "opencode", "skills"),
    agentsDir: (home) => path.join(home, ".config", "opencode", "agents"),
    parentDir: (home) => path.join(home, ".config", "opencode"),
    detectDirs: (home) => [path.join(home, ".config", "opencode")],
  },
  pi: {
    skillsDir: (home) => path.join(home, ".pi", "agent", "skills"),
    agentsDir: (home) => path.join(home, ".pi", "agent", "agents"),
    parentDir: (home) => path.join(home, ".pi"),
    detectDirs: (home) => [path.join(home, ".pi")],
  },
  cline: {
    skillsDir: (home) => path.join(home, ".cline", "skills"),
    agentsDir: (home) => path.join(home, ".cline", "agents"),
    parentDir: (home) => path.join(home, ".cline"),
    detectDirs: (home) => [path.join(home, ".cline")],
  },
  windsurf: {
    skillsDir: (home) => path.join(home, ".codeium", "windsurf", "skills"),
    agentsDir: (home) => path.join(home, ".codeium", "windsurf", "agents"),
    parentDir: (home) => path.join(home, ".codeium", "windsurf"),
    detectDirs: (home) => [path.join(home, ".codeium", "windsurf")],
  },
};

const ALL_HOSTS = Object.keys(HOST_DEFINITIONS);

// Resolve symlinks even when the leaf directory does not exist yet.
const safeRealpath = (targetPath) => {
  const abs = path.resolve(targetPath);
  const trailing = [];
  let current = abs;
  while (true) {
    if (fs.existsSync(current)) {
      try {
        const real = fs.realpathSync(current);
        return trailing.length === 0 ? real : path.join(real, ...trailing.reverse());
      } catch {
        return abs;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) return abs;
    trailing.push(current.slice(parent.length + (parent.endsWith("/") ? 0 : 1)));
    current = parent;
  }
};

const resolveHosts = (home) => {
  const raw = (process.env.MKTG_HOSTS || "auto").trim().toLowerCase();
  if (raw === "all") return ALL_HOSTS;
  if (raw && raw !== "auto") {
    const picked = raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => Object.prototype.hasOwnProperty.call(HOST_DEFINITIONS, s));
    if (picked.length > 0) return [...new Set(picked)];
  }
  const detected = ALL_HOSTS.filter((id) =>
    HOST_DEFINITIONS[id].detectDirs(home).some((d) => fs.existsSync(d)),
  );
  return detected.length > 0 ? detected : ["claude"];
};

const dedupeTargetDirs = (entries) => {
  const seen = new Set();
  const unique = [];
  for (const entry of entries) {
    const real = safeRealpath(entry.dir);
    if (!seen.has(real)) {
      seen.add(real);
      unique.push({ ...entry, realDir: real });
    }
  }
  return unique;
};

// Resolve the real user's home directory + ownership info.
// Under `sudo npm i -g ...`, HOME/os.homedir() resolve to root's home.
const resolveRealHome = () => {
  const sudoUser = process.env.SUDO_USER;
  const sudoUidRaw = process.env.SUDO_UID;
  const sudoGidRaw = process.env.SUDO_GID;

  if (!sudoUser) {
    return { home: os.homedir(), uid: null, gid: null, viaSudo: false };
  }

  const uid = sudoUidRaw ? parseInt(sudoUidRaw, 10) : null;
  const gid = sudoGidRaw ? parseInt(sudoGidRaw, 10) : null;

  if (process.env.MKTG_TEST_REAL_HOME) {
    return { home: process.env.MKTG_TEST_REAL_HOME, uid, gid, viaSudo: true };
  }

  const guess = process.platform === "darwin" ? `/Users/${sudoUser}` : `/home/${sudoUser}`;
  if (fs.existsSync(guess)) {
    return { home: guess, uid, gid, viaSudo: true };
  }

  try {
    const { execFileSync } = require("node:child_process");
    if (process.platform === "darwin") {
      const out = execFileSync(
        "dscl",
        [".", "-read", `/Users/${sudoUser}`, "NFSHomeDirectory"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 },
      );
      const match = out.match(/NFSHomeDirectory:\s*(.+?)\s*$/m);
      if (match && match[1] && fs.existsSync(match[1])) {
        return { home: match[1], uid, gid, viaSudo: true };
      }
    } else {
      const out = execFileSync("getent", ["passwd", sudoUser], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 5000,
      });
      const parts = out.split(":");
      if (parts.length >= 6 && parts[5] && fs.existsSync(parts[5])) {
        return { home: parts[5], uid, gid, viaSudo: true };
      }
    }
  } catch {
    // Fall through to graceful skip below.
  }

  return { home: null, uid, gid, viaSudo: true };
};

const chownRecursive = (target, uid, gid) => {
  if (uid === null || gid === null) return;
  try {
    const stat = fs.lstatSync(target);
    fs.lchownSync(target, uid, gid);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
        chownRecursive(path.join(target, entry.name), uid, gid);
      }
    }
  } catch (err) {
    log(`warning: chown failed for ${target}: ${err && err.message ? err.message : String(err)}. You may need to run: sudo chown -R $(whoami) ${target}`);
  }
};

const copyFilePreservingMode = (source, target) => {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  const mode = fs.statSync(source).mode;
  if (mode & 0o111) {
    fs.chmodSync(target, 0o755);
  }
};

const copyDirectory = (source, target) => {
  if (!fs.existsSync(source)) return;

  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const targetPath = path.join(target, entry.name);

    if (entry.isDirectory()) {
      copyDirectory(sourcePath, targetPath);
    } else if (entry.isFile()) {
      copyFilePreservingMode(sourcePath, targetPath);
    }
  }
};

const installSkillsToDir = (manifest, targetRoot) => {
  let installed = 0;
  fs.mkdirSync(targetRoot, { recursive: true });

  for (const skillName of Object.keys(manifest.skills ?? {})) {
    const sourceDir = path.join(skillsSource, skillName);
    const skillFile = path.join(sourceDir, "SKILL.md");
    if (!fs.existsSync(skillFile)) continue;

    copyDirectory(sourceDir, path.join(targetRoot, skillName));
    installed += 1;
  }

  return installed;
};

const installAgentsToDir = (manifest, targetRoot) => {
  let installed = 0;
  fs.mkdirSync(targetRoot, { recursive: true });

  for (const [agentName, entry] of Object.entries(manifest.agents ?? {})) {
    if (!entry || typeof entry.file !== "string") continue;

    const sourceFile = path.join(agentsSource, entry.file);
    if (!fs.existsSync(sourceFile)) continue;

    copyFilePreservingMode(sourceFile, path.join(targetRoot, `mktg-${agentName}.md`));
    installed += 1;
  }

  return installed;
};

try {
  if (!isGlobalInstall) {
    log("mktg postinstall: skipped skill install for non-global install. Run `mktg init` when ready.");
    process.exit(0);
  }

  const { home, uid, gid, viaSudo } = resolveRealHome();

  if (viaSudo && !home) {
    log("warning: mktg postinstall detected sudo install but could not resolve your real home directory.");
    log("    Skills were NOT installed. Run `mktg update --host auto` (as your normal user) after install completes.");
    process.exit(0);
  }

  const hosts = resolveHosts(home);
  if (viaSudo) {
    log(`mktg postinstall: detected sudo install - installing to ${home} for host(s): ${hosts.join(", ")}.`);
  }

  const skillsManifest = readJson(skillsManifestPath);
  const agentsManifest = readJson(agentsManifestPath);

  const uniqueSkillTargets = dedupeTargetDirs(
    hosts.map((host) => ({
      host,
      dir: HOST_DEFINITIONS[host].skillsDir(home),
      parentDir: HOST_DEFINITIONS[host].parentDir(home),
    })),
  );
  const uniqueAgentTargets = dedupeTargetDirs(
    hosts.map((host) => ({
      host,
      dir: HOST_DEFINITIONS[host].agentsDir(home),
      parentDir: HOST_DEFINITIONS[host].parentDir(home),
    })),
  );

  const touchedParents = new Set();
  let skillsCount = 0;
  for (const target of uniqueSkillTargets) {
    skillsCount = installSkillsToDir(skillsManifest, target.dir);
    touchedParents.add(safeRealpath(target.parentDir));
    if (viaSudo) {
      chownRecursive(target.realDir, uid, gid);
    }
  }

  let agentsCount = 0;
  for (const target of uniqueAgentTargets) {
    agentsCount = installAgentsToDir(agentsManifest, target.dir);
    touchedParents.add(safeRealpath(target.parentDir));
    if (viaSudo) {
      chownRecursive(target.realDir, uid, gid);
    }
  }

  if (viaSudo) {
    for (const parent of touchedParents) {
      chownRecursive(parent, uid, gid);
    }
  }

  log(
    `mktg postinstall: installed ${skillsCount} skills (${uniqueSkillTargets.length} dir(s)) and ${agentsCount} agents (${uniqueAgentTargets.length} dir(s)) for host(s): ${hosts.join(", ")}.`,
  );

  const optionalDeps = [
    {
      pkg: "@higgsfield/cli",
      purpose: "AI image + video generation (powers higgsfield-generate / soul-id skills)",
    },
  ];

  if (process.env.MKTG_INSTALL_OPTIONAL_DEPS === "1") {
    const { execFileSync } = require("node:child_process");
    for (const dep of optionalDeps) {
      try {
        execFileSync("npm", ["i", "-g", dep.pkg], { stdio: "ignore", timeout: 120_000 });
        log(`mktg postinstall: installed ${dep.pkg} - ${dep.purpose}.`);
      } catch (_err) {
        log(`mktg postinstall: skipped ${dep.pkg} (install failed; run \`npm i -g ${dep.pkg}\` manually).`);
      }
    }
  } else {
    for (const dep of optionalDeps) {
      log(`mktg postinstall: optional: \`npm i -g ${dep.pkg}\` - ${dep.purpose}. Run \`mktg doctor\` to see what is missing.`);
    }
  }

  log("mktg postinstall: for Exa web research skills, set EXA_API_KEY (https://dashboard.exa.ai/api-keys); repo ships `.mcp.json`.");
  log("mktg postinstall: run `mktg init` inside a project to scaffold brand memory.");
} catch (error) {
  log(`mktg postinstall: skipped skill install (${error && error.message ? error.message : String(error)}).`);
  log("mktg postinstall: run `mktg init` manually after install.");
  process.exit(0);
}
