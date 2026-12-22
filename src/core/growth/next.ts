// mktg growth: the one next step, worked out from marketing/growth.json.
// Pure: same file and same day always give the same answer.

import type { Growth, Move, Stage } from "./types";
import { addDays, daysBetween, plainDate } from "./dates";
import { liveMoves, minutesUsedThisWeek, openMove } from "./moves";
import { STAGE_GUIDE, skillsForStage } from "./stages";
import { latestReading, paceOf, sumsOf } from "./sums";
import { INPUTS } from "./inputs";

export const NEXT_STEPS = ["goal", "numbers", "focus", "move", "agree", "make", "approve", "publish", "measure", "wait"] as const;
export type NextStepName = typeof NEXT_STEPS[number];

export type NextStep = {
  readonly step: NextStepName;
  /** Whose turn it is. "owner" means stop and wait for their answer. */
  readonly who: "agent" | "owner";
  /** One sentence the agent can say to the owner as it is. */
  readonly say: string;
  readonly do: readonly string[];
  readonly ask?: readonly string[];
  readonly sums?: readonly string[];
  readonly stages?: readonly { readonly stage: Stage; readonly sign: string }[];
  readonly skills?: readonly string[];
  readonly show?: readonly string[];
  readonly move?: string;
  /** The day to come back, when there is nothing to do until then. */
  readonly until?: string;
  /** Saves the answer and returns the step after this one. */
  readonly command: string | null;
};

/** Numbers older than this are read again before anything new is chosen. */
export const READ_NUMBERS_EVERY_DAYS = 7;
/** More than this many results pending, and nobody can tell what worked. */
export const MAX_LIVE = 2;

const command = (name: string, input: string): string => `mktg grow ${name} --input '${input}' --json`;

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
    "How many customers do you have today, and where did they come from?",
    "In the last 30 days, how many people found you, took the first step, paid, and left? \"I don't know\" is fine.",
    "How many hours a week can you give this, and how much money a month?",
    "Is there anything I must not say or do?",
  ],
  skills: ["mktg-setup"],
  command: command("goal", INPUTS.goal),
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
    command: command("numbers", INPUTS.numbers),
  };
};

const focusStep = (growth: Growth, today: string): NextStep => ({
  step: "focus",
  who: "agent",
  say: "Next I'll work out the one thing holding growth back.",
  do: [
    "Read the sums. Find the first stage that is broken, starting from the end: staying, paying, the first step, being found.",
    "When the counts are too small to judge a rate, the problem is usually being found. Ask what the last five customers did before they bought.",
    "Choose one stage. Tell the owner which, with the counts that point to it.",
  ],
  sums: sumsOf(growth, today),
  stages: (["stay", "buy", "act", "reach"] as const).map((stage) => ({ stage, sign: STAGE_GUIDE[stage].sign })),
  command: command("focus", INPUTS.focus),
});

const moveStep = (growth: Growth, today: string): NextStep => {
  const { focus, business } = growth;
  const stage = focus!.stage;
  const tried = growth.moves.filter((m) => m.result !== null);
  const left = hoursLeft(growth, today);
  return {
    step: "move",
    who: "agent",
    say: `${STAGE_GUIDE[stage].label} is what holds growth back. Next I'll pick one move to fix it.`,
    do: [
      ...(tried.length > 0 ? ["Read what was already tried in marketing/GROWTH.md, and brand/learnings.md. Do not repeat a move that fell short without changing it."] : []),
      ...(liveMoves(growth).length > 0 ? ["One move is already out. Count something different this time, so you can tell the two apart."] : []),
      `Think of three moves that fit ${left < business!.hoursPerWeek ? `the ${left} hours left this week` : `${business!.hoursPerWeek} hours a week`} and ${business!.monthlyBudget > 0 ? `a budget of ${business!.monthlyBudget} a month` : "no budget"}.`,
      "Doing it by hand counts: introductions, visits, calls. With few customers that is often the fastest way to learn.",
      "Recommend the one most likely to change the number soonest. Say in one line why the other two lost.",
      "Look for the strongest reason it would fail. If the move costs money or takes more than a week of the owner's hours, have mktg-strategy-reviewer or a new agent argue against it first.",
      "Set the number that means it worked, the date, and what would make you stop, before starting.",
    ],
    sums: sumsOf(growth, today),
    skills: skillsForStage(stage, business),
    command: command("move", INPUTS.move),
  };
};

const makeSteps = (move: Move, limits: string | null): readonly string[] => [
  ...(move.skill ? [`Load the skill: mktg run ${move.skill} --with-context --json. Its brief field holds the agreed message, the proof, the owner's limits and the lessons from earlier moves.`] : ["Write down exactly what will be said or done, so it can be checked."]),
  `Save the work in marketing/${move.id}/. Make only what this move needs.`,
  `Claim only what the agreed proof supports: ${move.message!.proof}.`,
  ...(limits ? [`The owner set this limit: ${limits}`] : []),
  "If a brand file the skill reads is still blank, fill in only the part this move needs, from facts you can point to.",
  "Have someone who did not write it read it: a new agent given only the file and the agreed message. Fix what they find.",
];

