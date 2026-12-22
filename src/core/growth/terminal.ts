// mktg growth: what a person sees when they run `mktg grow` in a terminal.

import { bold, dim, green, yellow } from "../output";
import { plainDate } from "./dates";
import { liveMoves } from "./moves";
import { nextStep } from "./next";
import { progressBar, progressOf } from "./page";
import { STAGE_GUIDE } from "./stages";
import { isFresh, paceOf } from "./sums";
import type { Growth } from "./types";
import { ofTotal } from "./wording";

const MAX_WIDTH = 84;
const MIN_WIDTH = 32;

/** Some terminals report 0 columns; treat that as an ordinary 80. */
const textWidth = (columns: number | undefined): number =>
  Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, (columns || 80) - 4));

export const wrapText = (text: string, width: number): readonly string[] => {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  return line ? [...lines, line] : lines;
};

export const renderTerminal = (growth: Growth, today: string, columns: number | undefined): string => {
  const width = textWidth(columns);
  const next = nextStep(growth, today);
  const pace = paceOf(growth, today);
  const lines: string[] = [""];
  const say = (text: string, style: (s: string) => string = (s) => s): void => {
    for (const line of wrapText(text, width)) lines.push(style(line));
  };
  const item = (text: string): void => {
    for (const [i, line] of wrapText(text, width - 2).entries()) lines.push(`${i === 0 ? "-" : " "} ${line}`);
  };
  if (growth.goal && pace) {
    say(growth.goal.outcome, bold);
    lines.push(`${green(progressBar(progressOf(growth.goal, pace.now)))}  ${ofTotal(pace.now, pace.target)} ${growth.goal.metric}${isFresh(growth, pace, today) ? "" : dim(` on ${plainDate(pace.countedOn, today)}`)}`);
    if (!pace.reached && pace.daysLeft > 0) lines.push(dim(`${pace.daysLeft} days left`));
    lines.push("");
  }
  if (growth.focus) {
    lines.push(`${dim("Holding growth back:")} ${STAGE_GUIDE[growth.focus.stage].label.toLowerCase()}`);
    say(growth.focus.why, dim);
    lines.push("");
  }
  const live = liveMoves(growth);
  for (const move of live) item(`${move.name}: out now, result due ${plainDate(move.expect.by, today)}`);
  if (live.length > 0) lines.push("");
  lines.push(next.who === "owner" ? yellow("Your turn") : bold("Next"));
  say(next.say);
  if (next.message) for (const line of [`For: ${next.message.for}`, `It says: ${next.message.say}`, `Proof: ${next.message.proof}`]) item(line);
  for (const question of next.ask ?? []) item(question);
  for (const file of next.show ?? []) item(file);
  lines.push("");
  say("Tell your agent to keep going. The full page is marketing/GROWTH.md.", dim);
  lines.push("");
  return lines.map((line) => (line ? `  ${line}` : "")).join("\n");
};
