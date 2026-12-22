// mktg status — Project marketing state snapshot
// The most important command for agents. /cmo reads this first on every activation.

import { BRAND_APPEND_FILES, ok, type CommandHandler, type CommandSchema, type BrandFile } from "../types";
import { loadManifest, getInstallStatus } from "../core/skills";
import { loadAgentManifest, getAgentInstallStatus } from "../core/agents";
import { getIntegrationStatus } from "../core/integrations";
import { getRunSummary } from "../core/run-log";
import {
  assessProject,
  FOUNDATION_FILES,
  type AssessedBrandEntry,
  type BrandSummary,
} from "../core/project-assess";
import { growthSummary, type GrowthSummary } from "../core/growth/summary";
import { GROWTH_PAGE } from "../core/growth/store";
import { bold, dim, green, red, yellow, isTTY } from "../core/output";
import { join } from "node:path";

export const schema: CommandSchema = {
  name: "status",
  description: "Project marketing state snapshot — the most important command for agents",
  flags: [],
  output: {
    "project": "string — project name",
    "brand": "Record<string, BrandEntry> — brand file statuses with freshness",
    "brand.*.isTemplate": "boolean — true if file is still scaffold template from mktg init",
    "brand.*.freshness": "'current' | 'stale' | 'missing' | 'template' — file freshness state",
    "brandSummary": "{populated, template, missing, stale} — quick counts for decision-making",
    "skills": "{installed, total} — skill counts",
    "agents": "{installed, total} — agent counts",
    "content": "{totalFiles, byDir} — content file counts with breakdown",
    "integrations": "Record<string, IntegrationEntry> — env var readiness for third-party skills",
    "integrationsSummary": "{configured: string[], missing: string[]} — env vars set vs unset (compact view of integrations)",
    "brandAttention": "string[] — brand files that are not current (template, missing, or stale); empty when all current",
    "recentActivity": "Record<string, {lastRun, result|null, event: 'loaded'|'completed', daysSince}> — per-skill run history (loads never imply outcomes)",
    "recentActivityCount": "number — number of skills with run history (0 = nothing has run yet)",
    "nextActions": "string[] — prioritized suggestions for what the agent should do next",
    "growth": "{goal, now, target, by, step, who, say, skill}: the goal and the one next step, the same one `mktg grow` gives",
    "health": "'ready' | 'incomplete' | 'needs-setup' — overall project marketing readiness",
    "help": "string[] — concrete next-command templates (mktg init --json, mktg run <skill> --json, mktg brand freshness --json)",
  },
  examples: [
    { args: "mktg status --json", description: "Full project state snapshot" },
    { args: "mktg status --fields health,nextActions", description: "Quick: what should I do?" },
    { args: "mktg status --fields brandSummary", description: "Brand completeness at a glance" },
  ],
  vocabulary: ["status", "state", "overview", "snapshot"],
};

type BrandEntry = AssessedBrandEntry;

type IntegrationEntry = {
  readonly configured: boolean;
  readonly envVar: string;
  readonly skills: readonly string[];
};

type ContentSummary = {
  readonly totalFiles: number;
  readonly byDir: Record<string, number>;
};

type ActivityEntry = {
  readonly lastRun: string;
  readonly result: string | null;
  readonly event: "loaded" | "completed";
  readonly daysSince: number;
};

type StatusResult = {
  readonly project: string;
  readonly brand: Record<string, BrandEntry>;
  readonly brandSummary: BrandSummary;
  readonly skills: { readonly installed: number; readonly total: number };
  readonly agents: { readonly installed: number; readonly total: number };
  readonly integrations: Record<string, IntegrationEntry>;
  readonly integrationsSummary: { readonly configured: readonly string[]; readonly missing: readonly string[] };
  readonly brandAttention: readonly string[];
  readonly content: ContentSummary;
  readonly recentActivity: Record<string, ActivityEntry>;
  readonly recentActivityCount: number;
  readonly nextActions: readonly string[];
  readonly growth: GrowthSummary;
  readonly health: "ready" | "incomplete" | "needs-setup";
};

