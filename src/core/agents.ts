// mktg - Agent registry, install, and integrity verification
// Reads agents-manifest.json, copies bundled agents to ~/.claude/agents/
// or any host-specific agents dir resolved via core/hosts.ts.

import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { userHome } from "./user-home";
import { safeRealpath, type ResolvedHostTarget } from "./hosts";
import type { AgentsManifest } from "../types";
import { getPackageRoot } from "./paths";

// Default install dir (Claude Code). Pass targetDir(s) for multi-host parity.
const defaultAgentsInstallDir = (): string => join(userHome(), ".claude", "agents");

// Namespace prefix to avoid collisions with other agents
const AGENT_PREFIX = "mktg-";

const dedupeDirs = (dirs: readonly string[]): string[] => {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const dir of dirs) {
    const real = safeRealpath(dir);
    if (!seen.has(real)) {
      seen.add(real);
      unique.push(dir);
    }
  }
  return unique;
};

// Load the manifest from package root
export const loadAgentManifest = async (): Promise<AgentsManifest> => {
  const manifestPath = join(getPackageRoot(), "agents-manifest.json");
  const file = Bun.file(manifestPath);
  const exists = await file.exists();
  if (!exists) {
    throw new Error(`agents-manifest.json not found at ${manifestPath}`);
  }
  return file.json() as Promise<AgentsManifest>;
};

// Get all agent names from manifest
export const getAgentNames = (manifest: AgentsManifest): string[] =>
  Object.keys(manifest.agents);

// Get the installed filename for an agent
const installedName = (agentName: string): string =>
  `${AGENT_PREFIX}${agentName}.md`;

// Find the bundled agent source path
const getBundledAgentPath = (manifest: AgentsManifest, agentName: string): string => {
  const entry = manifest.agents[agentName];
  if (!entry) throw new Error(`Agent ${agentName} not in manifest`);
  return join(getPackageRoot(), "agents", entry.file);
};

// Antigravity loads a plugin folder only when it has a plugin.json, so a sync into that
// folder has to put the bundled one next to the skills and agents.
export const syncPluginManifests = async (
  hosts: readonly ResolvedHostTarget[],
  dryRun: boolean = false,
): Promise<string[]> => {
  const written: string[] = [];
  for (const host of hosts) {
    if (!host.pluginManifestPath) continue;
    const bundled = await Bun.file(join(getPackageRoot(), ".antigravity-plugin", "plugin.json")).text();
    const installed = Bun.file(host.pluginManifestPath);
    if ((await installed.exists()) && (await installed.text()) === bundled) continue;
    if (!dryRun) await Bun.write(host.pluginManifestPath, bundled);
    written.push(host.pluginManifestPath);
  }
  return written;
};

// Check which agents are installed
export const getAgentInstallStatus = async (
  manifest: AgentsManifest,
  targetDir?: string,
): Promise<Record<string, { installed: boolean; path: string }>> => {
  const installRoot = targetDir ?? defaultAgentsInstallDir();
  const result: Record<string, { installed: boolean; path: string }> = {};

  for (const name of getAgentNames(manifest)) {
    const agentFile = join(installRoot, installedName(name));
    const exists = await Bun.file(agentFile).exists();
    result[name] = { installed: exists, path: agentFile };
  }

  return result;
};

// Install all bundled agents into a single target directory
export const installAgentsInDir = async (
  manifest: AgentsManifest,
  targetDir: string,
  dryRun: boolean = false,
): Promise<{ installed: string[]; skipped: string[]; failed: string[] }> => {
  const installed: string[] = [];
  const skipped: string[] = [];
  const failed: string[] = [];

  if (!dryRun) {
    await mkdir(targetDir, { recursive: true });
  }

  const writes: Promise<void>[] = [];

  for (const name of getAgentNames(manifest)) {
    const bundledPath = getBundledAgentPath(manifest, name);
    const bundledFile = Bun.file(bundledPath);

    const bundledExists = await bundledFile.exists();
    if (!bundledExists) {
      skipped.push(name);
      continue;
    }

    if (dryRun) {
      installed.push(name);
      continue;
    }

    const installPath = join(targetDir, installedName(name));

    writes.push(
      (async () => {
        try {
          const content = await bundledFile.text();
          await Bun.write(installPath, content);
          installed.push(name);
        } catch {
          failed.push(name);
        }
      })(),
    );
  }

  await Promise.all(writes);
  return { installed, skipped, failed };
};

