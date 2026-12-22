// mktg doctor - Health checks for brand files, skills, agents, hosts, and CLI dependencies
// All checks run in parallel. --fix auto-remediates mechanical failures.

import { join } from "node:path";
import { ok, type CommandHandler, type CommandSchema } from "../types";
import { invalidArgs } from "../core/errors";
import { codexMarketingCache } from "../core/plugin-install";
import { getBrandStatus } from "../core/brand";
import { loadManifest, getInstallStatus, getSkillNames, readExternalSkills } from "../core/skills";
import { loadAgentManifest, getAgentInstallStatus, getAgentNames } from "../core/agents";
import { buildGraph } from "../core/skill-lifecycle";
import { getIntegrationStatus, INTEGRATION_CONFIG } from "../core/integrations";
import {
  TOOL_REGISTRY,
  toolAvailable,
  inspectRemotionEnvironment,
} from "../core/tool-registry";
import {
  parseHostFlag,
  resolveHostTargets,
  VALID_HOST_SELECTORS,
  type HostSelector,
} from "../core/hosts";
import { isTTY, writeStderr, green, red, yellow, dim, bold } from "../core/output";
import { executeDoctor, type FixEntry } from "../core/doctor-fix";

export const schema: CommandSchema = {
  name: "doctor",
  description: "Health checks for brand files, skills, agents, hosts, and CLI dependencies",
  flags: [
    { name: "--fix", type: "boolean", required: false, default: false, description: "Auto-remediate failed checks (respects --dry-run)" },
    { name: "--configure", type: "string", required: false, description: "Configure a specific integration (e.g., typefully, resend)" },
    { name: "--host", type: "string", required: false, default: "auto", description: "Target host(s) for skill/agent checks: claude | codex | antigravity | cursor | opencode | pi | cline | windsurf | auto | all" },
  ],
  output: {
    "passed": "boolean - true if no checks failed",
    "checks": "Array<{name, status, severity?, detail, fix?}> - individual check results with optional remediation command",
    "summary": "{total, passed, warned, failed} - aggregate check counts",
    "summaryText": "string - one-line aggregate, e.g. '21 passed, 10 warned, 0 failed'",
    "fixes": "Array<{check, action, result, detail}> - fix results (only present with --fix)",
  },
  examples: [
    { args: "mktg doctor --json", description: "Run all health checks" },
    { args: "mktg doctor --host all --json", description: "Check skills and agents across all supported agent hosts" },
    { args: "mktg doctor --fix", description: "Auto-fix all mechanical failures" },
    { args: "mktg doctor --fix --dry-run", description: "Preview fixes without executing" },
    { args: "mktg doctor --configure typefully --json", description: "Show configuration status for the typefully integration" },
    { args: "mktg doctor --configure --json", description: "List all available integrations with their status" },
  ],
  vocabulary: ["doctor", "health check", "diagnose", "fix", "heal", "multi-host"],
};

type CheckStatus = "pass" | "fail" | "warn";

type Check = {
  readonly name: string;
  readonly status: CheckStatus;
  readonly severity?: "info" | "warn" | "error";
  readonly detail: string;
  readonly fix?: string;
};

type DoctorSummary = {
  readonly total: number;
  readonly passed: number;
  readonly warned: number;
  readonly failed: number;
};

type DoctorResult = {
  readonly passed: boolean;
  readonly checks: readonly Check[];
  readonly summary: DoctorSummary;
  readonly summaryText: string;
  readonly fixes?: readonly FixEntry[];
};

type ConfigureResult = {
  readonly integration: string;
  readonly envVar: string;
  readonly configured: boolean;
  readonly docsUrl: string;
  readonly exportCommand: string;
};

const indicator = (s: CheckStatus): string =>
  s === "pass" ? green("●") : s === "fail" ? red("●") : yellow("●");

const fixIndicator = (r: FixEntry["result"]): string =>
  r === "fixed" ? green("✓") : r === "skipped" ? yellow("-") : red("✗");