// Count marketing content files in common directories, with per-dir breakdown
const countContentFiles = async (cwd: string): Promise<ContentSummary> => {
  const contentDirs = ["marketing", "campaigns", "content"];
  const byDir: Record<string, number> = {};
  let totalFiles = 0;

  for (const dir of contentDirs) {
    const dirPath = join(cwd, dir);
    let count = 0;
    try {
      const glob = new Bun.Glob("**/*.{md,mdx,txt,html}");
      for await (const file of glob.scan({ cwd: dirPath })) {
        if (`${dir}/${file}` === GROWTH_PAGE) continue;
        count++;
      }
    } catch {
      // Directory doesn't exist — fine
    }
    if (count > 0) byDir[dir] = count;
    totalFiles += count;
  }

  return { totalFiles, byDir };
};

// Generate prioritized next actions based on current state
const buildNextActions = (
  health: StatusResult["health"],
  brand: Record<string, BrandEntry>,
  recentActivity: Record<string, ActivityEntry>,
  skillForFile: (file: string) => string,
  growth: GrowthSummary,
): string[] => {
  const actions: string[] = [];

  if (health === "needs-setup") {
    actions.push("Run 'mktg init' to scaffold brand/ directory and install skills");
    return actions;
  }

  // The next step toward the goal always comes before tidying files.
  actions.push(`${growth.say} (mktg grow --json)`);

  // With a goal, a move decides which blank file to fill, and when.
  const ledByGoal = growth.goal !== null;

  // Priority 1: Populate template files (foundation first)
  for (const file of ledByGoal ? [] : FOUNDATION_FILES) {
    const entry = brand[file];
    if (entry && entry.isTemplate) {
      actions.push(`Run /${skillForFile(file)} to populate ${file} (still template)`);
    }
  }

  // Priority 2: Missing files
  for (const [file, entry] of Object.entries(brand)) {
    if (!entry.exists) {
      actions.push(`Create brand/${file} — run 'mktg init' to scaffold it`);
    }
  }

  // Priority 3: Stale files
  for (const [file, entry] of Object.entries(brand)) {
    if (entry.freshness === "stale") {
      actions.push(`Refresh brand/${file} — last updated ${entry.ageDays} days ago`);
    }
  }

  // Priority 4: Remaining template files (non-foundation)
  for (const [file, entry] of Object.entries(brand)) {
    const grows = (BRAND_APPEND_FILES as readonly string[]).includes(file); // filled by working, not by hand
    if (entry.isTemplate && !ledByGoal && !grows && !FOUNDATION_FILES.includes(file as BrandFile)) {
      actions.push(`Populate brand/${file} (still template)`);
    }
  }

  // Priority 5: No recent activity
  if (Object.keys(recentActivity).length === 0 && health === "ready") {
    actions.push("Brand is ready — run /cmo to start marketing execution");
  }

  return actions;
};

// Concrete command templates that mirror nextActions (agents copy these verbatim).
const buildHelp = (health: StatusResult["health"], brandAttention: readonly string[]): string[] => {
  if (health === "needs-setup") return ["mktg init --json", "mktg doctor --json", "mktg list --json"];
  const help = ["mktg grow --json", "mktg plan --json", "mktg run <skill> --json", "mktg brand freshness --json"];
  if (brandAttention.length > 0) help.push("mktg context --json");
  return help;
};

