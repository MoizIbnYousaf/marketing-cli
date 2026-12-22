// The invented business the growth tests use, and the few calls every test
// makes. Real files in a temp project, real handlers, no mocks.

import { afterEach, beforeEach } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handler as grow, type GrowView } from "../../src/commands/grow";
import { addDays } from "../../src/core/growth/dates";
import type { NextStep } from "../../src/core/growth/step";
import type { Growth } from "../../src/core/growth/types";
import { localDate } from "../../src/core/local-date";
import type { CommandResult } from "../../src/types";

export const TODAY = localDate();
/** The temp project of the running test. */
export let cwd: string;

/** Call once per test file: a new empty project for every test. */
export const useProject = (): void => {
  beforeEach(() => { cwd = mkdtempSync(join(tmpdir(), "mktg-growth-")); });
  afterEach(() => { rmSync(cwd, { recursive: true, force: true }); });
};

export const flags = (input?: unknown, dryRun = false) => ({
  json: true, dryRun, fields: [], cwd, jsonInput: input === undefined ? undefined : typeof input === "string" ? input : JSON.stringify(input),
});

export type Saved = { saved: string; next: NextStep; dryRun: boolean };
export const run = (args: string[], input?: unknown, dryRun = false) => grow(args, flags(input, dryRun));
export const good = <T>(result: CommandResult<T>): T => {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
};
export const save = async (args: string[], input: unknown): Promise<Saved> => good(await run(args, input)) as Saved;
export const view = async (): Promise<GrowView> => good(await run([])) as GrowView;
export const refusal = async (args: string[], input?: unknown): Promise<string> => {
  const result = await run(args, input);
  if (result.ok) throw new Error(`expected ${args.join(" ")} to be refused`);
  return result.error.message;
};
export const stored = (): Growth => JSON.parse(readFileSync(join(cwd, "marketing/growth.json"), "utf8"));
export const put = (path: string, text: string): void => {
  mkdirSync(join(cwd, path, ".."), { recursive: true });
  writeFileSync(join(cwd, path), text);
};

export const GOAL = {
  outcome: "30 paying cafes by spring", metric: "paying cafes", start: 14, target: 30, by: addDays(TODAY, 100),
  customers: "14 cafes the founder knows", hoursPerWeek: 4, monthlyBudget: 0,
  words: { reach: "site visits", act: "trials", buy: "new cafes" },
};
export const NUMBERS = { days: 30, now: 14, reach: 300, act: 6, buy: null, left: 0, source: "founder's count" };
export const FOCUS = { stage: "reach", why: "300 visits, and no stranger has ever paid" };
export const MESSAGE = { for: "owners of small cafes", say: "See where the supplier money went", proof: "14 cafes pay today" };
export const YES = { agreedBy: "the founder" };
export const MOVE = {
  name: "Visit six cafes", why: "every customer came from a conversation", minutes: 180,
  ruledOut: "Search pages take months; ads need money", doneBy: "owner",
  expect: { what: "trials from strangers", from: 0, outOf: null as number | null, to: 3, by: addDays(TODAY, 14) }, stopIf: "six visits bring no trial",
  message: MESSAGE,
};
export const OUT = { where: "6 cafes on Queen West", seen: "Two owners asked for a trial" };
export const FILE = "marketing/visit-six-cafes/script.md";
export const REVIEW = { by: "a new agent", found: "Checked against the proof and the limits. One long sentence cut" };
export const made = (files: string[] = [FILE]) => ({ files, review: REVIEW });

export const upTo = async (step: "move" | "agree" | "made" | "approve" | "live" | "measure", move = MOVE): Promise<void> => {
  await save(["goal"], GOAL);
  await save(["numbers"], NUMBERS);
  await save(["focus"], FOCUS);
  if (step === "move") return;
  await save(["move"], move);
  if (step === "agree") return;
  await save(["agree"], YES);
  if (step === "made") return;
  put(FILE, "# Visit script\n\nHi, I make a small tool that reads supplier invoices.\n");
  await save(["made"], made());
  if (step === "approve") return;
  await save(["approve"], { approvedBy: "the founder" });
  if (step === "live") return;
  await save(["live"], OUT);
};
