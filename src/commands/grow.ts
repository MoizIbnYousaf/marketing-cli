// mktg grow: the whole marketing loop behind one command. Run it bare for the
// one next step; run the step it names to save the answer and get the next.

import { ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, ioError, parseJsonInput } from "../core/errors";
import { isTTY } from "../core/output";
import { appendLearning } from "../core/brand";
import { lintText, loadClaimsBlacklist } from "../core/copy-lint";
import { getSkill, resolveManifest } from "../core/skills";
import { logRun } from "../core/run-log";
import { validateCompletionWrites } from "../core/run-flags";
import { localDate } from "../core/local-date";
import { readFields } from "../core/growth/fields";
import { GROW_ACTIONS, INPUTS, isGrowAction, type GrowAction } from "../core/growth/inputs";
import { addMove, agreeMove, approveMove, dropMove, liveMove, liveMoves, madeMove, measureMove, moveFor, openMove } from "../core/growth/moves";
import { nextStep, type NextStep } from "../core/growth/next";
import { addReading, setFocus, setGoal } from "../core/growth/setup";
import { GROWTH_FILE, GROWTH_PAGE, hashFiles, loadGrowth, saveGrowth } from "../core/growth/store";
import { paceOf, type Pace } from "../core/growth/sums";
import { renderTerminal } from "../core/growth/terminal";
import type { Growth, Outcome } from "../core/growth/types";

const ACTION_HELP: Readonly<Record<GrowAction, string>> = {
  goal: "Save the goal, who buys today, and the time and money available",
  numbers: "Record where things stand: people reached, first steps, sales, customers lost",
  focus: "Name the one stage that holds growth back, with the counts that show it",
  move: "Choose one move, with the number that means it worked and when to stop",
  agree: "Record the owner's yes to who it is for, what it says, and its proof",
  made: "Record the finished files. Refuses missing files and copy with errors",
  approve: "Record the owner's yes to the exact final files",
  live: "Record that it went out. Refused when a file changed after the yes",
  measure: "Record the result, and add what was learned to brand/learnings.md",
  drop: "Stop a move that is not worth finishing, and say why",
};

const TAKES_ID: readonly GrowAction[] = ["agree", "made", "approve", "live", "measure", "drop"];

const actionSchema = (name: GrowAction): CommandSchema => ({
  name,
  description: ACTION_HELP[name],
  flags: [],
  ...(TAKES_ID.includes(name) && { positional: { name: "move", description: "Move id. Leave out when only one move fits", required: false } }),
  output: { saved: "string: what was recorded", next: "NextStep: the step after this one", dryRun: "boolean" },
  examples: [{ args: `mktg grow ${name} --input '${INPUTS[name]}' --json`, description: ACTION_HELP[name] }],
});

export const schema: CommandSchema = {
  name: "grow",
  description: "Run marketing from goal to result. Bare `mktg grow` says where things stand and the one next step; each step saves to marketing/growth.json and returns the step after it",
  flags: [],
  positional: { name: "step", description: `${GROW_ACTIONS.join(" | ")}. Leave out to see the next step`, required: false },
  subcommands: GROW_ACTIONS.map(actionSchema),
  output: {
    goal: "{outcome, metric, by, now, target, remaining, daysLeft, neededPerWeek, soFarPerWeek, reached} | null",
    focus: "{stage, why, on} | null: the one thing holding growth back",
    now: "{id, name, state} | null: the move being made",
    waiting: "Array<{id, name, due}>: moves that are out and need time",
    next: "{step, who, say, do, ask?, sums?, stages?, skills?, show?, move?, until?, command}: the one next step. who 'owner' means show them and wait",
    files: "{data, page}: where this is saved",
  },
  examples: [
    { args: "mktg grow --json", description: "Where things stand and the one next step" },
    { args: "mktg grow goal --input '{...}' --json", description: "Save the goal, then see what to do next" },
    { args: "mktg grow measure --input '{...}' --json", description: "Record a result and what it taught" },
  ],
  vocabulary: ["grow", "growth", "what should I do next", "where were we", "goal", "bottleneck", "what is working"],
};

