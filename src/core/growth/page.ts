// mktg growth: marketing/GROWTH.md, the page the owner reads. Written from
// growth.json on every save, so it is never edited by hand.

import type { Business, Goal, Growth, Move } from "./types";
import { plainDate } from "./dates";
import { liveMoves, openMove } from "./moves";
import { nextStep } from "./next";
import type { NextStepName } from "./step";
import { STAGE_GUIDE } from "./stages";
import { countWord, isFresh, paceOf, sumsOf } from "./sums";
import { asSentence, capitalised } from "./wording";

const BAR_CELLS = 20;

/**
 * How much of the bar to fill, from 0 to 1. A number that should grow counts
 * from zero, so "14 of 30" looks like 14 of 30. One that should fall counts
 * from where it started.
 */
export const progressOf = ({ start, target }: Pick<Goal, "start" | "target">, now: number): number => {
  const share = target > start && target > 0 ? now / target : (now - start) / (target - start);
  return Math.min(1, Math.max(0, share));
};

export const progressBar = (share: number): string => {
  const filled = Math.round(share * BAR_CELLS);
  return "█".repeat(filled) + "░".repeat(BAR_CELLS - filled);
};

const cell = (value: string | number | null): string => (value === null ? "not known" : String(value).replace(/\|/g, "/"));

const STATE_WORDS: Readonly<Record<Move["state"], string>> = {
  chosen: "proposed, waiting for your yes",
  agreed: "message agreed, being made",
  made: "made, waiting for your yes",
  approved: "approved, not out yet",
  live: "it is out, waiting for the result",
  measured: "finished",
  dropped: "dropped",
};

/** The page sits in marketing/, so a link to a file there leaves that part out. */
const link = (file: string): string => {
  const target = file.startsWith("marketing/") ? file.slice("marketing/".length) : `../${file}`;
  return `[${file.split("/").at(-1)}](${encodeURI(target)})`;
};

/** "12 from 450", or "12" when nobody counted the tries. */
const outOf = (n: number | null, tries: number | null): string => (tries === null || n === null ? cell(n) : `${n} from ${tries}`);

const moveLines = (move: Move, currency: string, today: string): readonly string[] => [
  `### ${move.name}`,
  "",
  `**${capitalised(STATE_WORDS[move.state])}**${move.live ? ` Since ${plainDate(move.live.on, today)}: ${capitalised(move.live.where)} Seen there: ${capitalised(move.live.seen)}` : ""}`,
  "",
  ...(move.soFar ? [`- **So far:** ${capitalised(move.soFar.note)} (${plainDate(move.soFar.on, today)})`] : []),
  `- **Why this one:** ${capitalised(move.why)}`,
  `- **For:** ${move.message.for}`,
  `- **It says:** ${move.message.say}`,
  `- **Proof:** ${move.message.proof}`,
  `- **What we count:** ${move.expect.what}`,
  `- **It worked if:** that goes from ${outOf(move.expect.from, move.expect.outOf)} to ${move.expect.to} by ${plainDate(move.expect.by, today)}`,
  `- **We stop if:** ${move.stopIf}`,
  `- **It takes:** ${move.minutes} minutes of your time${move.cost > 0 ? ` and ${currency}${move.cost}` : ""}`,
  ...(move.files.length > 0 ? [`- **Files:** ${move.files.map(link).join(", ")}`] : []),
  ...(move.review ? [`- **Read by:** ${move.review.by}. ${capitalised(move.review.found)}`] : []),
  ...(move.approved ? [`- **Your yes:** ${move.approved.by}, ${plainDate(move.approved.on, today)}`] : []),
  "",
];

/** Steps where the page's reader has something to answer. */
const REPLY: Partial<Record<NextStepName, string>> = {
  agree: "What it says is under \"Now\". Tell your assistant yes, or what to change.",
  approve: "Open the files under \"Now\", then tell your assistant yes, or what to change.",
  publish: "Tell your assistant when it is out, and what you hear.",
  wait: "If you hear anything before then, tell your assistant.",
};

