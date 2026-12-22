// mktg growth: how one move goes from an idea to a measured result.
// Each step checks the one before it, so work cannot skip the owner's yes.

import type { Business, Growth, Message, Move, MoveState, Outcome } from "./types";
import { daysBetween } from "./dates";
import { readFields, type Fields } from "./fields";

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
  message: ["chosen", "agreed", "made", "approved"],
  agree: ["chosen"],
  made: ["agreed", "made", "approved"],
  approve: ["made"],
  live: ["approved", "live"],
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
  // A step that can also correct itself goes to the move still waiting for it.
  const waiting = fits.filter((m) => m.state === states[0]);
  if (waiting.length === 1) return { ok: true, value: waiting[0]! };
  if (fits.length === 1) return { ok: true, value: fits[0]! };
  if (fits.length === 0) {
    const open = openMove(growth);
    return notNow(open ? wrongState(open, step) : `No move is ${states[0]} yet`);
  }
  return fail(`More than one move fits. Name one: ${fits.map((m) => m.id).join(", ")}`);
};

/** What a move holds before its files exist, and again when its message changes. */
const NOTHING_MADE = { files: [], review: null, claims: [], changed: [], approved: null } as const;

/** Hours are a budget too: what the owner can give between now and the result. */
const tooLong = (move: Move, hoursPerWeek: number | null, today: string): string | null => {
  if (hoursPerWeek === null) return null;
  const hours = hoursPerWeek * Math.max(1, Math.ceil(daysBetween(today, move.expect.by) / 7));
  return move.minutes > hours * 60
    ? `it takes the owner ${Math.round(move.minutes / 6) / 10} hours and they have ${hours} before ${move.expect.by}, at ${hoursPerWeek} a week; choose a smaller move`
    : null;
};

const BUDGET_DAYS = 30;

/** Money already promised this month counts, so two small moves cannot pass a limit one large move would not. */
const tooDear = (growth: Growth, move: Move, today: string): string | null => {
  if (move.cost === 0) return null;
  const { monthlyBudget, currency } = growth.business!;
  if (monthlyBudget === null) return `it costs ${currency}${move.cost} and nobody has said what may be spent; ask the owner, and save it with mktg grow goal`;
  const spent = growth.moves.filter((m) => m.live && daysBetween(m.live.on, today) < BUDGET_DAYS).reduce((sum, m) => sum + m.cost, 0);
  if (spent + move.cost <= monthlyBudget) return null;
  if (monthlyBudget === 0) return `it costs ${currency}${move.cost} and the owner has no budget; choose a move that costs nothing, or ask them and set the goal again`;
  return `it costs ${currency}${move.cost} and the owner has ${currency}${monthlyBudget - spent} left of ${currency}${monthlyBudget} a month; choose a cheaper move, or ask them and set the goal again with the new budget`;
};

const readMessage = (f: Fields): Message => ({
  for: f.text("for", "who it is for"),
  say: f.text("say", "the one thing it says"),
  proof: f.text("proof", "what shows it is true, or \"none yet\""),
});

/** The first word or name in the text that the owner ruled out. */
export const ruledOutWord = (text: string, business: Business | null): string | null =>
  business?.neverSay.find((word) => new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text)) ?? null;