// Install all agents from the package to ~/.claude/agents/ (or deduplicated targetDirs)
export const installAgents = async (
  manifest: AgentsManifest,
  dryRun: boolean = false,
  targetDirs?: readonly string[],
): Promise<{ installed: string[]; skipped: string[]; failed: string[] }> => {
  const targets = dedupeDirs(targetDirs && targetDirs.length > 0 ? targetDirs : [defaultAgentsInstallDir()]);
  const installedSet = new Set<string>();
  const skippedSet = new Set<string>();
  const failedSet = new Set<string>();

  for (const dir of targets) {
    const res = await installAgentsInDir(manifest, dir, dryRun);
    for (const name of res.installed) installedSet.add(name);
    for (const name of res.skipped) skippedSet.add(name);
    for (const name of res.failed) failedSet.add(name);
  }

  return {
    installed: Array.from(installedSet),
    skipped: Array.from(skippedSet),
    failed: Array.from(failedSet),
  };
};

// Update agents inside a single target directory
export const updateAgentsInDir = async (
  manifest: AgentsManifest,
  targetDir: string,
  dryRun: boolean = false,
): Promise<{ updated: string[]; unchanged: string[]; notBundled: string[]; failed: string[] }> => {
  const updated: string[] = [];
  const unchanged: string[] = [];
  const notBundled: string[] = [];
  const failed: string[] = [];

  if (!dryRun) {
    await mkdir(targetDir, { recursive: true });
  }

  for (const name of getAgentNames(manifest)) {
    const bundledPath = getBundledAgentPath(manifest, name);
    const installPath = join(targetDir, installedName(name));

    const bundledFile = Bun.file(bundledPath);
    const installedFile = Bun.file(installPath);

    const bundledExists = await bundledFile.exists();
    if (!bundledExists) {
      notBundled.push(name);
      continue;
    }

    const installedExists = await installedFile.exists();
    const bundledContent = await bundledFile.text();

    if (installedExists) {
      const installedContent = await installedFile.text();
      if (bundledContent === installedContent) {
        unchanged.push(name);
        continue;
      }
    }

    if (dryRun) {
      updated.push(name);
      continue;
    }

    try {
      await Bun.write(installPath, bundledContent);
      updated.push(name);
    } catch {
      failed.push(name);
    }
  }

  return { updated, unchanged, notBundled, failed };
};

// Update agents - re-copy bundled agents over installed ones
export const updateAgents = async (
  manifest: AgentsManifest,
  dryRun: boolean = false,
  targetDirs?: readonly string[],
): Promise<{ updated: string[]; unchanged: string[]; notBundled: string[]; failed: string[] }> => {
  const targets = dedupeDirs(targetDirs && targetDirs.length > 0 ? targetDirs : [defaultAgentsInstallDir()]);
  const updatedSet = new Set<string>();
  const unchangedSet = new Set<string>();
  const notBundledSet = new Set<string>();
  const failedSet = new Set<string>();

  for (const dir of targets) {
    const res = await updateAgentsInDir(manifest, dir, dryRun);
    for (const name of res.updated) {
      updatedSet.add(name);
      unchangedSet.delete(name);
    }
    for (const name of res.unchanged) {
      if (!updatedSet.has(name)) unchangedSet.add(name);
    }
    for (const name of res.notBundled) notBundledSet.add(name);
    for (const name of res.failed) failedSet.add(name);
  }

  return {
    updated: Array.from(updatedSet),
    unchanged: Array.from(unchangedSet),
    notBundled: Array.from(notBundledSet),
    failed: Array.from(failedSet),
  };
};

// Get the agents install directory path
export const getAgentsInstallDir = (targetDir?: string): string =>
  targetDir ?? defaultAgentsInstallDir();
