// mktg grow: the whole marketing loop behind one command. Run it bare for the
// one next step; run the step it names to save the answer and get the next.

import { ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, ioError, parseJsonInput } from "../core/errors";
import { isTTY } from "../core/output";
import { appendLearning } from "../core/brand";
import { getSkill, resolveManifest } from "../core/skills";
import { logRun } from "../core/run-log";
import { localDate } from "../core/local-date";
import { commandFor, GROW_ACTIONS, isGrowAction, type GrowAction } from "../core/growth/inputs";
import { addMove, agreeMove, approveMove, changeMessage, dropMove, liveMove, liveMoves, madeMove, moveFor, openMove, readFinished } from "../core/growth/moves";
import { nextStep } from "../core/growth/next";
import { checkFinished } from "../core/growth/proof";
import { measureMove, noteProgress, shareText, verdictNote } from "../core/growth/results";
import { addReading, avoidWords, setFocus, setGoal } from "../core/growth/setup";
import type { NextStep } from "../core/growth/step";
import { GROWTH_FILE, GROWTH_PAGE, hashFiles, loadGrowth, refreshPage, saveGrowth } from "../core/growth/store";
import { paceOf, type Pace } from "../core/growth/sums";
import { renderTerminal } from "../core/growth/terminal";
import type { Growth, Outcome } from "../core/growth/types";

const ACTION_HELP: Readonly<Record<GrowAction, string>> = {
  goal: "Save the goal, who buys today, the time and money available, and what the owner ruled out. Changing a goal that is still running takes their yes",
  numbers: "Record where things stand: people reached, first steps, sales, customers lost",
  focus: "Name the one stage that holds growth back, with the counts that show it",
  move: "Choose one move: what it says, the number that means it worked, and when to stop",
  message: "Change what the current move says. It goes back to the owner",
  agree: "Record the owner's yes to who it is for, what it says, and its proof",
  made: "Record the finished files and who read them. Refuses missing files, copy errors, words the owner ruled out, and customer counts outside the agreed proof",
  approve: "Record the owner's yes to the exact final files. Checks the copy again",
  live: "Record that it went out and what was seen there. Refused when a file changed after the yes. Save it again to correct it",
  progress: "Save news about a move that is still out. No verdict yet",
  measure: "Record the result, and add what was learned to brand/learnings.md",
  avoid: "Add words or names the owner ruled out. Finished work that holds one is refused",
  drop: "Stop a move that is not worth finishing, and say why",
};

const TAKES_ID: readonly GrowAction[] = ["message", "agree", "made", "approve", "live", "progress", "measure", "drop"];

