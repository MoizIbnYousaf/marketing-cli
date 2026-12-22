// mktg growth: marketing/GROWTH.md, the page the owner reads. Written from
// growth.json on every save, so it is never edited by hand.

import type { Goal, Growth, Move } from "./types";
import { plainDate } from "./dates";
import { liveMoves, openMove } from "./moves";
import { nextStep } from "./next";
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
  live: "out, waiting for the result",
  measured: "finished",
  dropped: "dropped",
};

const moveLines = (move: Move, today: string): readonly string[] => [
  `### ${move.name}`,
  "",
  `${STATE_WORDS[move.state][0]!.toUpperCase()}${STATE_WORDS[move.state].slice(1)}. ${move.why}`,
  "",
  ...(move.message ? [`- **For:** ${move.message.for}`, `- **It says:** ${move.message.say}`, `- **Proof:** ${move.message.proof}`] : []),
  `- **It worked if:** ${move.expect.what} goes from ${move.expect.from} to ${move.expect.to} by ${plainDate(move.expect.by, today)}`,
  `- **Stop if:** ${move.stopIf}`,
  ...(move.files.length > 0 ? [`- **Files:** ${move.files.map((f) => `\`${f}\``).join(", ")}`] : []),
  ...(move.approved ? [`- **Approved by:** ${move.approved.by}, ${plainDate(move.approved.on, today)}`] : []),
  ...(move.live ? [`- **Out since:** ${plainDate(move.live.on, today)}, ${move.live.where}`] : []),
  "",
];

export const renderPage = (growth: Growth, today: string): string => {
  const { goal, focus } = growth;
  const next = nextStep(growth, today);
  const lines: string[] = [];
  if (!goal) {
    lines.push("# Growth", "", next.say, "");
  } else {
    const pace = paceOf(growth, today)!;
    lines.push(`# ${goal.outcome}`, "", `\`${progressBar(progressOf(goal, pace.now))}\` ${pace.now} of ${goal.target} ${goal.metric}`, "", "## Next", "", next.say, "");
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
        ? `| ${cell(m.name)} | ${result.verdict}: ${cell(result.got)}, aimed for ${m.expect.to} | ${result.strength}, from ${result.count} | ${cell(result.learned)} |`
        : `| ${cell(m.name)} | dropped | | ${cell(m.droppedBecause)} |`);
    }
    lines.push("");
  }
  if (growth.readings.length > 0) {
    const head = [goal?.metric ?? "Goal", ...(["reach", "act", "buy"] as const).map((stage) => countWord(stage, growth))].map((w) => cell(w[0]!.toUpperCase() + w.slice(1))).join(" | ");
    lines.push("## Numbers", "", `| Date | ${head} | Left | Over | Source |`, "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |");
    for (const r of [...growth.readings].reverse().slice(0, 12)) {
      lines.push(`| ${plainDate(r.on, today)} | ${cell(r.now)} | ${cell(r.reach)} | ${cell(r.act)} | ${cell(r.buy)} | ${cell(r.left)} | ${r.days} days | ${cell(r.source)} |`);
    }
    lines.push("");
  }
  lines.push("---", "", `Written by \`mktg grow\` on ${today}. Change it with \`mktg grow\`, not by hand.`, "");
  return lines.join("\n");
};