// Check brand files - existence, template content, and freshness
const checkBrand = async (cwd: string): Promise<Check[]> => {
  const checks: Check[] = [];
  const statuses = await getBrandStatus(cwd);
  const profileFiles = statuses.filter(s => s.file !== "assets.md" && s.file !== "learnings.md");
  const appendFiles = statuses.filter(s => s.file === "assets.md" || s.file === "learnings.md");

  const missingProfile = profileFiles.filter(s => !s.exists);
  const staleProfile = profileFiles.filter(s => s.exists && s.freshness === "stale");

  if (missingProfile.length === 0 && staleProfile.length === 0) {
    checks.push({ name: "brand-profiles", status: "pass", detail: `${profileFiles.length} profile files present and current` });
  } else if (missingProfile.length > 0) {
    checks.push({ name: "brand-profiles", status: "fail", detail: `Missing: ${missingProfile.map(s => s.file).join(", ")}`, fix: "mktg init" });
  } else {
    checks.push({ name: "brand-profiles", status: "warn", detail: `${staleProfile.length} stale: ${staleProfile.map(s => s.file).join(", ")}`, fix: "mktg brand freshness --json" });
  }

  const existingProfiles = profileFiles.filter(s => s.exists);
  const templateFiles = existingProfiles
    .filter(s => s.freshness === "template")
    .map(s => s.file);

  if (templateFiles.length > 0) {
    checks.push({ name: "brand-content", status: "warn", detail: `${templateFiles.length} files still have template content: ${templateFiles.join(", ")}`, fix: "Run /cmo to populate brand files with real content" });
  } else if (existingProfiles.length > 0) {
    checks.push({ name: "brand-content", status: "pass", detail: `${existingProfiles.length} profile files have real content` });
  }

  const missingAppend = appendFiles.filter(s => !s.exists);
  if (missingAppend.length === 0) {
    checks.push({ name: "brand-append", status: "pass", detail: `${appendFiles.length} append-only files present` });
  } else {
    checks.push({ name: "brand-append", status: "fail", detail: `Missing: ${missingAppend.map(s => s.file).join(", ")}`, fix: "mktg init" });
  }

  return checks;
};

// Check installed skills across resolved hosts
const checkSkills = async (hostSelector: HostSelector): Promise<Check[]> => {
  try {
    const manifest = await loadManifest();
    const total = getSkillNames(manifest).length;
    const resolved = resolveHostTargets(hostSelector);
    const checks: Check[] = [];

    for (let i = 0; i < resolved.hosts.length; i++) {
      const target = resolved.hosts[i]!;
      const name = i === 0 ? "skills" : `skills-${target.host}`;
      if (target.aliasedSkillsTo) {
        checks.push({
          name,
          status: "pass",
          severity: "info",
          detail: `${target.host} skills aliased to ${target.aliasedSkillsTo} (${target.realSkillsDir})`,
        });
        continue;
      }
      const installStatus = await getInstallStatus(manifest, target.skillsDir);
      const installed = Object.values(installStatus).filter(s => s.installed).length;
      const missing = total - installed;

      if (missing === 0) {
        checks.push({ name, status: "pass", detail: `${total} skills installed (${target.host})` });
      } else {
        const missingNames = Object.entries(installStatus).filter(([, s]) => !s.installed).map(([n]) => n);
        checks.push({
          name,
          status: missing > total / 2 ? "fail" : "warn",
          detail: `${target.host}: ${installed}/${total} installed. Missing: ${missingNames.slice(0, 5).join(", ")}${missingNames.length > 5 ? ` +${missingNames.length - 5} more` : ""}`,
          fix: resolved.hosts.length > 1 ? "mktg update --host all" : `mktg update --host ${target.host}`,
        });
      }
    }

    if (resolved.hosts.some(h => h.host === "codex")) {
      const cache = await codexMarketingCache();
      if (cache) {
        const warn = cache.stale || cache.unreadable;
        checks.push({
          name: "marketing-cli-codex-cache", status: warn ? "warn" : "pass", severity: "info",
          detail: "Local CLI " + cache.current + ". Cached Codex plugin versions: " + (cache.versions.join(", ") || "unreadable") +
            (cache.unreadable ? ". Some manifests could not be read." : "") +
            (cache.stale ? ". The cached plugin is older than the CLI." : ""),
          ...(warn ? { fix: "Inspect codex plugin list --marketplace marketing-cli --json and check for a pinned marketplace revision before updating." } : {}),
        });
      }
    }

    return checks;
  } catch (e) {
    return [{ name: "skills", status: "fail", detail: e instanceof Error ? e.message : "Failed to load manifest", fix: "mktg init" }];
  }
};

