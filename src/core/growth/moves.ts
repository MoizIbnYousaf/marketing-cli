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
const notNow = (message: string): { ok: false; message: string; notNow: true } => ({ ok: false, message, notNow: true });

const FILLER = new Set(["a", "an", "the", "with", "for", "to", "of", "and", "in", "on", "at", "our", "your"]);
const ID_WORDS = 4;

/** "Visit 10 nearby cafes with a one-page sheet" becomes visit-10-nearby-cafes: short enough to type. */
const slug = (name: string): string =>
  name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w)).slice(0, ID_WORDS).join("-").slice(0, 48) || "move";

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
  progress: ["live"],
  measure: ["live"],
} as const satisfies Record<string, readonly MoveState[]>;

export type MoveStep = keyof typeof STARTS_FROM;

const wrongState = (move: Move, step: MoveStep): string =>
  move.changed.length > 0 && step === "live"
    ? `${move.changed.join(", ")} changed after the owner said yes to '${move.id}'. Do not publish it. Show them the new version and save their yes with mktg grow approve`
    : `'${move.id}' is ${move.state}; this step needs a move that is ${STARTS_FROM[step].join(" or ")}`;

/** Find the move a step applies to. The id is optional when only one fits. */
export const moveFor = (growth: Growth, step: MoveStep, id: string | undefined): Outcome<Move> => {
  const states: readonly MoveState[] = STARTS_FROM[step];
  if (id !== undefined) {
    const move = growth.moves.find((m) => m.id === id);
    if (!move) return fail(`No move called '${id}'. Moves: ${growth.moves.map((m) => m.id).join(", ") || "none yet"}`);
    if (!states.includes(move.state)) return notNow(wrongState(move, step));
    return { ok: true, value: move };
  }
  const fits = growth.moves.filter((m) => states.includes(m.state));
  if (fits.length === 1) return { ok: true, value: fits[0]! };
  if (fits.length === 0) {
    const open = openMove(growth);
    return notNow(open ? wrongState(open, step) : `No move is ${states[0]} yet`);
  }
  return fail(`More than one move is ${states[0]}. Name one: ${fits.map((m) => m.id).join(", ")}`);
};

/** What a move holds before its files exist, and again when its message changes. */
const NOTHING_MADE = { files: [], review: null, claims: [], changed: [], approved: null } as const;

/** Hours are a budget too: what the owner can give between now and the result. */
const tooLong = (move: Move, hoursPerWeek: number, today: string): string | null => {
  const hours = hoursPerWeek * Math.max(1, Math.ceil(daysBetween(today, move.expect.by) / 7));
  return move.minutes > hours * 60
    ? `it takes the owner ${Math.round(move.minutes / 6) / 10} hours and they have ${hours} before ${move.expect.by}, at ${hoursPerWeek} a week; choose a smaller move`
    : null;
};

export const addMove = (growth: Growth, raw: unknown, today: string, skillExists: (name: string) => boolean): Outcome<Growth> => {
  if (!growth.goal || !growth.focus) return notNow("Set the goal, the numbers and the focus first");
  const open = openMove(growth);
  if (open) return notNow(`Finish or drop '${open.id}' first. One move is made at a time`);
  const f = readFields(raw);
  const e = f.object("expect", "what should change, from which number, to which number, by when");
  const move: Move = {
    id: "",
    name: f.text("name", "the move in a few words"),
    stage: growth.focus.stage,
    why: f.text("why", "the evidence that this move fixes the focus"),
    ruledOut: f.text("ruledOut", "the other moves you weighed, and why each lost"),
    skill: f.optionalText("skill"),
    doneBy: f.choice("doneBy", ["owner", "agent"]),
    minutes: f.number("minutes", "the owner's time it takes, in minutes", { min: 0 }),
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
    ...NOTHING_MADE,
    live: null,
    soFar: null,
    result: null,
    droppedBecause: null,
  };
  const problems = [...f.problems];
  if (move.skill && !skillExists(move.skill)) problems.push(`skill '${move.skill}' is not installed; leave it out when the work is done by hand`);
  const budget = growth.business?.monthlyBudget ?? 0;
  if (problems.length === 0 && move.cost > budget) problems.push(`it costs ${move.cost} and the owner has ${budget} a month; choose a cheaper move, or ask them and set the goal again with the new budget`);
  if (problems.length === 0 && move.expect.from === move.expect.to) problems.push("expect.to must differ from expect.from");
  if (problems.length === 0 && daysBetween(today, move.expect.by) < 1) problems.push("expect.by must be in the future");
  if (problems.length === 0 && daysBetween(growth.goal.by, move.expect.by) > 0) problems.push(`expect.by is after the goal's own date, ${growth.goal.by}; choose a move that shows a result sooner`);
  const long = problems.length === 0 ? tooLong(move, growth.business?.hoursPerWeek ?? 0, today) : null;
  if (long) problems.push(long);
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
  const agreedBy = f.person("agreedBy", "the person who said yes");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "agreed", message, agreedBy, ...NOTHING_MADE }) };
};