const openStep = (move: Move, limits: string | null): NextStep => {
  const { id, name, message } = move;
  if (move.state === "chosen") {
    return {
      step: "agree",
      who: "owner",
      move: id,
      say: `Before I make "${name}", let's agree what it says.`,
      do: [
        "Show the owner three lines: who it is for, the one thing it says, and what proves it.",
        `Add what it takes: ${move.minutes} minutes of their time${move.cost > 0 ? ` and ${move.cost} in money` : ""}. It worked if ${move.expect.what} goes from ${move.expect.from} to ${move.expect.to}. Then wait.`,
        "When there is no proof yet, say \"none yet\". The finished work may then not claim it.",
        "Save it only after they say yes.",
      ],
      command: command(`agree ${id}`, INPUTS.agree),
    };
  }
  if (move.state === "agreed") {
    return {
      step: "make",
      who: "agent",
      move: id,
      say: `The message is agreed: "${message!.say}" Now I'll make "${name}".`,
      do: makeSteps(move, limits),
      ...(move.skill ? { skills: [move.skill] } : {}),
      command: command(`made ${id}`, INPUTS.made),
    };
  }
  if (move.state === "made") {
    return {
      step: "approve",
      who: "owner",
      move: id,
      say: move.changed.length > 0
        ? `${move.changed.join(", ")} changed after you said yes to "${name}". Please read it again.`
        : `"${name}" is ready for you to read.`,
      do: [
        "Show the owner the exact final text and pictures, in full, and where they will go. Then wait.",
        "Save the yes only when they give it. If they want changes, edit the files and save made again. If they want it to say something else, save agree again.",
      ],
      show: move.files,
      command: command(`approve ${id}`, INPUTS.approve),
    };
  }
  return {
    step: "publish",
    who: "agent",
    move: id,
    say: `You approved "${name}". Next it goes out.`,
    do: [
      "Run mktg grow --json again right before you publish. It checks the files are still the ones the owner approved.",
      "Publish exactly what was approved: with mktg publish, the project's own deploy, or by the owner's own hand.",
      "Check it really arrived: open the link, or ask the owner what happened.",
      "Save the link or the place.",
    ],
    show: move.files,
    command: command(`live ${id}`, INPUTS.live),
  };
};

const measureStep = (move: Move): NextStep => ({
  step: "measure",
  who: "agent",
  move: move.id,
  say: `"${move.name}" has had its time. Did it work?`,
  do: [
    `Count ${move.expect.what} the same way as before. It was ${move.expect.from}; ${move.expect.to} means it worked.`,
    `You agreed to stop if: ${move.stopIf}`,
    "Say what you learned as an instruction the next piece of work can follow. A result resting on a handful of people is an early sign, not a rule.",
  ],
  command: command(`measure ${move.id}`, INPUTS.measure),
});

const waitStep = (growth: Growth, today: string, reason: string): NextStep => {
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
    say: `${reason} There is nothing to do until ${plainDate(until, today)}.`,
    do: [
      "Do not start another move now.",
      ...(live.length > 0 ? ["Answer replies and fix anything broken in what is already out."] : []),
      "If the owner asks for one more thing anyway, make it.",
    ],
    command: null,
  };
};

const hoursLeft = (growth: Growth, today: string): number => {
  const { hoursPerWeek } = growth.business!;
  return Math.max(0, Math.round((hoursPerWeek - minutesUsedThisWeek(growth, today) / 60) * 10) / 10);
};

export const nextStep = (growth: Growth, today: string): NextStep => {
  if (!growth.goal || !growth.business) return goalStep(growth, null);
  const due = liveMoves(growth).find((m) => daysBetween(m.expect.by, today) >= 0);
  if (due) return measureStep(due);
  const reading = latestReading(growth);
  if (!reading) return numbersStep(growth, today);
  const pace = paceOf(growth, today)!;
  if (pace.reached) return goalStep(growth, `You reached the goal: ${growth.goal.outcome}. What should the next one be?`);
  if (pace.daysLeft < 0) return goalStep(growth, `The date for "${growth.goal.outcome}" has passed, at ${pace.now} of ${pace.target}. Let's set the next goal from what we learned.`);
  const open = openMove(growth);
  if (open) return openStep(open, growth.business.limits);
  if (daysBetween(reading.on, today) >= READ_NUMBERS_EVERY_DAYS) return numbersStep(growth, today);
  if (!growth.focus) return focusStep(growth, today);
  if (liveMoves(growth).length >= MAX_LIVE) return waitStep(growth, today, `${MAX_LIVE} moves are out and need time. A third would hide which one worked.`);
  const used = minutesUsedThisWeek(growth, today);
  if (used > 0 && hoursLeft(growth, today) === 0) return waitStep(growth, today, `This week's ${growth.business.hoursPerWeek} hours are used.`);
  return moveStep(growth, today);
};
