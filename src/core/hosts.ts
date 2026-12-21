// mktg - Unified multi-host registry and symlink-safe path deduplication
// Single source of truth for setup, update, doctor, init, skills, and agents.

import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { userHome } from "./user-home";
import { compareSemver } from "./semver";

export type HostId =
  | "claude"
  | "codex"
  | "antigravity"
  | "cursor"
  | "opencode"
  | "pi"
  | "cline"
  | "windsurf";

export type HostSelector = HostId | "all" | "auto";

export const VALID_HOST_IDS: readonly HostId[] = [
  "claude",
  "codex",
  "antigravity",
  "cursor",
  "opencode",
  "pi",
  "cline",
  "windsurf",
] as const;

export const VALID_HOST_SELECTORS: readonly HostSelector[] = [
  ...VALID_HOST_IDS,
  "all",
  "auto",
] as const;

const HOST_ID_SET = new Set<string>(VALID_HOST_IDS);
const HOST_SELECTOR_SET = new Set<string>(VALID_HOST_SELECTORS);

export type HostDefinition = {
  readonly id: HostId;
  readonly displayName: string;
  readonly hooksSupported: boolean;
  readonly hookNote?: string;
  readonly skillsDir: (home: string, antigravityMode?: "plugin" | "skills") => string;
  readonly agentsDir: (home: string) => string;
  readonly hookConfigPath: (scopeDir: string, global: boolean) => string;
  readonly pluginManifestPath?: (home: string) => string;
  readonly detectDirs: (home: string) => readonly string[];
  readonly externalSkillPaths: (home: string) => readonly string[];
};

export const HOST_REGISTRY: Readonly<Record<HostId, HostDefinition>> = {
  claude: {
    id: "claude",
    displayName: "Claude Code",
    hooksSupported: true,
    skillsDir: (home) => join(home, ".claude", "skills"),
    agentsDir: (home) => join(home, ".claude", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".claude", "settings.json"),
    detectDirs: (home) => [join(home, ".claude")],
    externalSkillPaths: (home) => [
      join(home, ".claude", "skills"),
    ],
  },
  codex: {
    id: "codex",
    displayName: "Codex",
    hooksSupported: false,
    hookNote: "Codex does not currently share Claude Code's SessionStart settings.json hook contract. Use `mktg update --host codex` to sync skills/agents, and configure Codex hooks manually if desired.",
    skillsDir: (home) => join(home, ".agents", "skills"),
    agentsDir: (home) => join(home, ".codex", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".codex", "hooks.json"),
    detectDirs: (home) => [join(home, ".codex")],
    externalSkillPaths: (home) => [
      join(home, ".agents", "skills"),
      join(home, ".codex", "skills"),
    ],
  },
  antigravity: {
    id: "antigravity",
    displayName: "Antigravity",
    hooksSupported: false,
    hookNote: "Antigravity discovers plugins via ~/.gemini/config/plugins/marketing-cli/plugin.json and does not use Claude Code SessionStart hooks.",
    skillsDir: (home, mode = "plugin") =>
      mode === "skills"
        ? join(home, ".agents", "skills")
        : join(home, ".gemini", "config", "plugins", "marketing-cli", "skills"),
    agentsDir: (home) => join(home, ".gemini", "config", "plugins", "marketing-cli", "agents"),
    hookConfigPath: (scopeDir, global) =>
      global
        ? join(scopeDir, ".gemini", "config", "plugins", "marketing-cli", "plugin.json")
        : join(scopeDir, ".antigravity-plugin", "plugin.json"),
    pluginManifestPath: (home) =>
      join(home, ".gemini", "config", "plugins", "marketing-cli", "plugin.json"),
    detectDirs: (home) => [
      join(home, ".gemini", "config", "plugins"),
      join(home, ".gemini", "antigravity"),
    ],
    externalSkillPaths: (home) => [
      join(home, ".agents", "skills"),
    ],
  },
  cursor: {
    id: "cursor",
    displayName: "Cursor",
    hooksSupported: false,
    hookNote: "Cursor uses .cursor-plugin/ or ~/.cursor/skills rather than Claude Code SessionStart hooks. Run `mktg update --host cursor` to sync skills/agents.",
    skillsDir: (home) => join(home, ".cursor", "skills"),
    agentsDir: (home) => join(home, ".cursor", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".cursor", "hooks.json"),
    detectDirs: (home) => [join(home, ".cursor")],
    externalSkillPaths: (home) => [join(home, ".cursor", "skills")],
  },
  opencode: {
    id: "opencode",
    displayName: "OpenCode",
    hooksSupported: false,
    hookNote: "OpenCode uses .opencode/plugins/ adapters rather than Claude Code SessionStart hooks. Run `mktg update --host opencode` to sync skills/agents.",
    skillsDir: (home) => join(home, ".config", "opencode", "skills"),
    agentsDir: (home) => join(home, ".config", "opencode", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".opencode", "plugins", "marketing-cli.js"),
    detectDirs: (home) => [join(home, ".config", "opencode")],
    externalSkillPaths: (home) => [join(home, ".config", "opencode", "skills")],
  },
  pi: {
    id: "pi",
    displayName: "Pi",
    hooksSupported: false,
    hookNote: "Pi uses .pi/extensions/ rather than Claude Code SessionStart hooks. Run `mktg update --host pi` to sync skills/agents.",
    skillsDir: (home) => join(home, ".pi", "agent", "skills"),
    agentsDir: (home) => join(home, ".pi", "agent", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".pi", "extensions", "marketing-cli.ts"),
    detectDirs: (home) => [join(home, ".pi")],
    externalSkillPaths: (home) => [join(home, ".pi", "agent", "skills")],
  },
  cline: {
    id: "cline",
    displayName: "Cline",
    hooksSupported: false,
    hookNote: "Cline uses skills directories and .clinerules rather than Claude Code SessionStart hooks. Run `mktg update --host cline` to sync skills/agents.",
    skillsDir: (home) => join(home, ".cline", "skills"),
    agentsDir: (home) => join(home, ".cline", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".clinerules"),
    detectDirs: (home) => [join(home, ".cline")],
    externalSkillPaths: (home) => [join(home, ".cline", "skills")],
  },
  windsurf: {
    id: "windsurf",
    displayName: "Windsurf",
    hooksSupported: false,
    hookNote: "Windsurf does not share Claude Code SessionStart hooks. Run `mktg update --host windsurf` to sync skills/agents.",
    skillsDir: (home) => join(home, ".codeium", "windsurf", "skills"),
    agentsDir: (home) => join(home, ".codeium", "windsurf", "agents"),
    hookConfigPath: (scopeDir) => join(scopeDir, ".windsurf", "hooks.json"),
    detectDirs: (home) => [join(home, ".codeium", "windsurf")],
    externalSkillPaths: (home) => [join(home, ".codeium", "windsurf", "skills")],
  },
};

