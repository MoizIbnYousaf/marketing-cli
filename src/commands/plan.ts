// mktg plan — Execution loop: ordered task queue from project state
// Reads status, run history, dependency graph, brand freshness, learnings.
// Outputs actionable tasks. Persists state across sessions in .mktg/plan.json.

import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { ok, err, type CommandHandler, type CommandSchema } from "../types";
import { validateResourceId } from "../core/errors";
import { buildTasks, whyNotComplete, type PlanTask } from "../core/plan-tasks";
import type { ProjectHealth } from "../core/project-assess";
import { isTTY, writeStdout, bold, dim, green, yellow, red } from "../core/output";

export const schema: CommandSchema = {
  name: "plan",
  description: "Task queue for this project: the next step toward the goal first, then brand files, unfinished work and distribution. A run that ended partial or failed stays open",
  flags: [
    { name: "--save", type: "boolean", required: false, description: "Persist plan to .mktg/plan.json" },
    { name: "--ndjson", type: "boolean", required: false, description: "Stream each task as a NDJSON line to stderr as it is computed" },
  ],
  subcommands: [
    {
      name: "next",
      description: "Show only the highest-priority task",
      flags: [],
      output: { task: "PlanTask — the single highest-priority task" },
      examples: [{ args: "mktg plan next --json", description: "Get the one thing to do right now" }],
    },
    {
      name: "complete",
      description: "Mark a task as completed in the persisted plan",
      flags: [],
      positional: { name: "task-id", description: "Task ID to mark complete", required: true },
      output: { completed: "string — task ID marked complete" },
      examples: [{ args: "mktg plan complete populate-voice", description: "Mark voice population done" }],
    },
  ],
  output: {
    generatedAt: "string — ISO timestamp",
    health: "'ready' | 'incomplete' | 'needs-setup' — project readiness",
    tasks: "PlanTask[] — ordered task queue. The step toward the goal leads; the rest is in detection order",
    completedCount: "number — tasks previously completed",
    summary: "string — one-sentence executive summary",
  },
  examples: [
    { args: "mktg plan --json", description: "Full prioritized plan" },
    { args: "mktg plan next --json", description: "Just the top priority" },
    { args: "mktg plan --save", description: "Generate and persist plan" },
    { args: "mktg plan --ndjson", description: "Stream each task as a NDJSON line to stderr" },
  ],
  vocabulary: ["plan", "next", "what should I do", "priority", "task queue"],
};

type PersistedPlan = {
  readonly generatedAt: string;
  readonly completed: string[];
};

type PlanResult = {
  readonly generatedAt: string;
  readonly health: ProjectHealth;
  readonly tasks: readonly PlanTask[];
  readonly completedCount: number;
  readonly summary: string;
};

const PLAN_FILE = ".mktg/plan.json";

const loadPersisted = async (cwd: string): Promise<PersistedPlan | null> => {
  const file = Bun.file(join(cwd, PLAN_FILE));
  if (!(await file.exists())) return null;
  try { return await file.json() as PersistedPlan; } catch { return null; }
};

const savePersisted = async (cwd: string, plan: PersistedPlan): Promise<void> => {
  await mkdir(join(cwd, ".mktg"), { recursive: true });
  await Bun.write(join(cwd, PLAN_FILE), JSON.stringify(plan, null, 2));
};

const buildSummary = (tasks: readonly PlanTask[], health: string): string => {
  if (tasks.length === 0) return "All tasks complete — project is fully set up.";
  const top = tasks[0]!;
  const setupCount = tasks.filter(t => t.category === "setup" || t.category === "populate").length;
  if (top.category === "grow") return setupCount > 0 ? `${top.action} After that, ${setupCount} setup tasks are open.` : top.action;
  if (health === "needs-setup") return "Project needs initialization — run mktg init first.";
  if (setupCount > 0) return `${setupCount} brand files need attention. Top priority: ${top.action.toLowerCase()}.`;
  return `${tasks.length} tasks queued. Next: ${top.action.toLowerCase()}.`;
};

export const handler: CommandHandler<PlanResult | { completed: string } | { task: PlanTask | null }> = async (args, flags) => {
  const cwd = flags.cwd;
  const positionalArgs = args.filter(a => !a.startsWith("--"));
  const subcommand = positionalArgs[0];
  const wantSave = args.includes("--save");
  const ndjson = args.includes("--ndjson");

  // Load persisted state
  const persisted = await loadPersisted(cwd);
  const completed = persisted?.completed ?? [];

  // Subcommand: complete
  if (subcommand === "complete") {
    const taskId = positionalArgs[1];
    if (!taskId) return err("INVALID_ARGS", "Missing task ID", ["Usage: mktg plan complete <task-id>"], 2);
    const idCheck = validateResourceId(taskId, "task ID");
    if (!idCheck.ok) return err("INVALID_ARGS", idCheck.message, [], 2);
    const why = await whyNotComplete(cwd, taskId);
    if (why) return err("INVALID_ARGS", `'${taskId}' is not done: ${why}`, ["mktg plan next --json"], 2);
    if (flags.dryRun) return ok({ completed: taskId });
    const newCompleted = [...completed, taskId];
    await savePersisted(cwd, { generatedAt: new Date().toISOString(), completed: newCompleted });
    return ok({ completed: taskId });
  }

  const { tasks, health } = await buildTasks(cwd, completed, ndjson);
  if (ndjson) writeStdout(JSON.stringify({ type: "summary", data: { health, count: tasks.length } }));
  const summary = buildSummary(tasks, health);
  const now = new Date().toISOString();

  // Subcommand: next
  if (subcommand === "next") {
    const unblockedTasks = tasks.filter(t => !t.blocked);
    return ok({ task: unblockedTasks[0] ?? null });
  }

  // Save if requested
  if (wantSave && !flags.dryRun) {
    await savePersisted(cwd, { generatedAt: now, completed });
  }

  const result: PlanResult = { generatedAt: now, health, tasks, completedCount: completed.length, summary };

  // TTY display
  if (isTTY() && !flags.json) {
    writeStdout("");
    writeStdout(`  ${bold("mktg plan")} ${dim(`(${tasks.length} tasks)`)}`);
    writeStdout(`  ${dim(summary)}`);
    writeStdout("");
    for (const task of tasks.slice(0, 10)) {
      const icon = task.blocked ? red("x") : task.category === "setup" ? yellow("!") : green(">");
      const blockedTag = task.blocked ? dim(` [blocked by ${task.blockedBy}]`) : "";
      writeStdout(`  ${icon} ${bold(`#${task.order}`)} ${task.action}${blockedTag}`);
      writeStdout(`    ${dim(task.reason)}`);
      writeStdout(`    ${dim(`$ ${task.command}`)}`);
    }
    if (tasks.length > 10) writeStdout(dim(`  ... and ${tasks.length - 10} more`));
    writeStdout("");
  }

  const help = [
    "mktg plan next --json",
    "mktg plan complete <task-id> --json",
    ...(tasks[0]?.command ? [tasks[0].command] : []),
  ];
  return ok(result, undefined, help);
};
