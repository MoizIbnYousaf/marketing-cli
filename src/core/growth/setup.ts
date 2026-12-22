// mktg growth: the three things known before any work is chosen: the goal, the
// numbers, and the one stage that holds growth back.

import type { Business, Growth, Outcome, Reading, Stage } from "./types";
import { STAGES } from "./types";
import { daysBetween } from "./dates";
import { readFields } from "./fields";
import { latestReading, paceOf } from "./sums";

const fail = (problems: readonly string[]): { ok: false; message: string } => ({ ok: false, message: problems.join("; ") });

const NO_LIMITS_RE = /^(?:none|no limits?|nothing)\.?$/i;

const joined = (kept: readonly string[], added: readonly string[]): readonly string[] =>
  [...new Map([...kept, ...added].map((word) => [word.toLowerCase(), word])).values()];

/** A goal still running is the owner's. Replacing it takes their yes and leaves a trace. */
const isRunning = (growth: Growth, today: string): boolean => {
  const pace = paceOf(growth, today);
  return pace !== null && !pace.reached && pace.daysLeft >= 0;
};

export const setGoal = (growth: Growth, raw: unknown, today: string): Outcome<Growth> => {
  const f = readFields(raw);
  const old = growth.business;
  const goal = {
    outcome: f.text("outcome", "the result in one line, such as \"40 paying members by June 30\""),
    metric: f.text("metric", "what the number counts, such as \"paying members\""),
    start: f.number("start", "where that number is today"),
    target: f.number("target", "where it should be"),
    by: f.date("by"),
    setOn: today,
  };
  const words: Partial<Record<Stage, string>> = { ...old?.words };
  if (f.has("words")) {
    const w = f.object("words", "the owner's words for each stage");
    for (const stage of STAGES) {
      const word = w.optionalText(stage);
      if (word) words[stage] = word;
    }
  }
  const limits = f.optionalText("limits");
  const business: Business = {
    customers: f.text("customers", "who buys today, where they came from, and what the last few did just before"),
    hoursPerWeek: f.known("hoursPerWeek", "hours the owner can give each week"),
    monthlyBudget: f.known("monthlyBudget", "money available each month, 0 when there is none"),
    currency: f.optionalText("currency") ?? old?.currency ?? "",
    // Left out means unchanged. A limit goes away only when somebody says so.
    limits: limits === null ? old?.limits ?? null : NO_LIMITS_RE.test(limits) ? null : limits,
    neverSay: joined(old?.neverSay ?? [], f.optionalList("neverSay")),
    words,
  };
  const replaces = growth.goal && isRunning(growth, today) ? growth.goal : null;
  const agreedBy = replaces && f.has("agreedBy") ? f.person("agreedBy", "the person who said yes to the change") : null;
  const problems = [...f.problems];
  if (problems.length === 0 && replaces && !agreedBy) problems.push(`the goal is already "${replaces.outcome}". Changing it takes the owner's yes: ask them, then add "agreedBy" with their name`);
  if (problems.length === 0 && goal.target === goal.start) problems.push("target must differ from start");
  if (problems.length === 0 && daysBetween(today, goal.by) < 7) problems.push("by must be at least a week away");
  if (problems.length > 0) return fail(problems);
  const goalChanges = replaces && agreedBy ? [...growth.goalChanges, { on: today, by: agreedBy, was: replaces.outcome }] : growth.goalChanges;
  return { ok: true, value: { ...growth, saidGoal: null, goal, goalChanges, business, focus: null } };
};

/** Words and names the owner rules out later, usually while reading a draft. */
export const avoidWords = (growth: Growth, raw: unknown): Outcome<Growth> => {
  if (!growth.business) return { ok: false, message: "Set the goal first", notNow: true };
  const f = readFields(raw);
  const words = f.list("words", "each word or name on its own, such as [\"seamless\"]");
  if (f.problems.length > 0) return fail(f.problems);
  return { ok: true, value: { ...growth, business: { ...growth.business, neverSay: joined(growth.business.neverSay, words) } } };
};

export const addReading = (growth: Growth, raw: unknown, today: string): Outcome<Growth> => {
  if (!growth.goal) return { ok: false, message: "Set the goal first", notNow: true };
  const f = readFields(raw);
  const reading: Reading = {
    on: f.date("on", today),
    metric: growth.goal.metric,
    days: f.number("days", "how many days the counts cover, usually 30", { min: 1 }),
    now: f.known("now", `${growth.goal.metric} today`),
    reach: f.known("reach", "how many people found the business"),
    act: f.known("act", "how many took the first step"),
    buy: f.known("buy", "how many new customers paid in those days, not all of them"),
    left: f.known("left", "how many customers left"),
    source: f.text("source", "where the numbers come from, such as \"Plausible and Stripe\" or \"the owner's count\""),
  };
  const problems = [...f.problems];
  if (daysBetween(reading.on, today) < 0) problems.push("on cannot be in the future");
  const last = growth.readings.at(-1);
  if (last && daysBetween(last.on, reading.on) < 0) problems.push(`on is before the last reading (${last.on})`);
  if (problems.length > 0) return fail(problems);
  // A second reading on the same day corrects the first.
  const kept = growth.readings.filter((r) => r.on !== reading.on);
  return { ok: true, value: { ...growth, readings: [...kept, reading] } };
};

export const setFocus = (growth: Growth, raw: unknown, today: string): Outcome<Growth> => {
  if (!latestReading(growth)) return { ok: false, message: "Record the numbers first", notNow: true };
  const f = readFields(raw);
  const focus = {
    stage: f.choice("stage", STAGES),
    why: f.text("why", "the counts that point to this stage"),
    on: today,
  };
  return f.problems.length > 0 ? fail(f.problems) : { ok: true, value: { ...growth, focus } };
};