// Check installed agents across resolved hosts
const checkAgents = async (hostSelector: HostSelector): Promise<Check[]> => {
  try {
    const manifest = await loadAgentManifest();
    const total = getAgentNames(manifest).length;
    const resolved = resolveHostTargets(hostSelector);
    const checks: Check[] = [];

    for (let i = 0; i < resolved.hosts.length; i++) {
      const target = resolved.hosts[i]!;
      const name = i === 0 ? "agents" : `agents-${target.host}`;
      if (target.aliasedAgentsTo) {
        checks.push({
          name,
          status: "pass",
          severity: "info",
          detail: `${target.host} agents aliased to ${target.aliasedAgentsTo} (${target.realAgentsDir})`,
        });
        continue;
      }
      const installStatus = await getAgentInstallStatus(manifest, target.agentsDir);
      const installed = Object.values(installStatus).filter(s => s.installed).length;
      const missing = total - installed;

      if (missing === 0) {
        checks.push({ name, status: "pass", detail: `${total} agents installed (${target.host})` });
      } else {
        const missingNames = Object.entries(installStatus).filter(([, s]) => !s.installed).map(([n]) => n);
        checks.push({
          name,
          status: missing > total / 2 ? "fail" : "warn",
          detail: `${target.host}: ${installed}/${total} installed. Missing: ${missingNames.join(", ")}`,
          fix: resolved.hosts.length > 1 ? "mktg update --host all" : `mktg update --host ${target.host}`,
        });
      }
    }

    return checks;
  } catch {
    return [{ name: "agents", status: "warn", detail: "Agent manifest not found (optional)" }];
  }
};

// Check skill dependency graph for cycles
const checkGraph = async (): Promise<Check[]> => {
  try {
    const manifest = await loadManifest();
    const graph = buildGraph(manifest);
    return [{ name: "skill-graph", status: graph.hasCycles ? "warn" : "pass", detail: graph.hasCycles ? "Dependency cycle detected - skill execution order is undefined" : `No cycles (${graph.nodes.length} skills, ${graph.edges.length} edges)` }];
  } catch (e) {
    return [{ name: "skill-graph", status: "warn", detail: e instanceof Error ? e.message : "Failed to build skill graph" }];
  }
};

// Optional Remotion plugin check (info severity, scans Codex/Claude/Antigravity)
const checkRemotionTool = (): Check => {
  const report = inspectRemotionEnvironment();
  const runtimeParts = [
    `node:${report.nodeAvailable ? "ok" : "missing"}`,
    `npx:${report.npxAvailable ? "ok" : "missing"}`,
    `ffmpeg:${report.ffmpegAvailable ? "ok" : "missing"}`,
  ].join(" ");

  if (report.installs.length === 0) {
    if (report.cliAvailable) {
      return {
        name: "cli-remotion",
        status: "pass",
        severity: "info",
        detail: `remotion CLI found (no official Remotion plugin detected; ${runtimeParts})`,
        fix: report.installHint,
      };
    }
    return {
      name: "cli-remotion",
      status: "pass",
      severity: "info",
      detail: `remotion plugin not installed (optional; ${runtimeParts})`,
      fix: report.installHint,
    };
  }

  const summary = report.installs.map((i) => `${i.host}@${i.version}`).join(", ");
  if (report.stale.length > 0 && report.latestVersion) {
    const staleList = report.stale.map((i) => `${i.host}@${i.version}`).join(", ");
    return {
      name: "cli-remotion",
      status: "warn",
      severity: "info",
      detail: `remotion plugin stale copies detected: ${staleList} (latest local: ${report.latestVersion}; all: ${summary}; ${runtimeParts})`,
      fix: `Update stale Remotion plugin copies to ${report.latestVersion} (${report.installHint})`,
    };
  }

  return {
    name: "cli-remotion",
    status: "pass",
    severity: "info",
    detail: `remotion plugin detected: ${summary} (${runtimeParts})`,
  };
};