const actionSchema = (name: GrowAction): CommandSchema => ({
  name,
  description: ACTION_HELP[name],
  flags: [],
  ...(TAKES_ID.includes(name) && { positional: { name: "move", description: "Move id. Leave out when only one move fits", required: false } }),
  output: { saved: "string: what was recorded", next: "NextStep: the step after this one", dryRun: "boolean" },
  examples: [{ args: commandFor(name), description: ACTION_HELP[name] }],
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
    next: "{step, who, say, do, ask?, sums?, stages?, skills?, show?, claims?, message?, proof?, limits?, move?, until?, command}: the one next step. who 'owner' means show them and wait",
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

type Applied = Outcome<{ readonly growth: Growth; readonly saved: string; readonly after?: () => Promise<unknown> }>;

const change = (result: Outcome<Growth>, saved: string): Applied => (result.ok ? { ok: true, value: { growth: result.value, saved } } : result);

const applyAction = async (action: GrowAction, id: string | undefined, raw: unknown, growth: Growth, cwd: string, today: string): Promise<Applied> => {
  if (action === "goal") return change(setGoal(growth, raw, today), "The goal is saved");
  if (action === "numbers") return change(addReading(growth, raw, today), "The numbers are saved");
  if (action === "avoid") return change(avoidWords(growth, raw), "Those words are ruled out");
  if (action === "focus") return change(setFocus(growth, raw, today), "The focus is saved");
  if (action === "drop") return change(dropMove(growth, id, raw), "The move is dropped");
  if (action === "move") {
    const manifest = await resolveManifest(cwd);
    return change(addMove(growth, raw, today, (name) => getSkill(manifest, name) !== null), "The move is proposed");
  }
  const found = moveFor(growth, action, id);
  if (!found.ok) return found;
  const move = found.value;
  if (action === "message") return change(changeMessage(growth, move, raw), `The new message for '${move.id}' is saved`);
  if (action === "agree") return change(agreeMove(growth, move, raw), `The message for '${move.id}' is agreed`);
  if (action === "made") {
    const finished = readFinished(raw);
    if (!finished.ok) return finished;
    const { files, review } = finished.value;
    const checked = await checkFinished(cwd, files, move.message.proof, growth.business);
    if (!checked.ok) return checked;
    const claims = checked.value.length;
    const record = { skill: move.skill ?? "cmo", timestamp: new Date().toISOString(), event: "completed", result: "success", writes: files, brandFilesChanged: [], note: `move ${move.id}, read by ${review.by}` } as const;
    return { ok: true, value: {
      growth: madeMove(growth, move, finished.value, checked.value),
      saved: `'${move.id}' is made and has no copy errors${claims > 0 ? `. ${claims} ${claims === 1 ? "line makes a claim" : "lines make claims"} the owner should judge` : ""}`,
      after: () => logRun(cwd, record),
    } };
  }
  if (action === "approve") {
    const checked = await checkFinished(cwd, move.files, move.message.proof, growth.business);
    if (!checked.ok) return checked;
    return change(approveMove(growth, move, raw, today, await hashFiles(cwd, move.files), checked.value), `'${move.id}' is approved`);
  }
  if (action === "progress") {
    const noted = noteProgress(growth, move, raw, today);
    if (!noted.ok) return noted;
    const { soFar } = noted.value.moves.find((m) => m.id === move.id)!;
    const share = shareText(move, soFar!.got, soFar!.count);
    return change(noted, `The news about '${move.id}' is saved${share ? `: ${share}. Early numbers move a lot` : ""}`);
  }
  if (action === "live") return change(liveMove(growth, move, raw, today), `'${move.id}' is out`);
  const measured = measureMove(growth, move, raw, today);
  if (!measured.ok) return measured;
  const { result } = measured.value;
  const flat = (text: string): string => text.replace(/\|/g, "/");
  const learning = {
    date: today,
    action: flat(move.name),
    result: flat(`${result.verdict}: ${result.got ?? "not known"} ${move.expect.what}, aimed for ${move.expect.to} (from ${result.count ?? "an unknown number"}, ${result.source})`),
    learning: flat(`${result.strength === "clear" ? "Clear" : "Early sign"}: ${result.learned}`),
    nextStep: result.then,
  };
  return { ok: true, value: { growth: measured.value.growth, saved: `'${move.id}' ${result.verdict}${verdictNote(move, result)}`, after: () => appendLearning(cwd, learning) } };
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
  if (action === undefined) {
    if (!flags.dryRun) await refreshPage(flags.cwd, loaded.value, today);
    return showView(loaded.value, flags, today);
  }
  if (!isGrowAction(action)) return invalidArgs(`Unknown step '${action}'`, [`Steps: ${GROW_ACTIONS.join(", ")}`, "Run mktg grow --json to see the next one"]);
  const template = commandFor(action, id);
  if (!flags.jsonInput) return invalidArgs(`mktg grow ${action} needs --input`, [template]);
  const input = parseJsonInput<unknown>(flags.jsonInput);
  if (!input.ok) return invalidArgs(input.message, [template]);
  const applied = await applyAction(action, id, input.data, loaded.value, flags.cwd, today);
  if (!applied.ok) {
    const now = nextStep(loaded.value, today);
    return applied.notNow
      ? invalidArgs(`${applied.message}. The next step is ${now.step}`, [now.command ?? "mktg grow --json"])
      : invalidArgs(applied.message, [template]);
  }
  const { growth, after } = applied.value;
  const saved = flags.dryRun ? `Nothing was saved (dry run). It would say: ${applied.value.saved}` : applied.value.saved;
  if (!flags.dryRun) {
    const written = await saveGrowth(flags.cwd, growth, today);
    if (!written.ok) return ioError(GROWTH_FILE, written.message);
    await after?.();
  }
  const next = nextStep(growth, today);
  if (isTTY() && !flags.json) return ok({ saved, next, dryRun: flags.dryRun }, `\n  ${saved}.\n${renderTerminal(growth, today, process.stdout.columns)}`);
  return ok({ saved, next, dryRun: flags.dryRun }, undefined, next.command ? [next.command] : ["mktg grow --json"]);
};
