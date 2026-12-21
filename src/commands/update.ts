// mktg update - Re-copy bundled skills/agents across one or more agent hosts
// AND optionally upgrade the installed npm package itself.
//
// Three modes, switched by flags:
//   1. default              -> re-copy bundled skills/agents (recovery/multi-host sync)
//   2. --check              -> query npm registry, compare semver, no writes
//   3. --upgrade            -> check, then run `npm i -g marketing-cli@latest`
//
// `--dry-run` previews mutations: in --upgrade it prints the npm command
// without spawning. `--check` is read-only and ignores --dry-run.

import { ok, err, type CommandHandler, type CommandResult, type CommandSchema } from "../types";
import { loadManifest, updateSkillsInDir, readSkillVersions, writeSkillVersions } from "../core/skills";
import { loadAgentManifest, syncPluginManifests, updateAgentsInDir } from "../core/agents";
import { bold, dim, green, yellow, red, isTTY, truncateTailWithHint } from "../core/output";
import { compareSemver } from "../core/semver";
import {
  parseHostFlag,
  resolveHostTargets,
  VALID_HOST_SELECTORS,
  type HostId,
  type HostSelector,
} from "../core/hosts";
import pkg from "../../package.json";

export { compareSemver };

export const schema: CommandSchema = {
  name: "update",
  description:
    "Re-sync bundled skills/agents across agent hosts (--host), check npm for newer mktg releases (--check), or upgrade the installed package (--upgrade)",
  flags: [
    {
      name: "--host",
      type: "string",
      required: false,
      default: "auto",
      description:
        "Target host(s) for skill/agent sync: claude | codex | antigravity | cursor | opencode | pi | cline | windsurf | auto | all",
    },
    {
      name: "--check",
      type: "boolean",
      required: false,
      default: false,
      description:
        "Query npm registry and compare against installed version. Read-only.",
    },
    {
      name: "--upgrade",
      type: "boolean",
      required: false,
      default: false,
      description:
        "Run `npm i -g marketing-cli@latest` if a newer version is available. Honors --dry-run.",
    },
  ],
  output: {
    "mode": "string - one of: \"sync\" | \"check\" | \"upgrade\"",
    "host": "string - sync mode: requested host selector",
    "hosts": "Array<{host, skillsDir, agentsDir, aliasedSkillsTo?, aliasedAgentsTo?, skills, agents}> - sync mode: per-host summary",
    "skills.updated": "string[] - sync mode: skills whose content changed",
    "skills.unchanged": "string[] - sync mode: skills already current",
    "skills.notBundled": "string[] - sync mode: skills in manifest but not bundled",
    "agents.updated": "string[] - sync mode: agents whose content changed",
    "agents.unchanged": "string[] - sync mode: agents already current",
    "agents.notBundled": "string[] - sync mode: agents in manifest but not bundled",
    "versionChanges": "{ skill, from, to }[] - sync mode: skills with version bumps",
    "totalSkills": "number - sync mode: total skills in manifest",
    "totalAgents": "number - sync mode: total installed/installable agents",
    "agentError": "string | null - sync mode: error if agent manifest failed to load",
    "current": "string - check/upgrade: installed marketing-cli version",
    "latest": "string - check/upgrade: latest version on the npm registry",
    "upgradeAvailable": "boolean - check/upgrade: true when latest > current",
    "upgradeCommand": "string - check/upgrade: shell command that performs the upgrade",
    "executed": "boolean - upgrade mode: true if npm install actually ran",
    "exitCode": "number | null - upgrade mode: npm install exit code (null if not run)",
    "stdout": "string - upgrade mode: captured stdout (truncated)",
    "stderr": "string - upgrade mode: captured stderr (truncated)",
  },
  examples: [
    { args: "mktg update --json", description: "Re-sync bundled skills and agents across detected hosts" },
    { args: "mktg update --host all --dry-run --json", description: "Preview multi-host sync without writing" },
    { args: "mktg update --check --json", description: "Check npm for a newer marketing-cli release (read-only)" },
    { args: "mktg update --upgrade", description: "Upgrade the installed marketing-cli to the latest npm version" },
    { args: "mktg update --upgrade --dry-run", description: "Preview the npm upgrade command without running it" },
  ],
  vocabulary: ["update", "upgrade", "sync skills", "refresh", "check version", "newer version", "multi-host"],
};

// ---------------------------------------------------------------------------
// Result shapes
// ---------------------------------------------------------------------------