// Check CLI tool availability - registry lives in core/tool-registry.ts
const checkCLIs = async (): Promise<Check[]> => {
  return TOOL_REGISTRY.map(tool => {
    if (tool.name === "remotion") return checkRemotionTool();

    const found = toolAvailable(tool.name);
    const hint = tool.installHint;
    if (found) return { name: `cli-${tool.name}`, status: "pass" as const, detail: `${tool.name} found` };
    if (tool.required) return hint
      ? { name: `cli-${tool.name}`, status: "fail" as const, severity: "error" as const, detail: `${tool.name} not found (required)`, fix: hint }
      : { name: `cli-${tool.name}`, status: "fail" as const, severity: "error" as const, detail: `${tool.name} not found (required)` };
    return hint
      ? { name: `cli-${tool.name}`, status: "warn" as const, severity: tool.level ?? "info", detail: `${tool.name} not found (optional)`, fix: hint }
      : { name: `cli-${tool.name}`, status: "warn" as const, severity: tool.level ?? "info", detail: `${tool.name} not found (optional)` };
  });
};

// Check third-party integration env vars
const checkIntegrations = async (): Promise<Check[]> => {
  try {
    const manifest = await loadManifest();
    return getIntegrationStatus(manifest).map(s => ({
      name: `integration-${s.envVar}`,
      status: s.configured ? "pass" as const : "warn" as const,
      detail: s.configured ? `${s.envVar} set (${s.skills.join(", ")})` : `${s.envVar} not set - used by ${s.skills.join(", ")} when that integration path is selected`,
    }));
  } catch { return []; }
};

// Check external skills (chained via `mktg skill add`)
const checkExternalSkills = async (cwd: string): Promise<Check[]> => {
  const externalSkills = await readExternalSkills(cwd);
  const entries = Object.values(externalSkills);
  if (entries.length === 0) return [];

  const checks: Check[] = [];
  let healthy = 0;
  for (const ext of entries) {
    const skillMdPath = join(ext.source_path, "SKILL.md");
    const exists = await Bun.file(skillMdPath).exists();

    if (!exists) {
      checks.push({
        name: `external-${ext.name}`,
        status: "fail",
        detail: `External skill '${ext.name}' source missing: ${ext.source_path}`,
        fix: `Re-install the skill or remove with: mktg skill unregister ${ext.name} --confirm`,
      });
    } else {
      healthy++;
    }

    if (ext.env_vars && ext.env_vars.length > 0) {
      for (const envVar of ext.env_vars) {
        if (!process.env[envVar]) {
          checks.push({
            name: `external-env-${ext.name}-${envVar}`,
            status: "warn",
            detail: `External skill '${ext.name}' needs ${envVar} but it is not set`,
          });
        }
      }
    }
  }

  if (healthy === entries.length && checks.length === 0) {
    checks.push({
      name: "external-skills",
      status: "pass",
      detail: `${entries.length} external skill${entries.length !== 1 ? "s" : ""} healthy`,
    });
  } else if (healthy > 0) {
    checks.unshift({
      name: "external-skills",
      status: "warn",
      detail: `${healthy}/${entries.length} external skills healthy`,
    });
  }

  return checks;
};

// Check upstream catalog env vars.
const checkCatalogs = async (): Promise<Check[]> => {
  try {
    const { loadCatalogManifest, computeConfiguredStatus } = await import("../core/catalogs");
    const result = await loadCatalogManifest();
    if (!result.ok) {
      if (result.reason === "manifest-missing") return [];
      const detail = result.reason === "manifest-invalid"
        ? `catalogs-manifest.json is malformed: ${result.detail}`
        : result.reason === "collision"
          ? `catalogs-manifest.json has adapter-name collisions (${result.collisions.length})`
          : `catalogs-manifest.json has ${result.denials.length} license denial(s)`;
      return [{
        name: "catalogs-manifest",
        status: "fail",
        detail,
        fix: "mktg catalog list --json  (shows structured error envelope)",
      }];
    }
    const checks: Check[] = [];
    for (const cat of Object.values(result.manifest.catalogs)) {
      const status = computeConfiguredStatus(cat);
      if (status.configured) {
        checks.push({
          name: `catalog-${cat.name}`,
          status: "pass",
          detail: `${cat.name} configured (${cat.transport} -> ${status.resolvedBase})`,
        });
      } else {
        checks.push({
          name: `catalog-${cat.name}`,
          status: "warn",
          detail: `${cat.name} unconfigured - missing: ${status.missingEnvs.join(", ")}`,
          fix: `mktg catalog info ${cat.name} --json  (shows required env vars + docs_url)`,
        });
      }
    }
    return checks;
  } catch {
    return [];
  }
};