const toldUs = ({ hoursPerWeek, monthlyBudget, currency, customers, limits, neverSay }: Business): readonly string[] => [
  "## What you told us",
  "",
  `- **Time:** ${hoursPerWeek === null ? "not said yet" : `${hoursPerWeek} hours a week`}`,
  `- **Money:** ${monthlyBudget === null ? "not said yet" : monthlyBudget > 0 ? `${currency}${monthlyBudget} a month` : "none"}`,
  `- **Customers today:** ${customers}`,
  `- **Limits:** ${limits ?? "none named yet"}`,
  ...(neverSay.length > 0 ? [`- **Words we never use:** ${neverSay.join(", ")}`] : []),
];

export const renderPage = (growth: Growth, today: string): string => {
  const { goal, focus } = growth;
  const next = nextStep(growth, today);
  const lines: string[] = [];
  if (!goal) {
    lines.push("# Growth", "", next.say, "");
  } else {
    const pace = paceOf(growth, today)!;
    lines.push(`# ${goal.outcome}`, "", `\`${progressBar(progressOf(goal, pace.now))}\` ${pace.now} of ${goal.target} ${goal.metric}${isFresh(growth, pace, today) ? "" : `, counted ${plainDate(pace.countedOn, today)}`}`, "", "## Next", "", next.say, "", ...(REPLY[next.step] ? [REPLY[next.step]!, ""] : []));
    const sums = sumsOf(growth, today);
    if (sums.length > 0) lines.push("## Where things stand", "", ...sums.map((s) => `- ${s}`), "");
    if (focus) lines.push("## What is holding growth back", "", `**${STAGE_GUIDE[focus.stage].label}.** ${focus.why}`, "");
  }
  for (const change of growth.goalChanges) lines.push(`The goal changed on ${plainDate(change.on, today)}, with ${change.by}'s yes. It was: ${asSentence(change.was)}`, "");
  const open = openMove(growth);
  const current = [...(open ? [open] : []), ...liveMoves(growth)];
  if (current.length > 0) lines.push("## Now", "", ...current.flatMap((m) => moveLines(m, growth.business?.currency ?? "", today)));
  const done = growth.moves.filter((m) => m.state === "measured" || m.state === "dropped");
  if (done.length > 0) {
    lines.push("## Tried so far", "", "| Move | Before | After | Result | What we learned |", "| --- | ---: | ---: | --- | --- |");
    for (const m of [...done].reverse()) {
      const { result } = m;
      lines.push(result
        ? `| ${cell(m.name)} | ${outOf(m.expect.from, m.expect.outOf)} | ${outOf(result.got, result.count)}, aimed for ${m.expect.to} | ${capitalised(result.verdict)} ${capitalised(result.strength)}${result.endedEarly ? ` Ended early: ${cell(capitalised(result.endedEarly))}` : ""} | ${cell(result.learned)} |`
        : `| ${cell(m.name)} | | | Dropped. | ${cell(m.droppedBecause)} |`);
    }
    lines.push("");
  }
  if (growth.business) lines.push(...toldUs(growth.business), "");
  if (growth.readings.length > 0) {
    const head = [goal?.metric ?? "Goal", ...(["reach", "act", "buy"] as const).map((stage) => countWord(stage, growth))].map((w) => cell(w[0]!.toUpperCase() + w.slice(1))).join(" | ");
    lines.push("## Numbers", "", `| Date | ${head} | Left | Over | Source |`, "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |");
    for (const r of [...growth.readings].reverse().slice(0, 12)) {
      lines.push(`| ${plainDate(r.on, today)} | ${cell(r.now)} | ${cell(r.reach)} | ${cell(r.act)} | ${cell(r.buy)} | ${cell(r.left)} | ${r.days} days | ${cell(r.source)} |`);
    }
    lines.push("");
  }
  lines.push("---", "", `${growth.savedOn ? `Last step saved ${plainDate(growth.savedOn, today)}. ` : ""}To change anything here, ask your assistant. Edits to this file are overwritten.`, "");
  return lines.join("\n");
};
