// mktg growth: the arithmetic behind "what is holding us back". It reports what
// the counts say and marks the ones too small to judge. It never compares with
// an outside benchmark, because we have no source for one.

import type { Growth, Reading, Stage } from "./types";
import { daysBetween, plainDate } from "./dates";
import { wordFor } from "./stages";
import { withCommas } from "./wording";

/** Below this many, a rate can swing on one or two people. */
export const ENOUGH_TO_JUDGE = 20;

/** Readings taken for the current goal, oldest first. */
const readingsForGoal = (growth: Growth): readonly Reading[] =>
  growth.readings.filter((r) => r.metric === growth.goal?.metric);

export const latestReading = (growth: Growth): Reading | null => readingsForGoal(growth).at(-1) ?? null;

export type Pace = {
  readonly now: number;
  /** The day `now` was counted. */
  readonly countedOn: string;
  readonly target: number;
  readonly remaining: number;
  readonly daysLeft: number;
  readonly neededPerWeek: number | null;
  readonly soFarPerWeek: number | null;
  readonly reached: boolean;
};

export const round = (n: number): number => Math.round(n * 10) / 10;

export const isReached = (start: number, target: number, now: number): boolean =>
  target >= start ? now >= target : now <= target;

export const paceOf = (growth: Growth, today: string): Pace | null => {
  const { goal } = growth;
  if (!goal) return null;
  const known = readingsForGoal(growth).filter((r): r is Reading & { now: number } => r.now !== null);
  const now = known.at(-1)?.now ?? goal.start;
  const daysLeft = daysBetween(today, goal.by);
  const measuredDays = known.length > 0 ? daysBetween(goal.setOn, known.at(-1)!.on) : 0;
  return {
    now,
    countedOn: known.at(-1)?.on ?? goal.setOn,
    target: goal.target,
    remaining: round(goal.target - now),
    daysLeft,
    neededPerWeek: daysLeft > 0 ? round((goal.target - now) / (daysLeft / 7)) : null,
    soFarPerWeek: measuredDays >= 7 ? round((now - goal.start) / (measuredDays / 7)) : null,
    reached: isReached(goal.start, goal.target, now),
  };
};

const step = (from: number | null, to: number | null, fromWord: string, toWord: string): string | null => {
  if (from === null || to === null) return null;
  const line = `${withCommas(from)} ${fromWord} led to ${withCommas(to)} ${toWord}`;
  if (from === 0) return `${line}.`;
  if (to > from) return `${withCommas(from)} ${fromWord} and ${withCommas(to)} ${toWord}. There are more of the second, so they do not count the same people and give no rate.`;
  if (to < ENOUGH_TO_JUDGE) return `${line}. That is too few to judge the rate.`;
  return `${line}: about ${round((to / from) * 100)} in 100.`;
};

/** The owner's word for a stage. "Paying cafes" in a 30-day count means new ones, never all of them. */
export const countWord = (stage: Stage, { goal, business }: Growth): string => {
  const word = wordFor(stage, business);
  return stage === "buy" && word === goal?.metric ? `new ${word}` : word;
};

/** "about 1 more a week", or "about 1 more every 3 weeks" when it is slower than that. */
const inPlainPace = (perWeek: number, more: string): string => {
  const size = Math.abs(perWeek);
  if (size === 0) return `no ${more}`;
  if (size >= 0.75) return `about ${Math.round(size)} ${more} a week`;
  return `about 1 ${more} every ${Math.round(1 / size)} weeks`;
};

/** Counted this week and not contradicted since. Older numbers are given with their date. */
export const isFresh = (growth: Growth, pace: Pace, today: string): boolean =>
  daysBetween(pace.countedOn, today) < 7 && (latestReading(growth)?.on ?? pace.countedOn) === pace.countedOn;

const lastWord = (text: string): string => text.toLowerCase().split(/\s+/).at(-1)!;

/** Where the last reading leads if nothing changes. Only when the goal counts the customers in it. */
const projection = (growth: Growth, reading: Reading, pace: Pace, today: string): string | null => {
  const goal = growth.goal!;
  if (reading.buy === null || goal.target < goal.start || lastWord(wordFor("buy", growth.business)) !== lastWord(goal.metric)) return null;
  const gained = reading.buy - (reading.left ?? 0);
  const expected = Math.round(pace.now + (gained / reading.days) * pace.daysLeft);
  if (expected >= goal.target) return null;
  return `In those ${reading.days} days the number changed by ${gained}. At that pace it is about ${withCommas(Math.max(0, expected))} by ${plainDate(goal.by, today)}, not ${withCommas(goal.target)}, so small fixes alone will not get there.`;
};

/** Plain sentences an agent can say to the owner as they are. */
export const sumsOf = (growth: Growth, today: string): readonly string[] => {
  const reading = latestReading(growth);
  const pace = paceOf(growth, today);
  const { goal } = growth;
  const lines: string[] = [];
  if (reading) {
    const [reach, act, buy] = (["reach", "act", "buy"] as const).map((stage) => countWord(stage, growth)) as [string, string, string];
    const first = step(reading.reach, reading.act, reach, act);
    const second = step(reading.act, reading.buy, act, buy);
    if (first) lines.push(`In ${reading.days} days, ${first}`);
    if (second) lines.push(`${second}`);
    if (reading.left !== null) lines.push(`${reading.left} ${reading.left === 1 ? "customer" : "customers"} left in ${reading.days} days.`);
    const unknown = (["reach", "act", "buy", "left"] as const).filter((key) => reading[key] === null);
    if (unknown.length > 0) {
      const names = unknown.map((key) => (key === "left" ? "customers who left" : countWord(key, growth)));
      lines.push(`Not counted in those ${reading.days} days: ${names.join(", ")}.`);
    }
  }
  if (goal && pace && !pace.reached && pace.neededPerWeek !== null) {
    const more = goal.target > goal.start ? "more" : "fewer";
    const rising = (pace.soFarPerWeek ?? 0) >= 0;
    const soFar = pace.soFarPerWeek === null ? "" : ` So far it has been ${inPlainPace(pace.soFarPerWeek, rising ? "more" : "fewer")}.`;
    const when = isFresh(growth, pace, today) ? "now" : `on ${plainDate(pace.countedOn, today)}, the last time it was counted`;
    lines.push(`${withCommas(pace.now)} ${goal.metric} ${when}, and the goal is ${withCommas(goal.target)} by ${plainDate(goal.by, today)}. That needs ${inPlainPace(pace.neededPerWeek, more)}.${soFar}`);
    const ahead = reading ? projection(growth, reading, pace, today) : null;
    if (ahead) lines.push(ahead);
  }
  return lines;
};