// Verify the Studio launcher resolves.
const checkStudioLauncher = async (): Promise<Check[]> => {
  const { resolveStudioLauncher } = await import("./studio");
  const resolved = resolveStudioLauncher();
  if (resolved) {
    return [{ name: "studio-launcher-resolves", status: "pass", detail: `Studio launcher resolves (${resolved.binary})` }];
  }
  return [{
    name: "studio-launcher-resolves",
    status: "warn",
    severity: "info",
    detail: "Studio launcher not found (optional companion)",
    fix: "Reinstall: npm i -g marketing-cli - or set MKTG_STUDIO_BIN=/abs/path/to/mktg-studio.ts",
  }];
};

// Run all checks in parallel
const runAllChecks = async (cwd: string, hostSelector: HostSelector) => {
  const [brand, skills, agents, graph, clis, integrations, externalSkills, catalogs, studio] = await Promise.all([
    checkBrand(cwd),
    checkSkills(hostSelector),
    checkAgents(hostSelector),
    checkGraph(),
    checkCLIs(),
    checkIntegrations(),
    checkExternalSkills(cwd),
    checkCatalogs(),
    checkStudioLauncher(),
  ]);
  return { brand, skills, agents, graph, clis, integrations, externalSkills, catalogs, studio };
};

// TTY display
const summarizeChecks = (checks: readonly Check[]): DoctorSummary => ({
  total: checks.length,
  passed: checks.filter((c) => c.status === "pass").length,
  warned: checks.filter((c) => c.status === "warn").length,
  failed: checks.filter((c) => c.status === "fail").length,
});

const formatSummary = (s: DoctorSummary): string => `${s.passed} passed, ${s.warned} warned, ${s.failed} failed`;

const printChecks = (sections: ReturnType<typeof runAllChecks> extends Promise<infer T> ? T : never, fixes?: readonly FixEntry[]) => {
  writeStderr("");
  writeStderr(`  ${bold("mktg doctor")}`);
  writeStderr("");

  const printSection = (title: string, checks: Check[]) => {
    writeStderr(`  ${dim(title)}`);
    for (const c of checks) {
      writeStderr(`  ${indicator(c.status)} ${c.detail}${c.fix && c.status !== "pass" ? dim(` -> ${c.fix}`) : ""}`);
    }
    writeStderr("");
  };

  printSection("Brand", sections.brand);
  printSection("Skills", sections.skills);
  printSection("Agents", sections.agents);
  printSection("Graph", sections.graph);
  printSection("Tools", sections.clis);
  if (sections.externalSkills.length > 0) printSection("External Skills", sections.externalSkills);
  if (sections.integrations.length > 0) printSection("Integrations", sections.integrations);
  if (sections.catalogs.length > 0) printSection("Catalogs", sections.catalogs);
  printSection("Studio", sections.studio);

  if (fixes && fixes.length > 0) {
    writeStderr(`  ${dim("Fixes")}`);
    for (const f of fixes) {
      writeStderr(`  ${fixIndicator(f.result)} ${f.check}: ${f.detail}`);
    }
    writeStderr("");
  }

  const all = [...sections.brand, ...sections.skills, ...sections.agents, ...sections.graph, ...sections.clis, ...sections.externalSkills, ...sections.integrations, ...sections.catalogs, ...sections.studio];
  const summary = summarizeChecks(all);
  const counts = dim(`(${formatSummary(summary)})`);
  if (summary.failed === 0) {
    writeStderr(`  ${green(bold("All checks pass"))} ${counts}`);
  } else {
    writeStderr(`  ${red(bold("Issues found"))} ${counts} - run ${dim("mktg doctor --fix")} to auto-fix`);
  }
  writeStderr("");
};

