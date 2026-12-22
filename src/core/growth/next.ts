// mktg growth: the one next step, worked out from marketing/growth.json.
// Pure: same file and same day always give the same answer.

import type { Growth, Move } from "./types";
import { asSentence } from "./wording";
import { addDays, daysBetween, plainDate } from "./dates";
import { commandFor } from "./inputs";
import { measureStep, openStep } from "./move-steps";
import { liveMoves, minutesUsedThisWeek, openMove } from "./moves";
import { isDue, shareText } from "./results";
import { STAGE_GUIDE, skillsForStage } from "./stages";
import { latestReading, paceOf, sumsOf } from "./sums";
import type { NextStep } from "./step";

/** Numbers older than this are read again before anything new is chosen. */
export const READ_NUMBERS_EVERY_DAYS = 7;
/** More than this many results pending, and nobody can tell what worked. */
export const MAX_LIVE = 2;

const goalStep = (growth: Growth, why: string | null): NextStep => ({
  step: "goal",
  who: "agent",
  say: why ?? "First I need to know what growing means for you: one number, and a date.",
  do: [
    "Read the project first: README, home page, pricing, docs, and any analytics you can open. Note what you already know.",
    ...(growth.saidGoal ? [`They already said the goal is "${growth.saidGoal}". Ask only for the number or date that is missing.`] : []),
    "Ask the owner only what you could not find, all in one message.",
    "Save their answers. Never fill a gap with a guess.",
  ],
  ask: [
    "What result do you want, as one number, and by what date?",
    "How many customers do you have today, where did they come from, and what did the last few do just before they bought?",
    "In the last 30 days, how many people found you, took the first step, paid, and left? \"I don't know\" is fine.",
    "How many hours a week can you give this, and how much money a month?",
    "Is there anything I must not say or do?",
  ],
  skills: ["mktg-setup"],
  command: commandFor("goal"),
});

const numbersStep = (growth: Growth, today: string): NextStep => {
  const last = latestReading(growth);
  return {
    step: "numbers",
    who: "agent",
    say: last
      ? `The numbers are ${daysBetween(last.on, today)} days old. I'll read them again before choosing anything new.`
      : "Next I'll write down where you are today, so we can tell later what changed.",
    do: [
      "Read the numbers from the tools you can open. Ask the owner for the rest.",
      "Use the same source and the same number of days each time.",
      "Write null for anything nobody knows. Never estimate.",
    ],
    ...(last ? { sums: sumsOf(growth, today) } : {}),
    command: commandFor("numbers"),
  };
};

const focusStep = (growth: Growth, today: string): NextStep => ({
  step: "focus",
  who: "agent",
  say: "Next I'll work out the one thing holding growth back.",
  do: [
    "Read the sums. Find the first stage that is broken, starting from the end: staying, paying, the first step, being found.",
    "When the counts are too small to judge a rate, the problem is usually being found. Look at where the last customers came from. If nobody knows, say so and go on; do not ask a second time.",
    "Choose one stage. Tell the owner which, with the counts that point to it.",
  ],
  sums: sumsOf(growth, today),
  stages: (["stay", "buy", "act", "reach"] as const).map((stage) => ({ stage, sign: STAGE_GUIDE[stage].sign })),
  command: commandFor("focus"),
});

/** "Rewrite the home page" is out, and its result is due January 20. */
const outNow = (move: Move, today: string): string => {
  const share = move.soFar ? shareText(move, move.soFar.got, move.soFar.count) : null;
  const news = move.soFar ? ` So far: ${asSentence(move.soFar.note)}${share ? ` That is ${share}.` : ""}` : "";
  return `"${move.name}" is out, and its result is due ${plainDate(move.expect.by, today)}.${news}`;
};

const newsLine = (id: string): string => `When the owner has news about what is out, save it: ${commandFor("progress", id)}`;

