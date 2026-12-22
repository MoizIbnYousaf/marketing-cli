// mktg growth: how one move goes from an idea to a measured result.
// Each step checks the one before it, so work cannot skip the owner's yes.

import type { Growth, Move, MoveState, Outcome, Result } from "./types";
import { daysBetween } from "./dates";
import { readFields } from "./fields";
import { ENOUGH_TO_JUDGE, isReached } from "./sums";

const OPEN: readonly MoveState[] = ["chosen", "agreed", "made", "approved"];

export const openMove = (growth: Growth): Move | null => growth.moves.find((m) => OPEN.includes(m.state)) ?? null;
export const liveMoves = (growth: Growth): readonly Move[] => growth.moves.filter((m) => m.state === "live");

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const slug = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || "move";

const freshId = (growth: Growth, name: string): string => {
  const base = slug(name);
  const taken = new Set(growth.moves.map((m) => m.id));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
};

const replace = (growth: Growth, move: Move): Growth => ({
  ...growth,
  moves: growth.moves.map((m) => (m.id === move.id ? move : m)),
});

/**
 * The states each step may start from. Going back is allowed: a message can be
 * agreed again and files made again. Going ahead without a yes is not.
 */
const STARTS_FROM = {
  agree: ["chosen", "agreed", "made", "approved"],
  made: ["agreed", "made", "approved"],
  approve: ["made"],
  live: ["approved"],
  measure: ["live"],
} as const satisfies Record<string, readonly MoveState[]>;

export type MoveStep = keyof typeof STARTS_FROM;

const wrongState = (move: Move, step: MoveStep): string =>
  move.changed.length > 0 && step === "live"
    ? `${move.changed.join(", ")} changed after the owner said yes to '${move.id}'. Do not publish it. Show them the new version and save their yes with mktg grow approve`
    : `'${move.id}' is ${move.state}; this step needs a move that is ${STARTS_FROM[step].join(" or ")}. Run mktg grow --json for its next step`;

/** Find the move a step applies to. The id is optional when only one fits. */
export const moveFor = (growth: Growth, step: MoveStep, id: string | undefined): Outcome<Move> => {
  const states: readonly MoveState[] = STARTS_FROM[step];
  if (id !== undefined) {
    const move = growth.moves.find((m) => m.id === id);
    if (!move) return fail(`No move called '${id}'. Moves: ${growth.moves.map((m) => m.id).join(", ") || "none yet"}`);
    if (!states.includes(move.state)) return fail(wrongState(move, step));
    return { ok: true, value: move };
  }
  const fits = growth.moves.filter((m) => states.includes(m.state));
  if (fits.length === 1) return { ok: true, value: fits[0]! };
  if (fits.length === 0) {
    const open = openMove(growth);
    return fail(open ? wrongState(open, step) : `No move is ${states[0]} yet. Run mktg grow --json for the next step`);
  }
  return fail(`More than one move is ${states[0]}. Name one: ${fits.map((m) => m.id).join(", ")}`);
};

export const addMove = (growth: Growth, raw: unknown, today: string, skillExists: (name: string) => boolean): Outcome<Growth> => {
  if (!growth.goal || !growth.focus) return fail("Set the goal, the numbers and the focus first");
  const open = openMove(growth);
  if (open) return fail(`Finish or drop '${open.id}' first. One move is made at a time`);
  const f = readFields(raw);
  const e = f.object("expect", "what should change, from which number, to which number, by when");
  const move: Move = {
    id: "",
    name: f.text("name", "the move in a few words"),
    stage: growth.focus.stage,
    why: f.text("why", "the evidence that this move fixes the focus"),
    skill: f.optionalText("skill"),
    minutes: f.number("minutes", "the owner's time it takes", { min: 0 }),
    cost: f.has("cost") ? f.number("cost", "the money it takes", { min: 0 }) : 0,
    expect: {
      what: e.text("what", "the thing you will count"),
      from: e.number("from", "today's count"),
      to: e.number("to", "the count that means it worked"),
      by: e.date("by"),
    },
    stopIf: f.text("stopIf", "the result that ends this move"),
    state: "chosen",
    addedOn: today,
    message: null,
    agreedBy: null,
    files: [],
    changed: [],
    approved: null,
    live: null,
    result: null,
    droppedBecause: null,
  };
  const problems = [...f.problems];
  if (move.skill && !skillExists(move.skill)) problems.push(`skill '${move.skill}' is not installed; leave it out when the work is done by hand`);
  const budget = growth.business?.monthlyBudget ?? 0;
  if (problems.length === 0 && move.cost > budget) problems.push(`it costs ${move.cost} and the owner has ${budget} a month; choose a cheaper move, or ask them and set the goal again with the new budget`);
  if (problems.length === 0 && move.expect.from === move.expect.to) problems.push("expect.to must differ from expect.from");
  if (problems.length === 0 && daysBetween(today, move.expect.by) < 1) problems.push("expect.by must be in the future");
  if (problems.length > 0) return fail(problems.join("; "));
  return { ok: true, value: { ...growth, moves: [...growth.moves, { ...move, id: freshId(growth, move.name) }] } };
};