const buildConfigureResult = (name: string): ConfigureResult => {
  const cfg = INTEGRATION_CONFIG[name]!;
  const configured = !!process.env[cfg.envVar];
  return {
    integration: name,
    envVar: cfg.envVar,
    configured,
    docsUrl: cfg.docsUrl,
    exportCommand: `export ${cfg.envVar}=<your-api-key>`,
  };
};

export const handler: CommandHandler<DoctorResult> = async (args, flags) => {
  // Resolve --configure value: --configure=foo or --configure foo
  const configureEqIdx = args.findIndex(a => a.startsWith("--configure="));
  const configureIdx = args.findIndex(a => a === "--configure");
  let configureTarget: string | null | undefined;

  if (configureEqIdx !== -1) {
    configureTarget = args[configureEqIdx]!.slice("--configure=".length);
  } else if (configureIdx !== -1) {
    const next = args[configureIdx + 1];
    if (next !== undefined && !next.startsWith("--")) {
      configureTarget = next;
    } else {
      configureTarget = null;
    }
  }

  if (configureTarget !== undefined) {
    if (configureTarget === null) {
      const integrations = Object.keys(INTEGRATION_CONFIG).map(buildConfigureResult);
      return ok({ integrations }) as unknown as ReturnType<CommandHandler<DoctorResult>>;
    }

    const cfg = INTEGRATION_CONFIG[configureTarget];
    if (!cfg) {
      const available = Object.keys(INTEGRATION_CONFIG).join(", ");
      return invalidArgs(
        `Unknown integration '${configureTarget}'. Available: ${available}`,
        Object.keys(INTEGRATION_CONFIG).map(n => `mktg doctor --configure ${n} --json`),
      ) as unknown as ReturnType<CommandHandler<DoctorResult>>;
    }

    return ok(buildConfigureResult(configureTarget)) as unknown as ReturnType<CommandHandler<DoctorResult>>;
  }

  const hostSelector = parseHostFlag(args, "auto");
  if (!hostSelector) {
    return invalidArgs(
      `Invalid --host value. Use one of: ${VALID_HOST_SELECTORS.join(", ")}.`,
      ["mktg doctor --host auto --json", "mktg doctor --host all --json"],
    ) as unknown as ReturnType<CommandHandler<DoctorResult>>;
  }

  const wantsFix = args.includes("--fix");

  let sections = await runAllChecks(flags.cwd, hostSelector);
  let allChecks = [...sections.brand, ...sections.skills, ...sections.agents, ...sections.graph, ...sections.clis, ...sections.externalSkills, ...sections.integrations, ...sections.catalogs, ...sections.studio];
  let fixes: FixEntry[] | undefined;

  if (wantsFix) {
    fixes = await executeDoctor(allChecks, flags.cwd, flags.dryRun);

    if (!flags.dryRun && fixes.some(f => f.result === "fixed")) {
      sections = await runAllChecks(flags.cwd, hostSelector);
      allChecks = [...sections.brand, ...sections.skills, ...sections.agents, ...sections.graph, ...sections.clis, ...sections.externalSkills, ...sections.integrations, ...sections.catalogs, ...sections.studio];
    }
  }

  const passed = !allChecks.some(c => c.status === "fail");

  if (isTTY() && !flags.json) printChecks(sections, fixes);

  const summary = summarizeChecks(allChecks);
  const summaryText = formatSummary(summary);
  const data: DoctorResult = fixes
    ? { passed, checks: allChecks, summary, summaryText, fixes }
    : { passed, checks: allChecks, summary, summaryText };
  const help = passed
    ? ["mktg status --json", "mktg plan --json"]
    : ["mktg doctor --fix --json", "mktg doctor --configure --json", "mktg doctor --fields checks.name,checks.status,checks.fix --json"];
  return ok(data, undefined, help);
};