/**
 * Resolve symlinks on `targetPath` even when the leaf directory does not exist yet.
 * Walks upward to the nearest existing ancestor, resolves it via `realpathSync`,
 * and re-attaches the missing trailing segments.
 */
export const safeRealpath = (targetPath: string): string => {
  const abs = resolve(targetPath);
  const trailing: string[] = [];
  let current = abs;

  while (true) {
    if (existsSync(current)) {
      try {
        const real = realpathSync(current);
        return trailing.length === 0 ? real : join(real, ...trailing.reverse());
      } catch {
        return abs;
      }
    }
    const parent = dirname(current);
    if (parent === current) return abs;
    trailing.push(current.slice(parent.length + (parent.endsWith("/") ? 0 : 1)));
    current = parent;
  }
};

export const isHostId = (value: string): value is HostId => HOST_ID_SET.has(value);

export const parseHostSelector = (value: string | undefined): HostSelector | null => {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return HOST_SELECTOR_SET.has(normalized) ? (normalized as HostSelector) : null;
};

/** Extract `--host <value>` or `--host=<value>` from argv. Returns null on invalid value. */
export const parseHostFlag = (
  args: readonly string[],
  defaultHost: HostSelector = "claude",
): HostSelector | null => {
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--host") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) return null;
      return parseHostSelector(next);
    }
    if (a.startsWith("--host=")) {
      return parseHostSelector(a.slice("--host=".length));
    }
  }
  return defaultHost;
};

/** Detect which supported agent hosts appear installed under `home`. */
export const detectInstalledHosts = (home: string = userHome()): HostId[] => {
  const detected: HostId[] = [];
  for (const id of VALID_HOST_IDS) {
    if (HOST_REGISTRY[id].detectDirs(home).some((dir) => existsSync(dir))) {
      detected.push(id);
    }
  }
  return detected;
};