export const agreeMove = (growth: Growth, move: Move, raw: unknown): Outcome<Growth> => {
  const f = readFields(raw);
  const message = {
    for: f.text("for", "who it is for"),
    say: f.text("say", "the one thing it says"),
    proof: f.text("proof", "what shows it is true, or \"none yet\""),
  };
  const agreedBy = f.text("agreedBy", "the name of the person who said yes");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "agreed", message, agreedBy, files: [], changed: [], approved: null }) };
};

export const madeMove = (growth: Growth, move: Move, files: readonly string[]): Growth =>
  replace(growth, { ...move, state: "made", files, changed: [], approved: null });

export const approveMove = (growth: Growth, move: Move, raw: unknown, today: string, hashes: Record<string, string>): Outcome<Growth> => {
  const f = readFields(raw);
  const by = f.text("approvedBy", "the name of the person who read the final text and said yes");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "approved", changed: [], approved: { by, on: today, hashes } }) };
};

/** Files that are not what the owner said yes to: edited or missing since. */
export const changedSinceApproval = (move: Move, hashes: Readonly<Record<string, string>>): readonly string[] =>
  Object.entries(move.approved?.hashes ?? {}).filter(([file, hash]) => hashes[file] !== hash).map(([file]) => file);

/** Back to "made", so the owner reads the new text before it goes out. */
export const reopenMove = (growth: Growth, move: Move, changed: readonly string[]): Growth =>
  replace(growth, { ...move, state: "made", changed, approved: null });

export const liveMove = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<Growth> => {
  const f = readFields(raw);
  const live = { on: f.date("on", today), where: f.text("where", "the link, or the place it happened, such as \"6 cafes visited\"") };
  const by = f.date("by", move.expect.by);
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  if (daysBetween(live.on, today) < 0) return fail("on cannot be in the future; record it once it has happened");
  // Work that went out late gets a later result date, never a result on day one.
  if (daysBetween(live.on, by) < 1) return fail(`the result was due ${by}, which leaves no time to see one; add "by" with a later date`);
  return { ok: true, value: replace(growth, { ...move, state: "live", live, expect: { ...move.expect, by } }) };
};

/** The owner's minutes spent on moves that went out in the last seven days. */
export const minutesUsedThisWeek = (growth: Growth, today: string): number =>
  growth.moves.filter((m) => m.live && daysBetween(m.live.on, today) < 7).reduce((sum, m) => sum + m.minutes, 0);

export const measureMove = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<{ growth: Growth; result: Result }> => {
  const f = readFields(raw);
  const got = f.known("got", `${move.expect.what}, counted the same way as before`);
  const count = f.number("count", "how many events the result rests on", { min: 0 });
  const result: Result = {
    on: today,
    got,
    count,
    source: f.text("source", "where the number comes from"),
    verdict: got === null ? "not known" : isReached(move.expect.from, move.expect.to, got) ? "worked" : "fell short",
    strength: got !== null && count >= ENOUGH_TO_JUDGE ? "clear" : "early sign",
    learned: f.text("learned", "one instruction the next piece of work can follow"),
    then: f.choice("then", ["keep", "change", "stop"]),
  };
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  // A result can move the bottleneck, so the focus is always chosen again.
  return { ok: true, value: { growth: { ...replace(growth, { ...move, state: "measured", result }), focus: null }, result } };
};

export const dropMove = (growth: Growth, id: string | undefined, raw: unknown): Outcome<Growth> => {
  const move = id === undefined ? openMove(growth) : growth.moves.find((m) => m.id === id);
  if (!move) return fail(id === undefined ? "No open move to drop" : `No move called '${id}'`);
  if (move.state === "measured" || move.state === "dropped") return fail(`'${move.id}' is already ${move.state}`);
  const f = readFields(raw);
  const because = f.text("because", "why this is not worth finishing");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "dropped", droppedBecause: because }) };
};