const moveStep = (growth: Growth, today: string): NextStep => {
  const { focus, business } = growth;
  const { customers, currency, hoursPerWeek, monthlyBudget } = business!;
  const stage = focus!.stage;
  const live = liveMoves(growth);
  const left = hoursLeft(growth, today);
  const time = left === null ? "the time they have (nobody has said how much, so ask)" : left < hoursPerWeek! ? `the ${left} hours left this week` : `${left} hours a week`;
  const money = monthlyBudget === null ? "no money until they say what may be spent" : monthlyBudget > 0 ? `a budget of ${currency}${monthlyBudget} a month` : "no budget";
  return {
    step: "move",
    who: "agent",
    say: live.length > 0
      ? `${live.map((m) => outNow(m, today)).join(" ")} There is time for one more, so next I'll pick one that brings people from somewhere else.`
      : `${STAGE_GUIDE[stage].label} is what holds growth back. Next I'll pick one move to fix it.`,
    do: [
      ...live.map((m) => newsLine(m.id)),
      ...(growth.moves.some((m) => m.result) ? ["Read what was already tried in marketing/GROWTH.md, and brand/learnings.md. Do not repeat a move that fell short without changing it."] : []),
      ...(live.length > 0 ? ["Count something only the new move can change, so you can tell the two apart."] : []),
      `Think of three moves that fit ${time} and ${money}. Doing it by hand counts: introductions, visits, calls.`,
      `Let one of the three use what is known about the people who already bought: ${asSentence(customers)}`,
      "When the sums say the goal is far off its pace, tell the owner, and prefer a move big enough to matter.",
      "Recommend the one most likely to change the number soonest. Say in one line why the other two lost, and save that with it.",
      "Look for the strongest reason it would fail. If the move costs money or takes more than a week of the owner's hours, have mktg-strategy-reviewer or a new agent argue against it first.",
      "Set the number that means it worked, the date, and what would make you stop. Write the three lines of its message, so the owner has something to say yes to.",
    ],
    sums: sumsOf(growth, today),
    skills: skillsForStage(stage, business),
    command: commandFor("move"),
  };
};

const waitStep = (growth: Growth, today: string, reason: string, blockedStage = false): NextStep => {
  const live = liveMoves(growth);
  // The next result, or a week after the last move went out: whichever is sooner.
  const dates = [
    ...live.map((m) => m.expect.by),
    ...growth.moves.flatMap((m) => (m.live && daysBetween(m.live.on, today) < 7 ? [addDays(m.live.on, 7)] : [])),
  ];
  const until = dates.reduce((a, b) => (daysBetween(a, b) < 0 ? b : a));
  return {
    step: "wait",
    who: "agent",
    until,
    say: [
      ...live.map((m) => outNow(m, today)),
      reason,
      `Nothing new needs starting until ${plainDate(until, today)}.${live.length > 0 ? " Tell me as soon as you hear anything." : ""}`,
    ].join(" "),
    do: [
      "Do not start another move now.",
      ...(live.length > 0 ? [
        "Answer replies and fix anything broken in what is already out.",
        "When the owner has news, save it with the command below. It is not a verdict; the result is judged on its date, or as soon as the target is reached.",
        ...(blockedStage ? ["If they have hours left and want to go on, work on a different stage: save a new focus with mktg grow focus."] : []),
      ] : []),
      "If the owner asks for one more thing anyway, make it.",
    ],
    ...(live.length > 0 ? { move: live[0]!.id } : {}),
    command: live.length > 0 ? commandFor("progress", live[0]!.id) : null,
  };
};

/** null when nobody has said how many hours there are. */
const hoursLeft = (growth: Growth, today: string): number | null => {
  const { hoursPerWeek } = growth.business!;
  return hoursPerWeek === null ? null : Math.max(0, Math.round((hoursPerWeek - minutesUsedThisWeek(growth, today) / 60) * 10) / 10);
};

export const nextStep = (growth: Growth, today: string): NextStep => {
  if (!growth.goal || !growth.business) return goalStep(growth, null);
  const due = liveMoves(growth).find((m) => isDue(m, today));
  if (due) return measureStep(due, today);
  const reading = latestReading(growth);
  if (!reading) return numbersStep(growth, today);
  const pace = paceOf(growth, today)!;
  if (pace.reached) return goalStep(growth, `You reached the goal: ${growth.goal.outcome}. What should the next one be?`);
  if (pace.daysLeft < 0) return goalStep(growth, `The date for "${growth.goal.outcome}" has passed, at ${pace.now} of ${pace.target}. Let's set the next goal from what we learned.`);
  const open = openMove(growth);
  if (open) return openStep(open, growth.business);
  if (daysBetween(reading.on, today) >= READ_NUMBERS_EVERY_DAYS) return numbersStep(growth, today);
  if (!growth.focus) return focusStep(growth, today);
  if (liveMoves(growth).length >= MAX_LIVE) return waitStep(growth, today, `${MAX_LIVE} moves are out and need time. A third would hide which one worked.`);
  // Everyone who arrives goes through the same page, trial or checkout. Two changes to it cannot be told apart.
  if (growth.focus.stage !== "reach" && liveMoves(growth).some((m) => m.stage === growth.focus!.stage)) {
    return waitStep(growth, today, "A second change to the same step would hide which one worked.", true);
  }
  const used = minutesUsedThisWeek(growth, today);
  if (used > 0 && hoursLeft(growth, today) === 0) return waitStep(growth, today, `This week's ${growth.business.hoursPerWeek} hours are used.`);
  return moveStep(growth, today);
};