export type ResolvedHostTarget = {
  readonly host: HostId;
  readonly displayName: string;
  readonly skillsDir: string;
  readonly agentsDir: string;
  readonly realSkillsDir: string;
  readonly realAgentsDir: string;
  readonly aliasedSkillsTo?: HostId;
  readonly aliasedAgentsTo?: HostId;
  readonly hooksSupported: boolean;
  readonly hookNote?: string;
  readonly hookConfigPath: (scopeDir: string, global: boolean) => string;
  readonly pluginManifestPath?: string;
};

export type UniqueTargetDir = {
  readonly host: HostId;
  readonly dir: string;
  readonly realDir: string;
};

export type ResolvedHostTargets = {
  readonly selector: HostSelector;
  readonly hosts: readonly ResolvedHostTarget[];
  readonly uniqueSkillDirs: readonly UniqueTargetDir[];
  readonly uniqueAgentDirs: readonly UniqueTargetDir[];
};

export type ResolveHostOptions = {
  readonly home?: string;
  readonly antigravityMode?: "plugin" | "skills";
  readonly env?: NodeJS.ProcessEnv;
};

/**
 * Resolve a host selector (`claude | codex | antigravity | ... | auto | all`)
 * into deduplicated skills and agents target directories.
 *
 * When two hosts resolve to the same realpath (e.g. `~/.agents/skills -> ~/.claude/skills`),
 * the second host is marked with `aliasedSkillsTo: "claude"` and omitted from `uniqueSkillDirs`
 * so installers perform exactly one write.
 *
 * Antigravity also reads `~/.agents/skills`, where Codex gets its skills. When both are
 * targets, Antigravity shares that folder, so it does not list every skill twice.
 */
export const resolveHostTargets = (
  selector: HostSelector = "auto",
  options: ResolveHostOptions = {},
): ResolvedHostTargets => {
  const home = options.home ?? userHome();
  const env = options.env ?? process.env;
  let ids: HostId[];
  if (selector === "all") {
    ids = [...VALID_HOST_IDS];
  } else if (selector === "auto") {
    const envHosts = env.MKTG_HOSTS
      ?.split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is HostId => HOST_ID_SET.has(s));
    if (envHosts && envHosts.length > 0) {
      ids = [...new Set(envHosts)];
    } else {
      const detected = detectInstalledHosts(home);
      ids = detected.length > 0 ? detected : ["claude"];
    }
  } else {
    ids = [selector];
  }

  const antigravityMode = options.antigravityMode ?? (ids.includes("codex") ? "skills" : "plugin");

  const seenSkillReal = new Map<string, HostId>();
  const seenAgentReal = new Map<string, HostId>();
  const hosts: ResolvedHostTarget[] = [];
  const uniqueSkillDirs: UniqueTargetDir[] = [];
  const uniqueAgentDirs: UniqueTargetDir[] = [];

  for (const id of ids) {
    const def = HOST_REGISTRY[id];
    const skillsDir = def.skillsDir(home, antigravityMode);
    const agentsDir = def.agentsDir(home);
    const realSkillsDir = safeRealpath(skillsDir);
    const realAgentsDir = safeRealpath(agentsDir);

    const existingSkillOwner = seenSkillReal.get(realSkillsDir);
    const existingAgentOwner = seenAgentReal.get(realAgentsDir);

    if (!existingSkillOwner) {
      seenSkillReal.set(realSkillsDir, id);
      uniqueSkillDirs.push({ host: id, dir: skillsDir, realDir: realSkillsDir });
    }
    if (!existingAgentOwner) {
      seenAgentReal.set(realAgentsDir, id);
      uniqueAgentDirs.push({ host: id, dir: agentsDir, realDir: realAgentsDir });
    }

    hosts.push({
      host: id,
      displayName: def.displayName,
      skillsDir,
      agentsDir,
      realSkillsDir,
      realAgentsDir,
      ...(existingSkillOwner ? { aliasedSkillsTo: existingSkillOwner } : {}),
      ...(existingAgentOwner ? { aliasedAgentsTo: existingAgentOwner } : {}),
      hooksSupported: def.hooksSupported,
      ...(def.hookNote ? { hookNote: def.hookNote } : {}),
      hookConfigPath: def.hookConfigPath,
      ...(def.pluginManifestPath ? { pluginManifestPath: def.pluginManifestPath(home) } : {}),
    });
  }

  return { selector, hosts, uniqueSkillDirs, uniqueAgentDirs };
};