export type GrowView = {
  readonly goal: ({ readonly outcome: string; readonly metric: string; readonly by: string } & Pace) | null;
  readonly focus: Growth["focus"];
  readonly now: { readonly id: string; readonly name: string; readonly state: string } | null;
  readonly waiting: readonly { readonly id: string; readonly name: string; readonly due: string }[];
  readonly next: NextStep;
  readonly files: { readonly data: string; readonly page: string };
};

type GrowSaved = { readonly saved: string; readonly next: NextStep; readonly dryRun: boolean };

export const growView = (growth: Growth, today: string): GrowView => {
  const open = openMove(growth);
  return {
    goal: growth.goal ? { outcome: growth.goal.outcome, metric: growth.goal.metric, by: growth.goal.by, ...paceOf(growth, today)! } : null,
    focus: growth.focus,
    now: open ? { id: open.id, name: open.name, state: open.state } : null,
    waiting: liveMoves(growth).map((m) => ({ id: m.id, name: m.name, due: m.expect.by })),
    next: nextStep(growth, today),
    files: { data: GROWTH_FILE, page: GROWTH_PAGE },
  };
};

const TEXT_FILE_RE = /\.(md|mdx|txt|html?)$/i;

const numbersIn = (text: string): readonly string[] => (text.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, "").replace(/,/g, ""));

/** A count the owner agreed is proven may appear in the finished copy. */
const isAgreedProof = (line: string, proof: string): boolean => {
  const proven = new Set(numbersIn(proof));
  const claimed = numbersIn(line);
  return claimed.length > 0 && claimed.every((n) => proven.has(n));
};

/** Finished work must exist and pass the copy check before the owner reads it. */
const checkFiles = async (cwd: string, files: readonly string[], proof: string): Promise<Outcome<readonly string[]>> => {
  const real = await validateCompletionWrites(cwd, files);
  if (!real.ok) return { ok: false, message: real.message.replace("Invalid --writes: ", "") };
  const claims = await loadClaimsBlacklist(cwd);
  const texts = await Promise.all(files.filter((f) => TEXT_FILE_RE.test(f)).map(async (f) => ({ file: f, text: await Bun.file(`${cwd}/${f}`).text() })));
  const problems = texts.flatMap(({ file, text }) => {
    const lines = text.split("\n");
    return lintText(file, text, claims, { strict: true })
      .filter((i) => i.severity === "error")
      .filter((i) => i.rule !== "unsupported-claim" || !isAgreedProof(lines[i.line - 1] ?? "", proof))
      .map((i) => (i.rule === "unsupported-claim" ? { ...i, message: `This count or result is not in the agreed proof ("${proof}"). Take it out, or agree the message again with its proof` } : i));
  });
  if (problems.length > 0) return { ok: false, message: problems.slice(0, 8).map((p) => `${p.file}:${p.line} ${p.message}`).join("; ") };
  return { ok: true, value: files };
};

type Applied = Outcome<{ readonly growth: Growth; readonly saved: string; readonly after?: () => Promise<unknown> }>;

const change = (result: Outcome<Growth>, saved: string): Applied => (result.ok ? { ok: true, value: { growth: result.value, saved } } : result);