export type Finished = { readonly files: readonly string[]; readonly review: NonNullable<Move["review"]> };

export const readFinished = (raw: unknown): Outcome<Finished> => {
  const f = readFields(raw);
  const files = f.list("files", "the finished files, from the project folder");
  const r = f.object("review", "who read it that did not write it, and what they found");
  const review = {
    by: r.text("by", "who read it: a new agent given only the file and the agreed message, or a person"),
    found: r.text("found", "what they checked against the proof and the owner's limits, and what was fixed"),
  };
  return f.problems.length > 0 ? fail(f.problems.join("; ")) : { ok: true, value: { files, review } };
};

export const madeMove = (growth: Growth, move: Move, finished: Finished, claims: readonly string[]): Growth =>
  replace(growth, { ...move, ...NOTHING_MADE, ...finished, claims, state: "made" });

export const approveMove = (growth: Growth, move: Move, raw: unknown, today: string, hashes: Record<string, string>, claims: readonly string[]): Outcome<Growth> => {
  const f = readFields(raw);
  const by = f.person("approvedBy", "the person who read the final text and said yes");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "approved", claims, changed: [], approved: { by, on: today, hashes } }) };
};

/** Files that are not what the owner said yes to: edited or missing since. */
export const changedSinceApproval = (move: Move, hashes: Readonly<Record<string, string>>): readonly string[] =>
  Object.entries(move.approved?.hashes ?? {}).filter(([file, hash]) => hashes[file] !== hash).map(([file]) => file);

/** Back to "made", so the owner reads the new text before it goes out. */
export const reopenMove = (growth: Growth, move: Move, changed: readonly string[]): Growth =>
  replace(growth, { ...move, state: "made", changed, approved: null });

export const liveMove = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<Growth> => {
  const f = readFields(raw);
  const live = { on: f.date("on", today), where: f.text("where", "the link, or the place it happened, such as \"handed out at the Saturday market\"") };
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

/** News while a move is still out. It changes nothing but what everyone can see. */
export const noteProgress = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<Growth> => {
  const f = readFields(raw);
  const soFar = {
    on: today,
    got: f.known("got", `${move.expect.what} so far`),
    count: f.number("count", "how many tries that is from, such as visits, calls or people reached", { min: 0 }),
    note: f.text("note", "what has happened so far"),
  };
  return f.problems.length > 0 ? fail(f.problems.join("; ")) : { ok: true, value: replace(growth, { ...move, soFar }) };
};

/** Its date has come, or the number that means it worked is already in. */
export const isDue = (move: Move, today: string): boolean =>
  daysBetween(move.expect.by, today) >= 0 || (move.soFar?.got != null && isReached(move.expect.from, move.expect.to, move.soFar.got));

export const measureMove = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<{ growth: Growth; result: Result }> => {
  const f = readFields(raw);
  const got = f.known("got", `${move.expect.what}, counted the same way as before`);
  const count = f.number("count", "how many tries that is from, such as visits, calls or people reached", { min: 0 });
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
  const endEarly = f.optionalText("endEarly");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  if (result.verdict !== "worked" && daysBetween(today, move.expect.by) > 0 && !endEarly) {
    return fail(`the result is due ${move.expect.by}, so it is too early to say it fell short. Save the news with mktg grow progress ${move.id}, or add "endEarly" with the reason when it really is over (${move.stopIf})`);
  }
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