/** Deduplicated external skill roots across all supported hosts. */
export const getExternalSkillSearchRoots = (home: string = userHome()): string[] => {
  const seen = new Set<string>();
  const roots: string[] = [];

  for (const id of VALID_HOST_IDS) {
    for (const dir of HOST_REGISTRY[id].externalSkillPaths(home)) {
      const real = safeRealpath(dir);
      if (!seen.has(real)) {
        seen.add(real);
        roots.push(dir);
      }
    }
  }
  return roots;
};

/** Plugin root directories scanned for external plugin skills. */
export const getExternalPluginSearchRoots = (home: string = userHome()): string[] => {
  const candidates = [
    join(home, ".claude", "plugins"),
    join(home, ".gemini", "config", "plugins"),
    join(home, ".codex", "plugins", "cache"),
  ];
  const seen = new Set<string>();
  const roots: string[] = [];
  for (const dir of candidates) {
    const real = safeRealpath(dir);
    if (!seen.has(real)) {
      seen.add(real);
      roots.push(dir);
    }
  }
  return roots;
};

// ---------------------------------------------------------------------------
// Remotion official plugin scanner (shared by tool-registry + doctor)
// ---------------------------------------------------------------------------

export type RemotionPluginInstall = {
  readonly host: "codex" | "claude" | "antigravity";
  readonly store: string;
  readonly path: string;
  readonly manifestPath: string;
  readonly version: string;
  readonly stale: boolean;
};

const readManifestVersion = (manifestPath: string): string | null => {
  if (!existsSync(manifestPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(manifestPath, "utf8")) as { version?: unknown };
    return typeof parsed.version === "string" && parsed.version.trim().length > 0
      ? parsed.version.trim()
      : null;
  } catch {
    return null;
  }
};

const listSubdirs = (dir: string): string[] => {
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => join(dir, d.name));
  } catch {
    return [];
  }
};

/**
 * Scan Codex, Claude Code, and Antigravity/Gemini plugin stores for installed
 * official Remotion plugins and flag stale versions when multiple copies exist.
 */
export const scanRemotionPlugins = (
  home: string = userHome(),
): {
  readonly installs: readonly RemotionPluginInstall[];
  readonly latestVersion: string | null;
  readonly stale: readonly RemotionPluginInstall[];
} => {
  const found: Array<Omit<RemotionPluginInstall, "stale">> = [];
  const seenManifests = new Set<string>();

  const record = (
    host: RemotionPluginInstall["host"],
    store: string,
    dir: string,
    manifestPath: string,
  ): void => {
    const realManifest = safeRealpath(manifestPath);
    if (seenManifests.has(realManifest)) return;
    const version = readManifestVersion(manifestPath);
    if (!version) return;
    seenManifests.add(realManifest);
    found.push({ host, store, path: dir, manifestPath, version });
  };

  // Codex remote curated + legacy curated
  for (const dir of listSubdirs(join(home, ".codex", "plugins", "cache", "openai-curated-remote", "remotion"))) {
    record("codex", "openai-curated-remote", dir, join(dir, ".codex-plugin", "plugin.json"));
  }
  for (const dir of listSubdirs(join(home, ".codex", "plugins", "cache", "openai-curated", "remotion"))) {
    record("codex", "openai-curated", dir, join(dir, ".codex-plugin", "plugin.json"));
  }

  // Claude Code cache + marketplace
  for (const dir of listSubdirs(join(home, ".claude", "plugins", "cache", "remotion", "remotion"))) {
    record("claude", "cache", dir, join(dir, ".claude-plugin", "plugin.json"));
  }
  const claudeMarketplace = join(home, ".claude", "plugins", "marketplaces", "remotion");
  record("claude", "marketplace", claudeMarketplace, join(claudeMarketplace, ".claude-plugin", "plugin.json"));

  // Antigravity / Gemini
  const agyPlugin = join(home, ".gemini", "config", "plugins", "remotion");
  record("antigravity", "plugins", agyPlugin, join(agyPlugin, "plugin.json"));

  let latestVersion: string | null = null;
  for (const entry of found) {
    if (latestVersion === null || compareSemver(entry.version, latestVersion) > 0) {
      latestVersion = entry.version;
    }
  }

  const installs: RemotionPluginInstall[] = found.map((entry) => ({
    ...entry,
    stale: latestVersion !== null && compareSemver(entry.version, latestVersion) < 0,
  }));

  return {
    installs,
    latestVersion,
    stale: installs.filter((i) => i.stale),
  };
};