export const handler: CommandHandler<StatusResult> = async (_args, flags) => {
  const cwd = flags.cwd;
  const manifest = await loadManifest();
  const installStatus = await getInstallStatus(manifest);

  // Build integration status map (deduped by env var)
  const integrationStatuses = getIntegrationStatus(manifest);
  const integrations: Record<string, IntegrationEntry> = Object.fromEntries(
    integrationStatuses.map((s) => [s.envVar, { configured: s.configured, envVar: s.envVar, skills: s.skills }]),
  );

  const installedCount = Object.values(installStatus).filter(
    (s) => s.installed,
  ).length;

  // Load agent status
  let agentInstalled = 0;
  let agentTotal = 0;
  try {
    const agentManifest = await loadAgentManifest();
    const agentStatus = await getAgentInstallStatus(agentManifest);
    agentTotal = Object.keys(agentManifest.agents).length;
    agentInstalled = Object.values(agentStatus).filter((s) => s.installed).length;
  } catch {
    // Agent manifest may not exist
  }

  // Run checks in parallel
  const [assessment, contentSummary, recentActivity, growth] = await Promise.all([
    assessProject(cwd, { withLines: true }),
    countContentFiles(cwd),
    getRunSummary(cwd),
    growthSummary(cwd),
  ]);

  const { projectName, health, brand, brandSummary, brandStatuses, skillForFile } = assessment;
  const nextActions = buildNextActions(health, brand, recentActivity, skillForFile, growth);

  const result: StatusResult = {
    project: projectName,
    brand,
    brandSummary,
    skills: {
      installed: installedCount,
      total: Object.keys(manifest.skills).length,
    },
    agents: {
      installed: agentInstalled,
      total: agentTotal,
    },
    integrations,
    integrationsSummary: {
      configured: integrationStatuses.filter((s) => s.configured).map((s) => s.envVar),
      missing: integrationStatuses.filter((s) => !s.configured).map((s) => s.envVar),
    },
    brandAttention: Object.entries(brand)
      .filter(([, e]) => e.freshness !== "current")
      .map(([file]) => file),
    content: contentSummary,
    recentActivity,
    recentActivityCount: Object.keys(recentActivity).length,
    nextActions,
    growth,
    health,
  };

  const help = buildHelp(health, result.brandAttention);

  if (flags.json || !isTTY()) {
    return ok(result, undefined, help);
  }

  // TTY display
  const lines: string[] = [];
  lines.push(bold(`mktg status — ${projectName}`));
  lines.push("");

  const healthIcon =
    health === "ready"
      ? green("● Ready")
      : health === "incomplete"
        ? yellow("● Incomplete")
        : red("● Needs setup");
  lines.push(`  Health: ${healthIcon}`);
  if (growth.goal) lines.push(`  Goal:   ${growth.goal} ${dim(`(${growth.now} of ${growth.target})`)}`);
  lines.push("");

  lines.push(bold("  Brand Files") + dim(` (${brandSummary.populated} populated, ${brandSummary.template} template, ${brandSummary.missing} missing)`));
  for (const status of brandStatuses) {
    const icon = status.exists ? green("●") : red("●");
    const age = status.ageDays !== null ? dim(` (${status.ageDays}d ago)`) : "";
    const freshness =
      status.freshness === "stale" ? yellow(" [stale]") : "";
    const template = brand[status.file]?.isTemplate ? yellow(" [template]") : "";
    lines.push(`    ${icon} ${status.file}${age}${freshness}${template}`);
  }
  lines.push("");

  lines.push(
    bold("  Skills") +
      dim(` ${result.skills.installed}/${result.skills.total} installed`),
  );

  if (result.agents.total > 0) {
    lines.push(
      bold("  Agents") +
        dim(` ${result.agents.installed}/${result.agents.total} installed`),
    );
  }

  const integrationEntries = Object.values(result.integrations);
  if (integrationEntries.length > 0) {
    lines.push(bold("  Integrations"));
    for (const entry of integrationEntries) {
      const icon = entry.configured ? green("●") : yellow("●");
      const statusLabel = entry.configured ? "configured" : "not configured";
      lines.push(`    ${icon} ${entry.envVar} ${dim(`(${statusLabel} — ${entry.skills.join(", ")})`)}`);
    }
    lines.push("");
  }

  if (contentSummary.totalFiles > 0) {
    const dirBreakdown = Object.entries(contentSummary.byDir).map(([d, c]) => `${d}: ${c}`).join(", ");
    lines.push(bold("  Content") + dim(` ${contentSummary.totalFiles} files (${dirBreakdown})`));
  }

  const activityKeys = Object.keys(recentActivity);
  if (activityKeys.length > 0) {
    lines.push(bold("  Recent Activity") + dim(` ${activityKeys.length} skills run`));
    for (const [skill, activity] of Object.entries(recentActivity).slice(0, 5)) {
      const icon = activity.event === "loaded"
        ? dim("○")
        : activity.result === "success" ? green("●") : activity.result === "partial" ? yellow("●") : red("●");
      const label = activity.event === "loaded" ? "loaded" : activity.result;
      lines.push(`    ${icon} ${skill} ${dim(`(${activity.daysSince}d ago, ${label})`)}`);
    }
    if (activityKeys.length > 5) {
      lines.push(dim(`    ... and ${activityKeys.length - 5} more`));
    }
  }
  lines.push("");

  if (nextActions.length > 0) {
    lines.push(bold("  Next Actions"));
    for (const action of nextActions.slice(0, 3)) {
      lines.push(`    → ${action}`);
    }
    lines.push("");
  }

  if (health === "needs-setup") {
    lines.push(dim("  Run 'mktg init' to get started."));
    lines.push("");
  }

  return ok(result, lines.join("\n"), help);
};
