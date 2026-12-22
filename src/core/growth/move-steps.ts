// mktg growth: the next step for one move, from agreeing what it says to
// reading what it did. Pure, like next.ts.

import { daysBetween, plainDate } from "./dates";
import { canReadCopy } from "../readable-text";
import { commandFor } from "./inputs";
import type { NextStep } from "./step";
import type { Move } from "./types";

const makeSteps = (move: Move, limits: string | null): readonly string[] => [
  ...(move.skill
    ? [`Load the skill: mktg run ${move.skill} --with-context --json. Its brief field holds the agreed message, the proof, the owner's limits and the lessons from earlier moves. Where the skill and the brief disagree, the brief wins.`]
    : ["Write down exactly what will be said or done, so it can be checked."]),
  `Save the work in marketing/${move.id}/. Make only what this move needs.`,
  `Claim only what the agreed proof supports: ${move.message!.proof}.`,
  ...(limits ? [`The owner set this limit: ${limits}`] : []),
  "If a brand file the skill reads is still blank, fill in only the part this move needs, from facts you can point to.",
  "Have someone who did not write it read it: a new agent given only the file, the agreed message, the proof and the limits. Fix what they find, and save who read it and what they found.",
];

const agreeStep = (move: Move, limits: string | null): NextStep => ({
  step: "agree",
  who: "owner",
  move: move.id,
  say: `Before I make "${move.name}", let's agree what it says.`,
  do: [
    "Show the owner three lines: who it is for, the one thing it says, and what proves it.",
    `Add what it takes: ${move.minutes} minutes of their time${move.cost > 0 ? ` and ${move.cost} in money` : ""}. It worked if "${move.expect.what}" goes from ${move.expect.from} to ${move.expect.to}. Then wait.`,
    "When there is no proof yet, say \"none yet\". The finished work may then not claim it.",
    ...(limits ? ["Check the three lines against their limits before you show them."] : []),
    "Save it only after they say yes.",
  ],
  ...(limits ? { limits } : {}),
  command: commandFor("agree", move.id),
});

const unread = (move: Move): string => move.files.filter((file) => !canReadCopy(file)).join(", ");

const approveStep = (move: Move, limits: string | null): NextStep => ({
  step: "approve",
  who: "owner",
  move: move.id,
  say: move.changed.length > 0
    ? `${move.changed.join(", ")} changed after you said yes to "${move.name}". Please read it again.`
    : `"${move.name}" is ready for you to read.`,
  do: [
    "Show the owner the exact final text and pictures, in full, and where they will go. Then wait.",
    ...(move.claims.length > 0 ? ["Put the claims beside the proof and say which ones it does not cover. The copy check cannot tell whether they are true."] : []),
    ...(unread(move) ? [`No copy check has read ${unread(move)}. Read the words in it against the proof yourself.`] : []),
    ...(limits ? ["Read every line against the owner's limits. Tell them it holds, or fix it first."] : []),
    "Save the yes only when they give it. If they want changes, edit the files and save made again. If they want it to say something else, save agree again.",
  ],
  show: move.files,
  ...(move.claims.length > 0 ? { claims: move.claims } : {}),
  proof: move.message!.proof,
  ...(limits ? { limits } : {}),
  command: commandFor("approve", move.id),
});

const publishStep = (move: Move): NextStep => {
  const byOwner = move.doneBy === "owner";
  return {
    step: "publish",
    who: move.doneBy,
    move: move.id,
    say: byOwner ? `"${move.name}" is ready, and it's your turn: tell me when it is done.` : `You approved "${move.name}". Next it goes out.`,
    do: byOwner
      ? [
        "Give the owner the approved files, ready to use, and one line on what to do with them. Then wait.",
        "Tell them what to notice on the way: what people ask, and what makes them say yes or no.",
        "When it is done, save where and when. Then save what they heard with mktg grow progress.",
      ]
      : [
        "Run mktg grow --json again right before you publish. It checks the files are still the ones the owner approved.",
        "Publish exactly what was approved, with mktg publish or the project's own deploy.",
        "Check it really arrived: open the link.",
        "Save the link.",
      ],
    ...(byOwner ? { ask: ["Where and when did it go out?", "What have you heard so far?"] } : {}),
    show: move.files,
    command: commandFor("live", move.id),
  };
};

export const openStep = (move: Move, limits: string | null): NextStep => {
  if (move.state === "chosen") return agreeStep(move, limits);
  if (move.state === "made") return approveStep(move, limits);
  if (move.state === "approved") return publishStep(move);
  return {
    step: "make",
    who: "agent",
    move: move.id,
    say: `The message is agreed: "${move.message!.say}" Now I'll make "${move.name}".`,
    do: makeSteps(move, limits),
    ...(move.skill ? { skills: [move.skill] } : {}),
    ...(limits ? { limits } : {}),
    command: commandFor("made", move.id),
  };
};

export const measureStep = (move: Move, today: string): NextStep => {
  const early = daysBetween(today, move.expect.by) > 0;
  return {
    step: "measure",
    who: "agent",
    move: move.id,
    say: early ? `"${move.name}" already reached its number, before ${plainDate(move.expect.by, today)}. Let's write down what we learned.` : `"${move.name}" has had its time. Did it work?`,
    do: [
      `Count "${move.expect.what}" the same way as before. It was ${move.expect.from}; ${move.expect.to} means it worked.`,
      ...(move.soFar ? [`The last news, on ${plainDate(move.soFar.on, today)}: ${move.soFar.got ?? "no count"} from ${move.soFar.count}. ${move.soFar.note}`] : []),
      `You agreed to stop if: ${move.stopIf}`,
      "Say what you learned as an instruction the next piece of work can follow. A result resting on a handful of people is an early sign, not a rule.",
    ],
    command: commandFor("measure", move.id),
  };
};
