// mktg growth: news about a move that is out, and the verdict on its date.

import { daysBetween } from "./dates";
import { readFields } from "./fields";
import { ENOUGH_TO_JUDGE, isReached, round } from "./sums";
import type { Growth, Move, Outcome, Result } from "./types";

const COUNT_HINT = "how many tries that is from, such as visits, calls or people reached; null when nobody counted";

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const withMove = (growth: Growth, move: Move): Growth => ({ ...growth, moves: growth.moves.map((m) => (m.id === move.id ? move : m)) });

/** Shares of a crowd, before and now. null when either crowd was not counted. */
const sharesOf = (move: Move, got: number | null, count: number | null): { before: number; now: number } | null => {
  const { from, outOf } = move.expect;
  return outOf && count && got !== null ? { before: from / outOf, now: got / count } : null;
};

/** "2.2 in 100, against 1.1 before", or nothing when there is no share to give. */
export const shareText = (move: Move, got: number | null, count: number | null): string | null => {
  const shares = sharesOf(move, got, count);
  return shares ? `${round(shares.now * 100)} in 100, against ${round(shares.before * 100)} before` : null;
};

/** Counts swing on luck alone. A change is clear when it is at least twice the usual swing. */
const isClear = (move: Move, got: number, count: number | null): boolean => {
  if (count === null || count < ENOUGH_TO_JUDGE) return false;
  const { from, to, outOf } = move.expect;
  const base = isReached(from, to, got) ? from : to;
  if (!outOf) return Math.abs(got - base) >= 2 * Math.sqrt(got + base);
  const pooled = Math.min(1, (got + base) / (count + outOf));
  return Math.abs(got / count - base / outOf) >= 2 * Math.sqrt(pooled * (1 - pooled) * (1 / count + 1 / outOf));
};

/** More people through the door can reach a number that the move itself made worse. */
const shareGotWorse = (move: Move, got: number, count: number | null): boolean => {
  const shares = sharesOf(move, got, count);
  if (!shares) return false;
  return move.expect.to > move.expect.from ? shares.now < shares.before : shares.now > shares.before;
};

const verdictOf = (move: Move, got: number | null, count: number | null): Result["verdict"] => {
  if (got === null) return "not known";
  if (!isReached(move.expect.from, move.expect.to, got)) return "fell short";
  return shareGotWorse(move, got, count) ? "not known" : "worked";
};

const tooMany = (move: Move, got: number | null, count: number | null): string | null =>
  move.expect.outOf !== null && got !== null && count !== null && got > count
    ? `got is ${got} and count is ${count}; ${got} ${move.expect.what} cannot come from ${count} tries`
    : null;

export const noteProgress = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<Growth> => {
  const f = readFields(raw);
  const soFar = {
    on: today,
    got: f.known("got", `${move.expect.what} so far`),
    count: f.known("count", COUNT_HINT),
    note: f.text("note", "what has happened so far"),
  };
  const problem = tooMany(move, soFar.got, soFar.count);
  const problems = [...f.problems, ...(problem ? [problem] : [])];
  return problems.length > 0 ? fail(problems.join("; ")) : { ok: true, value: withMove(growth, { ...move, soFar }) };
};

/** Its date has come, or the number that means it worked is already in. */
export const isDue = (move: Move, today: string): boolean =>
  daysBetween(move.expect.by, today) >= 0 || (move.soFar !== null && verdictOf(move, move.soFar.got, move.soFar.count) === "worked");

export const measureMove = (growth: Growth, move: Move, raw: unknown, today: string): Outcome<{ growth: Growth; result: Result }> => {
  const f = readFields(raw);
  const got = f.known("got", `${move.expect.what}, counted the same way as before`);
  const count = f.known("count", COUNT_HINT);
  const verdict = verdictOf(move, got, count);
  const endedEarly = f.optionalText("endEarly");
  const result: Result = {
    on: today,
    got,
    count,
    source: f.text("source", "where the number comes from"),
    verdict,
    // Half the time gives half the picture, whatever the counts say.
    strength: got !== null && !endedEarly && isClear(move, got, count) ? "clear" : "early sign",
    share: shareText(move, got, count),
    learned: f.text("learned", "one instruction the next piece of work can follow"),
    then: f.choice("then", ["keep", "change", "stop"]),
    endedEarly,
  };
  const problem = tooMany(move, got, count);
  const problems = [...f.problems, ...(problem ? [problem] : [])];
  if (problems.length > 0) return fail(problems.join("; "));
  if (verdict !== "worked" && daysBetween(today, move.expect.by) > 0 && !endedEarly) {
    return fail(`the result is due ${move.expect.by}, so it is too early to judge it. Save the news with mktg grow progress ${move.id}, or add "endEarly" with the reason when it really is over (${move.stopIf})`);
  }
  // A result can move the bottleneck, so the focus is always chosen again.
  return { ok: true, value: { growth: { ...withMove(growth, { ...move, state: "measured", result }), focus: null }, result } };
};

/** What the saved line says about a verdict that needs explaining. */
export const verdictNote = (move: Move, result: Result): string =>
  result.verdict === "not known" && result.got !== null && isReached(move.expect.from, move.expect.to, result.got)
    ? `: the number was reached because more people came, not because of the move (${result.share})`
    : ` (${result.strength}${result.share ? `: ${result.share}` : ""})`;
