// mktg growth: marketing/GROWTH.md, the page the owner reads. Written from
// growth.json on every save, so it is never edited by hand.

import type { Goal, Growth, Move } from "./types";
import { plainDate } from "./dates";
import { liveMoves, openMove } from "./moves";
import { nextStep } from "./next";
import type { NextStepName } from "./step";
import { STAGE_GUIDE } from "./stages";
import { countWord, paceOf, sumsOf } from "./sums";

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
  chosen: "message not agreed yet",
  agreed: "message agreed, being made",
  made: "made, waiting for your yes",
  approved: "approved, not out yet",
  live: "it is out, waiting for the result",
  measured: "finished",
  dropped: "dropped",
};

const sentence = (text: string): string => `${text[0]!.toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? "" : "."}`;

/** The page sits in marketing/, so a link to a file there leaves that part out. */
const link = (file: string): string => {
  const target = file.startsWith("marketing/") ? file.slice("marketing/".length) : `../${file}`;
  return `[${file.split("/").at(-1)}](${encodeURI(target)})`;
};

const moveLines = (move: Move, today: string): readonly string[] => [
  `### ${move.name}`,
  "",
  `**${sentence(STATE_WORDS[move.state])}**${move.live ? ` Since ${plainDate(move.live.on, today)}: ${sentence(move.live.where)}` : ""}`,
  "",
  ...(move.soFar ? [`- **So far:** ${sentence(move.soFar.note)} (${plainDate(move.soFar.on, today)})`] : []),
  `- **Why this one:** ${sentence(move.why)}`,
  ...(move.message ? [`- **For:** ${move.message.for}`, `- **It says:** ${move.message.say}`, `- **Proof:** ${move.message.proof}`] : []),
  `- **What we count:** ${move.expect.what}`,
  `- **It worked if:** that goes from ${move.expect.from} to ${move.expect.to} by ${plainDate(move.expect.by, today)}`,
  `- **We stop if:** ${move.stopIf}`,
  `- **It takes:** ${move.minutes} minutes of your time${move.cost > 0 ? ` and ${move.cost} in money` : ""}`,
  ...(move.files.length > 0 ? [`- **Files:** ${move.files.map(link).join(", ")}`] : []),
  ...(move.review ? [`- **Read by:** ${move.review.by}. ${sentence(move.review.found)}`] : []),
  ...(move.approved ? [`- **Your yes:** ${move.approved.by}, ${plainDate(move.approved.on, today)}`] : []),
  "",
];

/** Steps where the page's reader has something to answer. */
const REPLY: Partial<Record<NextStepName, string>> = {
  agree: "Tell your assistant yes, or what to change.",
  approve: "Open the files under \"Now\", then tell your assistant yes, or what to change.",
  publish: "Tell your assistant when it is out, and what you hear.",
  wait: "If you hear anything before then, tell your assistant.",
};

export const renderPage = (growth: Growth, today: string): string => {
  const { goal, focus } = growth;
  const next = nextStep(growth, today);
  const lines: string[] = [];
  if (!goal) {
    lines.push("# Growth", "", next.say, "");
  } else {
    const pace = paceOf(growth, today)!;
    lines.push(`# ${goal.outcome}`, "", `\`${progressBar(progressOf(goal, pace.now))}\` ${pace.now} of ${goal.target} ${goal.metric}`, "", "## Next", "", next.say, "", ...(REPLY[next.step] ? [REPLY[next.step]!, ""] : []));
    const sums = sumsOf(growth, today);
    if (sums.length > 0) lines.push("## Where things stand", "", ...sums.map((s) => `- ${s}`), "");
    if (focus) lines.push("## What is holding growth back", "", `**${STAGE_GUIDE[focus.stage].label}.** ${focus.why}`, "");
  }
  const open = openMove(growth);
  const current = [...(open ? [open] : []), ...liveMoves(growth)];
  if (current.length > 0) lines.push("## Now", "", ...current.flatMap((m) => moveLines(m, today)));
  const done = growth.moves.filter((m) => m.state === "measured" || m.state === "dropped");
  if (done.length > 0) {
    lines.push("## Tried so far", "", "| Move | Result | How sure | What we learned |", "| --- | --- | --- | --- |");
    for (const m of [...done].reverse()) {
      const { result } = m;
      lines.push(result
        ? `| ${cell(m.name)} | ${result.verdict}: ${cell(result.got)}, aimed for ${m.expect.to}${result.endedEarly ? `. Ended early: ${cell(result.endedEarly)}` : ""} | ${result.strength}, from ${result.count} | ${cell(result.learned)} |`
        : `| ${cell(m.name)} | dropped | | ${cell(m.droppedBecause)} |`);
    }
    lines.push("");
  }
  if (growth.business) {
    const { hoursPerWeek, monthlyBudget, limits } = growth.business;
    lines.push("## What you told us", "", `- **Time and money:** ${hoursPerWeek} hours a week, ${monthlyBudget > 0 ? `${monthlyBudget} a month` : "no budget"}`, `- **Customers today:** ${growth.business.customers}`, `- **Never say or do:** ${limits ?? "nothing named yet"}`, "");
  }
  if (growth.readings.length > 0) {
    const head = [goal?.metric ?? "Goal", ...(["reach", "act", "buy"] as const).map((stage) => countWord(stage, growth))].map((w) => cell(w[0]!.toUpperCase() + w.slice(1))).join(" | ");
    lines.push("## Numbers", "", `| Date | ${head} | Left | Over | Source |`, "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |");
    for (const r of [...growth.readings].reverse().slice(0, 12)) {
      lines.push(`| ${plainDate(r.on, today)} | ${cell(r.now)} | ${cell(r.reach)} | ${cell(r.act)} | ${cell(r.buy)} | ${cell(r.left)} | ${r.days} days | ${cell(r.source)} |`);
    }
    lines.push("");
  }
  lines.push("---", "", `Updated ${plainDate(today, today)}. To change anything here, ask your assistant. Edits to this file are overwritten.`, "");
  return lines.join("\n");
};