const messageProblem = (message: Message, business: Business | null): string | null => {
  const word = ruledOutWord(`${message.for}\n${message.say}`, business);
  return word ? `the message says "${word}", which the owner ruled out` : null;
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
      from: e.number("from", "the count before"),
      outOf: e.known("outOf", "the tries that count came from, such as visits; null when it is not a share of anything"),
      to: e.number("to", "the count that means it worked"),
      by: e.date("by"),
    },
    stopIf: f.text("stopIf", "the result that ends this move"),
    state: "chosen",
    addedOn: today,
    message: readMessage(f.object("message", "the three lines to show the owner: for, say and proof")),
    agreedBy: null,
    ...NOTHING_MADE,
    live: null,
    soFar: null,
    result: null,
    droppedBecause: null,
  };
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  const { from, outOf, to, by, what } = move.expect;
  const rival = liveMoves(growth).find((m) => m.expect.what.toLowerCase() === what.toLowerCase());
  const problems = [
    move.skill && !skillExists(move.skill) ? `skill '${move.skill}' is not installed; leave it out when the work is done by hand` : null,
    tooDear(growth, move, today),
    from === to ? "expect.to must differ from expect.from" : null,
    outOf !== null && from > outOf ? `expect.from is ${from} and expect.outOf is ${outOf}; a share cannot be more than the whole` : null,
    daysBetween(today, by) < 1 ? "expect.by must be in the future" : tooLong(move, growth.business!.hoursPerWeek, today),
    daysBetween(growth.goal.by, by) > 0 ? `expect.by is after the goal's own date, ${growth.goal.by}; choose a move that shows a result sooner` : null,
    rival ? `'${rival.id}' is out and counts ${rival.expect.what} too, so nobody could tell which one worked; count something only this move can change` : null,
    messageProblem(move.message, growth.business),
  ].filter((problem) => problem !== null);
  if (problems.length > 0) return fail(problems.join("; "));
  return { ok: true, value: { ...growth, moves: [...growth.moves, { ...move, id: freshId(growth, move.name) }] } };
};

/** New words need a new yes, and new files. */
export const changeMessage = (growth: Growth, move: Move, raw: unknown): Outcome<Growth> => {
  const f = readFields(raw);
  const message = readMessage(f);
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  const problem = messageProblem(message, growth.business);
  if (problem) return fail(problem);
  return { ok: true, value: replace(growth, { ...move, state: "chosen", message, agreedBy: null, ...NOTHING_MADE }) };
};

export const agreeMove = (growth: Growth, move: Move, raw: unknown): Outcome<Growth> => {
  const f = readFields(raw);
  const agreedBy = f.person("agreedBy", "the person who said yes");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "agreed", agreedBy }) };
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

const NOT_OUT_YET_RE = /\b(?:not (?:yet|sent|live|published|out|up)|queued|scheduled|(?:as|a|is|in|saved) drafts?|draft saved|pending|will (?:be|go)|to be (?:sent|posted|published))\b/i;

/** Saving it again corrects the record of where and when. */
export const liveMove = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<Growth> => {
  const f = readFields(raw);
  const live = {
    on: f.date("on", move.live?.on ?? today),
    where: f.text("where", "the link, or the place it happened, such as \"handed out at the Saturday market\""),
    seen: f.text("seen", "what was there when you opened it, or what the owner told you"),
  };
  const by = f.date("by", move.expect.by);
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  if (NOT_OUT_YET_RE.test(`${live.where}\n${live.seen}`)) return fail("this reads as if it is not out yet. Save it once people can see it");
  if (daysBetween(live.on, today) < 0) return fail("on cannot be in the future; record it once it has happened");
  if (move.approved && daysBetween(move.approved.on, live.on) < 0) return fail(`on is before the owner's yes, ${move.approved.on}`);
  // Work that went out late gets a later result date, never a result on day one.
  if (daysBetween(live.on, by) < 1) return fail(`the result was due ${by}, which leaves no time to see one; add "by" with a later date`);
  return { ok: true, value: replace(growth, { ...move, state: "live", live, expect: { ...move.expect, by } }) };
};

/** The owner's minutes spent on moves that went out in the last seven days. */
export const minutesUsedThisWeek = (growth: Growth, today: string): number =>
  growth.moves.filter((m) => m.live && daysBetween(m.live.on, today) < 7).reduce((sum, m) => sum + m.minutes, 0);

export const dropMove = (growth: Growth, id: string | undefined, raw: unknown): Outcome<Growth> => {
  const move = id === undefined ? openMove(growth) : growth.moves.find((m) => m.id === id);
  if (!move) return fail(id === undefined ? "No open move to drop" : `No move called '${id}'`);
  if (move.state === "measured" || move.state === "dropped") return fail(`'${move.id}' is already ${move.state}`);
  const f = readFields(raw);
  const because = f.text("because", "why this is not worth finishing");
  if (f.problems.length > 0) return fail(f.problems.join("; "));
  return { ok: true, value: replace(growth, { ...move, state: "dropped", droppedBecause: because }) };
};
