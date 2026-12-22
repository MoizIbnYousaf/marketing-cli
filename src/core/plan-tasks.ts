// mktg plan: the task queue, built from project state. The step toward the goal
// comes first; brand files, unfinished work and distribution follow it.

import { join } from "node:path";
import { computeConfiguredStatus, loadCatalogManifest } from "./catalogs";
import { GROWTH_FILE, GROWTH_PAGE } from "./growth/store";
import { growthSummary } from "./growth/summary";
import { writeStdout } from "./output";
import { assessProject, FOUNDATION_FILES, PLAN_FOLLOWON_FILES, type ProjectHealth } from "./project-assess";
import { getRunSummary } from "./run-log";

// Content-file extensions that count as distributable artifacts under marketing/
const MARKETING_ARTIFACT_GLOB = "**/*.{md,mdx,txt,html,json}";

/** The goal and its page are records, not something to distribute. */
const GROWTH_FILES: ReadonlySet<string> = new Set([GROWTH_FILE, GROWTH_PAGE]);

// True when the project has at least one real content artifact under marketing/.
// Load-only skill runs must never stand in for artifacts (honest distribute gate).
const hasMarketingArtifacts = async (cwd: string): Promise<boolean> => {
  try {
    const glob = new Bun.Glob(MARKETING_ARTIFACT_GLOB);
    for await (const file of glob.scan({ cwd: join(cwd, "marketing") })) {
      if (!GROWTH_FILES.has(`marketing/${file}`)) return true; // one is enough
    }
  } catch { /* marketing/ doesn't exist */ }
  return false;
};

export type PlanTask = {
  readonly id: string;
  readonly order: number; // insertion index — detection order, not priority score
  readonly category: "grow" | "setup" | "populate" | "refresh" | "execute" | "distribute";
  readonly action: string;
  readonly command: string;
  readonly reason: string;
  readonly blocked: boolean;
  readonly blockedBy?: string;
};