const applyAction = async (action: GrowAction, id: string | undefined, raw: unknown, growth: Growth, cwd: string, today: string): Promise<Applied> => {
  if (action === "goal") return change(setGoal(growth, raw, today), "The goal is saved");
  if (action === "numbers") return change(addReading(growth, raw, today), "The numbers are saved");
  if (action === "focus") return change(setFocus(growth, raw, today), "The focus is saved");
  if (action === "drop") return change(dropMove(growth, id, raw), "The move is dropped");
  if (action === "move") {
    const manifest = await resolveManifest(cwd);
    return change(addMove(growth, raw, today, (name) => getSkill(manifest, name) !== null), "The move is chosen");
  }
  const found = moveFor(growth, action, id);
  if (!found.ok) return found;
  const move = found.value;
  if (action === "agree") return change(agreeMove(growth, move, raw), `The message for '${move.id}' is agreed`);
  if (action === "made") {
    const f = readFields(raw);
    const files = f.list("files", "the finished files, from the project folder");
    if (f.problems.length > 0) return { ok: false, message: f.problems.join("; ") };
    const checked = await checkFiles(cwd, files, move.message!.proof);
    if (!checked.ok) return checked;
    const record = { skill: move.skill ?? "cmo", timestamp: new Date().toISOString(), event: "completed", result: "success", writes: files, brandFilesChanged: [], note: `move ${move.id}` } as const;
    return { ok: true, value: { growth: madeMove(growth, move, files), saved: `'${move.id}' is made and passed the copy check`, after: () => logRun(cwd, record) } };
  }
  if (action === "approve") {
    const hashes = await hashFiles(cwd, move.files);
    const missing = move.files.filter((file) => hashes[file] === undefined);
    if (missing.length > 0) return { ok: false, message: `These files are gone: ${missing.join(", ")}` };
    return change(approveMove(growth, move, raw, today, hashes), `'${move.id}' is approved`);
  }
  if (action === "live") return change(liveMove(growth, move, raw, today), `'${move.id}' is out`);
  const measured = measureMove(growth, move, raw, today);
  if (!measured.ok) return measured;
  const { result } = measured.value;
  const flat = (text: string): string => text.replace(/\|/g, "/");
  const learning = {
    date: today,
    action: flat(move.name),
    result: flat(`${result.verdict}: ${result.got ?? "not known"} ${move.expect.what}, aimed for ${move.expect.to} (from ${result.count}, ${result.source})`),
    learning: flat(`${result.strength === "clear" ? "Clear" : "Early sign"}: ${result.learned}`),
    nextStep: result.then,
  };
  return { ok: true, value: { growth: measured.value.growth, saved: `'${move.id}' ${result.verdict} (${result.strength})`, after: () => appendLearning(cwd, learning) } };
};

const showView = (growth: Growth, flags: GlobalFlags, today: string): CommandResult<GrowView> => {
  const view = growView(growth, today);
  if (isTTY() && !flags.json) return ok(view, renderTerminal(growth, today, process.stdout.columns));
  return ok(view, undefined, view.next.command ? [view.next.command] : ["mktg grow --json"]);
};

export const handler: CommandHandler<GrowView | GrowSaved> = async (args, flags) => {
  const today = localDate();
  const [action, id] = args.filter((a) => !a.startsWith("--"));
  const loaded = await loadGrowth(flags.cwd);
  if (!loaded.ok) return ioError(GROWTH_FILE, loaded.message);
  if (action === undefined) return showView(loaded.value, flags, today);
  if (!isGrowAction(action)) return invalidArgs(`Unknown step '${action}'`, [`Steps: ${GROW_ACTIONS.join(", ")}`, "Run mktg grow --json to see the next one"]);
  const template = `mktg grow ${action} --input '${INPUTS[action]}' --json`;
  if (!flags.jsonInput) return invalidArgs(`mktg grow ${action} needs --input`, [template]);
  const input = parseJsonInput<unknown>(flags.jsonInput);
  if (!input.ok) return invalidArgs(input.message, [template]);
  const applied = await applyAction(action, id, input.data, loaded.value, flags.cwd, today);
  if (!applied.ok) return invalidArgs(applied.message, [template]);
  const { growth, saved, after } = applied.value;
  if (!flags.dryRun) {
    const written = await saveGrowth(flags.cwd, growth, today);
    if (!written.ok) return ioError(GROWTH_FILE, written.message);
    await after?.();
  }
  const next = nextStep(growth, today);
  if (isTTY() && !flags.json) return ok({ saved, next, dryRun: flags.dryRun }, `\n  ${saved}.\n${renderTerminal(growth, today, process.stdout.columns)}`);
  return ok({ saved, next, dryRun: flags.dryRun }, undefined, next.command ? [next.command] : ["mktg grow --json"]);
};