type SkillSyncBucket = {
  readonly updated: readonly string[];
  readonly unchanged: readonly string[];
  readonly notBundled: readonly string[];
};

type AgentSyncBucket = {
  readonly updated: readonly string[];
  readonly unchanged: readonly string[];
  readonly notBundled: readonly string[];
  readonly failed: readonly string[];
};

type HostSyncSummary = {
  readonly host: HostId;
  readonly skillsDir: string;
  readonly agentsDir: string;
  readonly aliasedSkillsTo?: HostId;
  readonly aliasedAgentsTo?: HostId;
  readonly skills: SkillSyncBucket;
  readonly agents: AgentSyncBucket;
};

type SyncResult = {
  readonly mode: "sync";
  readonly host: HostSelector;
  readonly hosts: readonly HostSyncSummary[];
  readonly skills: SkillSyncBucket;
  readonly agents: AgentSyncBucket;
  readonly versionChanges: readonly { skill: string; from: string; to: string }[];
  readonly totalSkills: number;
  readonly totalAgents: number;
  readonly agentError: string | null;
};

type CheckResult = {
  readonly mode: "check";
  readonly current: string;
  readonly latest: string;
  readonly upgradeAvailable: boolean;
  readonly upgradeCommand: string;
};

type UpgradeResult = {
  readonly mode: "upgrade";
  readonly current: string;
  readonly latest: string;
  readonly upgradeAvailable: boolean;
  readonly upgradeCommand: string;
  readonly executed: boolean;
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
};

type UpdateOutcome = SyncResult | CheckResult | UpgradeResult;

// ---------------------------------------------------------------------------
// Flag parsing
// ---------------------------------------------------------------------------

const parseUpdateFlags = (args: readonly string[]): { check: boolean; upgrade: boolean } => {
  let check = false;
  let upgrade = false;
  for (const arg of args) {
    if (arg === "--check") check = true;
    else if (arg === "--upgrade") upgrade = true;
  }
  return { check, upgrade };
};

// ---------------------------------------------------------------------------
// npm registry lookup
// ---------------------------------------------------------------------------

const REGISTRY_URL = "https://registry.npmjs.org/marketing-cli/latest";
const REGISTRY_TIMEOUT_MS = 8000;

type LatestVersionFetch =
  | { ok: true; version: string }
  | { ok: false; reason: string };

let latestVersionFetcher: () => Promise<LatestVersionFetch> = async () => {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), REGISTRY_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(REGISTRY_URL, {
        signal: ctl.signal,
        headers: { accept: "application/json" },
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      return { ok: false, reason: `npm registry returned ${res.status}` };
    }
    const json = (await res.json()) as { version?: unknown };
    if (typeof json.version !== "string" || json.version.length === 0) {
      return { ok: false, reason: "npm registry payload missing 'version' field" };
    }
    return { ok: true, version: json.version };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, reason: `Failed to reach npm registry: ${msg}` };
  }
};

export const setLatestVersionFetcher = (
  fn: () => Promise<LatestVersionFetch>,
): (() => Promise<LatestVersionFetch>) => {
  const prev = latestVersionFetcher;
  latestVersionFetcher = fn;
  return prev;
};

// ---------------------------------------------------------------------------
// npm install spawn
// ---------------------------------------------------------------------------

const UPGRADE_COMMAND = "npm i -g marketing-cli@latest";

type UpgradeRun = {
  exitCode: number;
  stdout: string;
  stderr: string;
  eaccess: boolean;
};