// Build tasks from project state
export const buildTasks = async (
  cwd: string,
  completed: string[],
  ndjson = false,
): Promise<{ tasks: PlanTask[]; health: ProjectHealth }> => {
  const tasks: PlanTask[] = [];
  const completedSet = new Set(completed);

  const emitTask = (task: PlanTask) => {
    tasks.push(task);
    if (ndjson) writeStdout(JSON.stringify({ type: "task", data: task }));
  };

  const assessment = await assessProject(cwd);
  const { brand, brandStatuses, health, skillForFile } = assessment;

  if (health === "needs-setup") {
    emitTask({
      id: "init-brand", order: tasks.length, category: "setup",
      action: "Scaffold brand/ directory", command: "mktg init",
      reason: "No brand/ directory found — this is step zero", blocked: false,
    });
    return { tasks: tasks.filter(t => !completedSet.has(t.id)), health: "needs-setup" };
  }

  // The next step toward the goal leads. While moves are out and need time,
  // there is nothing to do for it, so it goes to the end instead.
  const growth = await growthSummary(cwd);
  const emitGrowth = (): void => emitTask({
    id: `grow-${growth.step}`, order: tasks.length, category: "grow",
    action: growth.say, command: "mktg grow --json",
    reason: growth.goal ? `Toward the goal: ${growth.goal}` : "Everything else follows from the goal", blocked: false,
  });
  if (growth.step !== "wait") emitGrowth();
  // With a goal, a move decides which brand file to fill and what goes out. A
  // second list of chores would compete with it.
  const ledByGoal = growth.goal !== null;

  // Template files need population (foundation first, then strategy/config).
  // isTemplate comes from assessProject (freshness === "template", plus
  // append-only scaffold detection) — no per-file re-read here.
  const scanOrder = [...FOUNDATION_FILES, ...PLAN_FOLLOWON_FILES];
  const voicePopulated = brand["voice-profile.md"]?.exists === true
    && brand["voice-profile.md"]?.isTemplate !== true;

  for (const file of scanOrder) {
    const entry = brand[file];
    if (!entry?.exists) {
      emitTask({
        id: `create-${file.replace(".md", "")}`, order: tasks.length, category: "setup",
        action: `Create missing brand/${file}`, command: "mktg init",
        reason: `${file} doesn't exist — needed by most skills`, blocked: false,
      });
      continue;
    }
    if (entry.isTemplate && !ledByGoal) {
      const skill = skillForFile(file);
      const needsVoice = file !== "voice-profile.md" && FOUNDATION_FILES.includes(file);
      emitTask({
        id: `populate-${file.replace(".md", "")}`, order: tasks.length, category: "populate",
        action: `Populate brand/${file}`, command: `mktg run ${skill}`,
        reason: `${file} has template content — needs real data`,
        blocked: needsVoice && !voicePopulated,
        ...(needsVoice && !voicePopulated && { blockedBy: "populate-voice-profile" }),
      });
    }
  }

  // Stale files need refresh
  for (const status of brandStatuses) {
    if (status.freshness === "stale") {
      emitTask({
        id: `refresh-${status.file.replace(".md", "")}`, order: tasks.length, category: "refresh",
        action: `Refresh brand/${status.file}`, command: `mktg run ${skillForFile(status.file)}`,
        reason: `Last updated ${status.ageDays} days ago — may be outdated`, blocked: false,
      });
    }
  }

  // Work somebody started and did not finish. A skill that was only opened, or
  // never used, is not a task: skills are picked for a move, not run once each.
  const attempts = await getRunSummary(cwd, { completedOnly: true });
  for (const [skill, run] of Object.entries(attempts)) {
    if (run.result === "success") continue;
    emitTask({
      id: `finish-${skill}`, order: tasks.length, category: "execute",
      action: `Finish /${skill}`, command: `mktg run ${skill}`,
      reason: `Its last run ended ${run.result === "failed" ? "in failure" : "half done"}, ${run.daysSince} days ago`, blocked: false,
    });
  }

  // Distribution — real evidence only: artifacts under marketing/ OR a
  // completed content-skill run. Load-only history never unlocks distribute.
  // A partial or failed completion is recorded but never counts here.
  const completedSkills = Object.keys(await getRunSummary(cwd, { successfulOnly: true }));
  const hasCompletedContent = completedSkills.some(s =>
    ["seo-content", "direct-response-copy", "lead-magnet", "creative"].includes(s),
  );
  const contentEvidence = hasCompletedContent || await hasMarketingArtifacts(cwd);
  const hasDistributed = completedSkills.some(s =>
    ["content-atomizer", "email-sequences", "social-campaign", "typefully"].includes(s),
  );
  if (contentEvidence && !hasDistributed && !ledByGoal) {
    emitTask({
      id: "distribute-content", order: tasks.length, category: "distribute",
      action: "Distribute created content", command: "mktg run content-atomizer",
      reason: "Content artifacts exist but no distribution skill has completed — 70% of marketing is distribution",
      blocked: false,
    });
  }

  // SEO backend awareness (OpenSEO is the default SEO data plane — S5).
  try {
    const catalogResult = await loadCatalogManifest();
    const openseo = catalogResult.ok ? catalogResult.manifest.catalogs["openseo"] ?? null : null;
    if (openseo) {
      const openseoStatus = computeConfiguredStatus(openseo);
      const bindingExists = await Bun.file(join(cwd, ".seo", "openseo.json")).exists();
      const keywordPlanPopulated = brand["keyword-plan.md"]?.exists === true
        && brand["keyword-plan.md"]?.isTemplate === false;
      if (openseoStatus.configured && !bindingExists) {
        emitTask({
          id: "seo-link-project", order: tasks.length, category: "setup",
          action: "Link an OpenSEO project to this repo",
          command: "mktg seo link-project --input '{\"projectId\":\"<id>\",\"domain\":\"<domain>\"}' --json",
          reason: "OpenSEO is configured but no project is bound - linking unlocks keyword/rank sync (check with `mktg seo status --json`; /openseo finds the id)",
          blocked: false,
        });
      } else if (!openseoStatus.configured && keywordPlanPopulated) {
        emitTask({
          id: "seo-connect-openseo", order: tasks.length, category: "setup",
          action: "Connect OpenSEO for measured SEO metrics", command: "mktg catalog info openseo --json --fields missing_envs,mcp",
          reason: "keyword-plan.md is populated but its metrics are unmeasured — OpenSEO adds KD, volume, SERP, backlinks, GSC",
          blocked: false,
        });
      }
    }
  } catch { /* catalog issues are doctor's job, not plan's */ }

  if (growth.step === "wait") emitGrowth();

  return { tasks: tasks.filter(t => !completedSet.has(t.id)), health };
};

/** Why a task cannot be ticked off by hand yet, or null when it can. */
export const whyNotComplete = async (cwd: string, taskId: string): Promise<string | null> => {
  if (taskId.startsWith("grow-")) return "This step is finished by doing it: run mktg grow --json";
  const file = /^(?:populate|create)-(.+)$/.exec(taskId)?.[1];
  if (!file) return null;
  const { brand } = await assessProject(cwd);
  const entry = brand[`${file}.md`];
  if (!entry) return null;
  if (!entry.exists) return `brand/${file}.md does not exist yet`;
  return entry.isTemplate ? `brand/${file}.md is still the blank template` : null;
};