let upgradeRunner: () => Promise<UpgradeRun> = async () => {
  const proc = Bun.spawn({
    cmd: ["npm", "i", "-g", "marketing-cli@latest"],
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });
  const [stdoutText, stderrText, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const eaccess = /EACCES|EPERM|permission denied/i.test(stderrText);
  return { exitCode, stdout: stdoutText, stderr: stderrText, eaccess };
};

export const setUpgradeRunner = (
  fn: () => Promise<UpgradeRun>,
): (() => Promise<UpgradeRun>) => {
  const prev = upgradeRunner;
  upgradeRunner = fn;
  return prev;
};

const truncate = (s: string, max = 4000): string =>
  truncateTailWithHint(s, max, "run the npm command directly");

// ---------------------------------------------------------------------------
// Sync mode (multi-host, symlink-deduplicated)
// ---------------------------------------------------------------------------

const runSync = async (
  flags: { dryRun: boolean; cwd: string; json: boolean },
  hostSelector: HostSelector,
): Promise<CommandResult<UpdateOutcome>> => {
  const manifest = await loadManifest();
  const resolved = resolveHostTargets(hostSelector);

  let agentManifest: Awaited<ReturnType<typeof loadAgentManifest>> | null = null;
  let agentError: string | null = null;
  try {
    agentManifest = await loadAgentManifest();
  } catch (e) {
    agentError = e instanceof Error ? e.message : String(e);
  }

  const skillUpdatedSet = new Set<string>();
  const skillUnchangedSet = new Set<string>();
  const skillNotBundledSet = new Set<string>();
  const agentUpdatedSet = new Set<string>();
  const agentUnchangedSet = new Set<string>();
  const agentNotBundledSet = new Set<string>();
  const agentFailedSet = new Set<string>();

  const skillResultsByReal = new Map<string, SkillSyncBucket>();
  const agentResultsByReal = new Map<string, AgentSyncBucket>();
  const hostSummaries: HostSyncSummary[] = [];

  await syncPluginManifests(resolved.hosts, flags.dryRun);

  for (const target of resolved.hosts) {
    let skillsRes = skillResultsByReal.get(target.realSkillsDir);
    if (!skillsRes) {
      skillsRes = await updateSkillsInDir(manifest, target.skillsDir, flags.dryRun);
      skillResultsByReal.set(target.realSkillsDir, skillsRes);
      for (const n of skillsRes.updated) {
        skillUpdatedSet.add(n);
        skillUnchangedSet.delete(n);
      }
      for (const n of skillsRes.unchanged) {
        if (!skillUpdatedSet.has(n)) skillUnchangedSet.add(n);
      }
      for (const n of skillsRes.notBundled) skillNotBundledSet.add(n);
    }

    let agentsRes: AgentSyncBucket = { updated: [], unchanged: [], notBundled: [], failed: [] };
    if (agentManifest) {
      const cached = agentResultsByReal.get(target.realAgentsDir);
      if (cached) {
        agentsRes = cached;
      } else {
        agentsRes = await updateAgentsInDir(agentManifest, target.agentsDir, flags.dryRun);
        agentResultsByReal.set(target.realAgentsDir, agentsRes);
        for (const n of agentsRes.updated) {
          agentUpdatedSet.add(n);
          agentUnchangedSet.delete(n);
        }
        for (const n of agentsRes.unchanged) {
          if (!agentUpdatedSet.has(n)) agentUnchangedSet.add(n);
        }
        for (const n of agentsRes.notBundled) agentNotBundledSet.add(n);
        for (const n of agentsRes.failed) agentFailedSet.add(n);
      }
    }

    hostSummaries.push({
      host: target.host,
      skillsDir: target.skillsDir,
      agentsDir: target.agentsDir,
      ...(target.aliasedSkillsTo ? { aliasedSkillsTo: target.aliasedSkillsTo } : {}),
      ...(target.aliasedAgentsTo ? { aliasedAgentsTo: target.aliasedAgentsTo } : {}),
      skills: skillsRes,
      agents: agentsRes,
    });
  }

  const skillsUpdate: SkillSyncBucket = {
    updated: Array.from(skillUpdatedSet),
    unchanged: Array.from(skillUnchangedSet),
    notBundled: Array.from(skillNotBundledSet),
  };
  const agentsUpdate: AgentSyncBucket = {
    updated: Array.from(agentUpdatedSet),
    unchanged: Array.from(agentUnchangedSet),
    notBundled: Array.from(agentNotBundledSet),
    failed: Array.from(agentFailedSet),
  };

  // Track version changes once against project .mktg/skill-versions.json
  const versionChanges: Array<{ skill: string; from: string; to: string }> = [];
  if (flags.cwd) {
    const installedVersions = await readSkillVersions(flags.cwd);
    for (const name of [...skillsUpdate.updated, ...skillsUpdate.unchanged]) {
      const manifestVersion = manifest.skills[name]?.version ?? "unknown";
      const installedVersion = installedVersions[name] ?? "unknown";
      if (manifestVersion !== installedVersion) {
        versionChanges.push({ skill: name, from: installedVersion, to: manifestVersion });
      }
    }
    if (!flags.dryRun && versionChanges.length > 0) {
      for (const change of versionChanges) {
        installedVersions[change.skill] = change.to;
      }
      await writeSkillVersions(flags.cwd, installedVersions);
    }
  }

  const result: SyncResult = {
    mode: "sync",
    host: hostSelector,
    hosts: hostSummaries,
    skills: skillsUpdate,
    agents: agentsUpdate,
    versionChanges,
    totalSkills: Object.keys(manifest.skills).length,
    totalAgents: agentsUpdate.updated.length + agentsUpdate.unchanged.length,
    agentError,
  };

  if (flags.json || !isTTY()) return ok(result);

  const lines: string[] = [];
  lines.push(bold(`mktg update (${hostSelector})`));
  lines.push("");

  if (flags.dryRun) {
    lines.push(dim("  (dry run - no changes written)"));
    lines.push("");
  }

  for (const h of hostSummaries) {
    const skillAlias = h.aliasedSkillsTo ? ` (skills aliased to ${h.aliasedSkillsTo})` : "";
    const agentAlias = h.aliasedAgentsTo ? ` (agents aliased to ${h.aliasedAgentsTo})` : "";
    lines.push(`  ${bold(h.host)}${dim(`${skillAlias}${agentAlias}`)}`);
    lines.push(dim(`    skills: ${h.skills.updated.length} updated, ${h.skills.unchanged.length} unchanged -> ${h.skillsDir}`));
    if (agentManifest) {
      lines.push(dim(`    agents: ${h.agents.updated.length} updated, ${h.agents.unchanged.length} unchanged -> ${h.agentsDir}`));
    }
  }
  lines.push("");

  if (skillsUpdate.updated.length > 0) {
    lines.push(green(`  ~ ${skillsUpdate.updated.length} skills updated`));
  }
  if (skillsUpdate.unchanged.length > 0) {
    lines.push(dim(`  = ${skillsUpdate.unchanged.length} skills unchanged`));
  }
  if (skillsUpdate.notBundled.length > 0) {
    lines.push(yellow(`  ? ${skillsUpdate.notBundled.length} skills not bundled yet`));
  }
  if (versionChanges.length > 0) {
    lines.push(green(`  ↑ ${versionChanges.length} version changes`));
    for (const vc of versionChanges) {
      lines.push(dim(`    ${vc.skill}: ${vc.from} -> ${vc.to}`));
    }
  }
  if (agentsUpdate.failed.length > 0) {
    lines.push(red(`  ! ${agentsUpdate.failed.length} agents failed to update`));
  }
  if (agentError) {
    lines.push(yellow(`  ? agents skipped: ${agentError}`));
  }

  lines.push("");
  lines.push(dim(`  ${result.totalSkills} skills, ${result.totalAgents} agents across ${hostSummaries.length} host(s)`));
  lines.push("");

  return ok(result, lines.join("\n"));
};

// ---------------------------------------------------------------------------
// Check + Upgrade modes
// ---------------------------------------------------------------------------

const runCheck = async (
  flags: { json: boolean },
): Promise<CommandResult<UpdateOutcome>> => {
  const current = pkg.version as string;
  const fetched = await latestVersionFetcher();
  if (!fetched.ok) {
    return err(
      "REGISTRY_UNREACHABLE",
      fetched.reason,
      [
        "Check your internet connection.",
        "Try again, or run the upgrade manually: `npm i -g marketing-cli@latest`",
      ],
      5,
    );
  }
  const upgradeAvailable = compareSemver(fetched.version, current) > 0;
  const result: CheckResult = {
    mode: "check",
    current,
    latest: fetched.version,
    upgradeAvailable,
    upgradeCommand: UPGRADE_COMMAND,
  };

  if (flags.json || !isTTY()) return ok(result);

  const lines: string[] = [];
  lines.push(bold("mktg update --check"));
  lines.push("");
  lines.push(`  installed: ${current}`);
  lines.push(`  latest:    ${fetched.version}`);
  lines.push("");
  if (upgradeAvailable) {
    lines.push(green(`  ↑ Upgrade available - run: ${UPGRADE_COMMAND}`));
    lines.push(dim(`     or: mktg update --upgrade`));
  } else {
    lines.push(dim(`  = up to date`));
  }
  lines.push("");
  return ok(result, lines.join("\n"));
};

const runUpgrade = async (
  flags: { dryRun: boolean; json: boolean },
): Promise<CommandResult<UpdateOutcome>> => {
  const current = pkg.version as string;
  const fetched = await latestVersionFetcher();
  if (!fetched.ok) {
    return err(
      "REGISTRY_UNREACHABLE",
      fetched.reason,
      [
        "Check your internet connection.",
        "Try again, or run the upgrade manually: `npm i -g marketing-cli@latest`",
      ],
      5,
    );
  }
  const upgradeAvailable = compareSemver(fetched.version, current) > 0;

  if (!upgradeAvailable) {
    const result: UpgradeResult = {
      mode: "upgrade",
      current,
      latest: fetched.version,
      upgradeAvailable: false,
      upgradeCommand: UPGRADE_COMMAND,
      executed: false,
      exitCode: null,
      stdout: "",
      stderr: "",
    };
    if (flags.json || !isTTY()) return ok(result);
    const lines = [
      bold("mktg update --upgrade"),
      "",
      `  installed: ${current}`,
      `  latest:    ${fetched.version}`,
      "",
      dim("  = already at latest version, nothing to upgrade"),
      "",
    ];
    return ok(result, lines.join("\n"));
  }

  if (flags.dryRun) {
    const result: UpgradeResult = {
      mode: "upgrade",
      current,
      latest: fetched.version,
      upgradeAvailable: true,
      upgradeCommand: UPGRADE_COMMAND,
      executed: false,
      exitCode: null,
      stdout: "",
      stderr: "",
    };
    if (flags.json || !isTTY()) return ok(result);
    const lines = [
      bold("mktg update --upgrade --dry-run"),
      "",
      `  installed: ${current}`,
      `  latest:    ${fetched.version}`,
      "",
      yellow(`  would run: ${UPGRADE_COMMAND}`),
      dim("  (dry run - npm not invoked)"),
      "",
    ];
    return ok(result, lines.join("\n"));
  }

  const run = await upgradeRunner();
  const result: UpgradeResult = {
    mode: "upgrade",
    current,
    latest: fetched.version,
    upgradeAvailable: true,
    upgradeCommand: UPGRADE_COMMAND,
    executed: true,
    exitCode: run.exitCode,
    stdout: truncate(run.stdout),
    stderr: truncate(run.stderr),
  };

  if (run.exitCode !== 0) {
    const suggestions = run.eaccess
      ? [
          "Your npm prefix is root-owned. Two safe options:",
          "  1. Re-run with sudo: `sudo mktg update --upgrade`",
          "  2. Switch to a user-owned prefix (recommended): nvm, fnm, or volta",
          "Docs: https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally",
        ]
      : [
          "Re-run the upgrade manually to see full npm output:",
          `  ${UPGRADE_COMMAND}`,
          "If the failure persists, check `npm config get prefix` and your npm version.",
        ];
    return err(
      run.eaccess ? "NPM_PERMISSION_DENIED" : "NPM_UPGRADE_FAILED",
      run.eaccess
        ? "npm install failed with EACCES - your global npm prefix is not writable."
        : `npm install exited with code ${run.exitCode}.`,
      suggestions,
      1,
    );
  }

  if (flags.json || !isTTY()) return ok(result);
  const lines = [
    bold("mktg update --upgrade"),
    "",
    `  installed: ${current}`,
    `  latest:    ${fetched.version}`,
    "",
    green("  ✓ upgraded - npm exited 0"),
    dim("  postinstall re-syncs skills and agents automatically."),
    "",
  ];
  return ok(result, lines.join("\n"));
};

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export const handler: CommandHandler<UpdateOutcome> = async (args, flags) => {
  const { check, upgrade } = parseUpdateFlags(args);

  if (check && upgrade) {
    return err(
      "INVALID_ARGS",
      "Pass either --check or --upgrade, not both.",
      [
        "`--check` is read-only; `--upgrade` runs the install. Pick one.",
        "Examples: `mktg update --check --json`, `mktg update --upgrade`",
      ],
      2,
    );
  }

  if (upgrade) return runUpgrade({ dryRun: flags.dryRun, json: flags.json });
  if (check) return runCheck({ json: flags.json });

  const hostSelector = parseHostFlag(args, "auto");
  if (!hostSelector) {
    return err(
      "INVALID_HOST",
      `Invalid --host value. Use one of: ${VALID_HOST_SELECTORS.join(", ")}.`,
      [
        "mktg update --host auto --json",
        "mktg update --host all --json",
      ],
      2,
    );
  }
  return runSync({ dryRun: flags.dryRun, cwd: flags.cwd, json: flags.json }, hostSelector);
};
