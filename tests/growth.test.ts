// mktg grow: the loop from a goal to a measured result. Real files in a temp
// project, real handlers, no mocks.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handler as grow, type GrowView } from "../src/commands/grow";
import { handler as init } from "../src/commands/init";
import { handler as plan } from "../src/commands/plan";
import { handler as status } from "../src/commands/status";
import { addDays, plainDate } from "../src/core/growth/dates";
import { GROW_ACTIONS, INPUTS } from "../src/core/growth/inputs";
import { nextStep } from "../src/core/growth/next";
import type { NextStep } from "../src/core/growth/step";
import { renderPage } from "../src/core/growth/page";
import { STAGE_GUIDE } from "../src/core/growth/stages";
import { briefForSkill } from "../src/core/growth/summary";
import { latestReading, strengthOf, sumsOf } from "../src/core/growth/sums";
import { renderTerminal } from "../src/core/growth/terminal";
import { EMPTY_GROWTH, STAGES, type Growth } from "../src/core/growth/types";
import { localDate } from "../src/core/local-date";
import { loadManifest } from "../src/core/skills";
import { routePrompt } from "../src/core/skill-router";
import type { CommandResult } from "../src/types";

const TODAY = localDate();
const EM_DASH = "\u2014";
let cwd: string;

beforeEach(() => { cwd = mkdtempSync(join(tmpdir(), "mktg-growth-")); });
afterEach(() => { rmSync(cwd, { recursive: true, force: true }); });

const flags = (input?: unknown, dryRun = false) => ({
  json: true, dryRun, fields: [], cwd, jsonInput: input === undefined ? undefined : typeof input === "string" ? input : JSON.stringify(input),
});

type Saved = { saved: string; next: NextStep; dryRun: boolean };
const run = (args: string[], input?: unknown, dryRun = false) => grow(args, flags(input, dryRun));
const good = <T>(result: CommandResult<T>): T => {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
};
const save = async (args: string[], input: unknown): Promise<Saved> => good(await run(args, input)) as Saved;
const view = async (): Promise<GrowView> => good(await run([])) as GrowView;
const refusal = async (args: string[], input?: unknown): Promise<string> => {
  const result = await run(args, input);
  if (result.ok) throw new Error(`expected ${args.join(" ")} to be refused`);
  return result.error.message;
};
const stored = (): Growth => JSON.parse(readFileSync(join(cwd, "marketing/growth.json"), "utf8"));
const put = (path: string, text: string): void => {
  mkdirSync(join(cwd, path, ".."), { recursive: true });
  writeFileSync(join(cwd, path), text);
};

const GOAL = {
  outcome: "30 paying cafes by spring", metric: "paying cafes", start: 14, target: 30, by: addDays(TODAY, 100),
  customers: "14 cafes the founder knows", hoursPerWeek: 4, monthlyBudget: 0,
  words: { reach: "site visits", act: "trials", buy: "new cafes" },
};
const NUMBERS = { days: 30, now: 14, reach: 300, act: 6, buy: null, left: 0, source: "founder's count" };
const FOCUS = { stage: "reach", why: "300 visits, and no stranger has ever paid" };
const MOVE = {
  name: "Visit six cafes", why: "every customer came from a conversation", minutes: 180,
  ruledOut: "Search pages take months; ads need money", doneBy: "owner",
  expect: { what: "trials from strangers", from: 0, to: 3, by: addDays(TODAY, 14) }, stopIf: "six visits bring no trial",
};
const MESSAGE = { for: "owners of small cafes", say: "See where the supplier money went", proof: "14 cafes pay today", agreedBy: "the founder" };
const FILE = "marketing/visit-six-cafes/script.md";
const REVIEW = { by: "a new agent", found: "Checked against the proof and the limits. One long sentence cut" };
const made = (files: string[] = [FILE]) => ({ files, review: REVIEW });

const upTo = async (step: "move" | "agree" | "made" | "approve" | "live" | "measure", move = MOVE): Promise<void> => {
  await save(["goal"], GOAL);
  await save(["numbers"], NUMBERS);
  await save(["focus"], FOCUS);
  if (step === "move") return;
  await save(["move"], move);
  if (step === "agree") return;
  await save(["agree"], MESSAGE);
  if (step === "made") return;
  put(FILE, "# Visit script\n\nHi, I make a small tool that reads supplier invoices.\n");
  await save(["made"], made());
  if (step === "approve") return;
  await save(["approve"], { approvedBy: "the founder" });
  if (step === "live") return;
  await save(["live"], { where: "6 cafes on Queen West" });
};

describe("the loop", () => {
  test("each step returns the one after it, from nothing to a saved lesson", async () => {
    expect((await view()).next.step).toBe("goal");
    expect((await save(["goal"], GOAL)).next.step).toBe("numbers");
    expect((await save(["numbers"], NUMBERS)).next.step).toBe("focus");
    expect((await save(["focus"], FOCUS)).next.step).toBe("move");
    expect((await save(["move"], MOVE)).next.step).toBe("agree");
    expect((await save(["agree"], MESSAGE)).next.step).toBe("make");
    put(FILE, "Hi, I make a small tool that reads supplier invoices.\n");
    expect((await save(["made"], made())).next.step).toBe("approve");
    expect((await save(["approve"], { approvedBy: "the founder" })).next.step).toBe("publish");
    expect((await save(["live"], { where: "6 cafes" })).next.step).not.toBe("publish");
    const done = await save(["measure"], { got: 2, count: 6, source: "founder's count", learned: "Bring | their own invoice", then: "change", endEarly: "The visits are done" });
    expect(done.next.step).toBe("focus");
    const lesson = readFileSync(join(cwd, "brand/learnings.md"), "utf8").trim().split("\n").at(-1)!;
    expect(lesson).toContain(TODAY);
    expect(lesson).toContain("Early sign: Bring / their own invoice");
    expect(lesson).toContain("fell short: 2 trials from strangers, aimed for 3 (from 6, founder's count)");
    expect(readFileSync(join(cwd, ".mktg/runs.jsonl"), "utf8")).toContain('"event":"completed"');
  });

  test("the templates it hands out are complete and accepted as they are", async () => {
    const filled = (action: keyof typeof INPUTS): string => INPUTS[action]
      .replace(/"<YYYY-MM-DD>"/g, `"${addDays(TODAY, 40)}"`)
      .replace(/,"on":"<YYYY-MM-DD[^"]*"/g, "").replace(/,"by":"<new date[^"]*"/g, "")
      .replace(/"skill":"[^"]*",/g, "").replace(/<(\d+)[^<>]*>/g, "$1")
      .replace(/<number or null>/g, "3").replace(/:<how many[^>]*>/g, ":25")
      .replace(/<(\w+)(?:\|\w+)+[^<>]*>/g, "$1").replace("<marketing/move-name/file.md>", FILE)
      .replace(/<([^<>]+)>/g, "$1");
    put(FILE, "A plain sentence.\n");
    for (const action of GROW_ACTIONS) {
      const result = await run([action], filled(action));
      expect(result.ok || `${action}: ${result.error.message}`).toBe(action === "drop" ? "drop: No open move to drop" : true);
    }
  });

  test("work the agent sends itself is the agent's turn", async () => {
    await upTo("live", { ...MOVE, doneBy: "agent" });
    expect((await view()).next).toMatchObject({ step: "publish", who: "agent" });
  });

  test("only the owner's steps say it is the owner's turn", async () => {
    const turns: Record<string, string> = {};
    const note = (next: NextStep): void => { turns[next.step] = next.who; };
    await upTo("move");
    note((await view()).next);
    note((await save(["move"], MOVE)).next);
    note((await save(["agree"], MESSAGE)).next);
    put(FILE, "A plain sentence.\n");
    note((await save(["made"], made())).next);
    note((await save(["approve"], { approvedBy: "the founder" })).next);
    expect(turns).toEqual({ move: "agent", agree: "owner", make: "agent", approve: "owner", publish: "owner" });
  });
});

describe("going back", () => {
  test("new files or a new message need a new yes", async () => {
    await upTo("live");
    put(FILE, "The owner's own words.\n");
    expect((await save(["made"], made())).next.step).toBe("approve");
    await save(["approve"], { approvedBy: "the founder" });
    expect((await save(["agree"], { ...MESSAGE, say: "Something else" })).next.step).toBe("make");
    expect(stored().moves[0]).toMatchObject({ state: "agreed", files: [], approved: null });
    expect(await refusal(["approve"], { approvedBy: "the founder" })).toContain("needs a move that is made");
  });
});

describe("the owner's yes", () => {
  test("customer counts in other words are held to the proof they agreed", async () => {
    await upTo("made");
    for (const line of [
      "Trusted by five thousand cafes.", "Thousands of cafes trust us.", "40 Toronto cafes pay for it today.",
      "Used by 5,000 owners (https://tidepool.example).",
    ]) {
      put(FILE, `${line}\n`);
      expect(await refusal(["made"], made())).toContain("not in the agreed proof");
    }
    const page = "marketing/visit-six-cafes/sheet.html";
    put(page, "<p>Trusted by <b>5,000</b> cafes</p>");
    expect(await refusal(["made"], made([page]))).toContain("not in the agreed proof");
    const code = "src/app/page.tsx";
    put(code, 'export default () => (\n  <p className="mt-4">\n    Trusted by <b>5,000</b> cafes\n  </p>\n);\n');
    expect(await refusal(["made"], made([code]))).toContain("not in the agreed proof");
    put(FILE, "Fourteen Toronto cafes pay for it today, at $9 a month.\n");
    expect((await save(["made"], made())).next.step).toBe("approve");
  });

  test("lines no rule can judge are shown beside the proof and the limits", async () => {
    await save(["goal"], { ...GOAL, limits: "never promise savings" });
    await save(["numbers"], NUMBERS);
    await save(["focus"], FOCUS);
    await save(["move"], MOVE);
    expect((await save(["agree"], MESSAGE)).next.limits).toBe("never promise savings");
    put(FILE, "Hello there.\nSave money every week.\nThe best invoice tool in Toronto.\n");
    const { next, saved } = await save(["made"], made());
    expect(next).toMatchObject({ claims: ["Save money every week.", "The best invoice tool in Toronto."], proof: MESSAGE.proof, limits: "never promise savings" });
    expect(saved).toContain("2 lines make claims the owner should judge");
  });

  test("a page of code is read for its words, and a picture is left to a person", async () => {
    await upTo("made");
    const code = "src/app/page.tsx";
    put(code, 'const rows = 12; // 5,000 teams use it\nexport default () => (\n  <h1 onClick={() => go(3)}>\n    The fastest way to file an invoice\n  </h1>\n);\n');
    put("marketing/visit-six-cafes/sheet.png", "not really a picture");
    const { next } = await save(["made"], made([code, "marketing/visit-six-cafes/sheet.png"]));
    expect(next.claims).toEqual(["The fastest way to file an invoice"]);
    expect(next.do.join(" ")).toContain("No copy check has read marketing/visit-six-cafes/sheet.png");
  });

  test("the copy is checked again when they say yes", async () => {
    await upTo("approve");
    put(FILE, "Trusted by 5,000 cafes.\n");
    expect(await refusal(["approve"], { approvedBy: "the founder" })).toContain("not in the agreed proof");
  });

  test("an agent cannot give it, and work nobody else read is not finished", async () => {
    await upTo("agree");
    for (const name of ["Claude", "the agent", "Codex", "me"]) expect(await refusal(["agree"], { ...MESSAGE, agreedBy: name })).toContain("not the agent");
    await save(["agree"], { ...MESSAGE, agreedBy: "Claudette" });
    put(FILE, "A plain sentence.\n");
    expect(await refusal(["made"], { files: [FILE] })).toContain("review is missing");
  });
});

describe("news before the date", () => {
  test("it is saved, shown, and never called a failure", async () => {
    await upTo("measure", { ...MOVE, minutes: 240 });
    const early = { got: 2, count: 6, source: "founder's count", learned: "Bring their invoice", then: "change" };
    expect(await refusal(["measure"], early)).toContain("too early to say it fell short");
    const { next } = await save(["progress"], { got: 2, count: 6, note: "Two owners started a trial" });
    expect(next.step).toBe("wait");
    expect(next.say).toContain("Two owners started a trial.");
    expect(readFileSync(join(cwd, "marketing/GROWTH.md"), "utf8")).toContain("**So far:** Two owners started a trial.");
  });

  test("reaching the number early makes it time to learn", async () => {
    await upTo("measure", { ...MOVE, minutes: 240 });
    expect((await save(["progress"], { got: 3, count: 6, note: "Three trials" })).next).toMatchObject({ step: "measure", move: "visit-six-cafes" });
    expect((await save(["measure"], { got: 3, count: 6, source: "founder", learned: "Go in person", then: "keep" })).saved).toContain("worked");
  });
});

describe("what it refuses", () => {
  test("a misspelled field, at any depth", async () => {
    expect(await refusal(["goal"], { ...GOAL, limit: "no savings claims" })).toContain("limit is not a field here; use: outcome,");
    await upTo("move");
    expect(await refusal(["move"], { ...MOVE, expect: { ...MOVE.expect, until: "x" } })).toContain("expect.until is not a field here; use: what, from, to, by");
  });

  test("more hours than the owner has, and a result after the goal's date", async () => {
    await upTo("move");
    expect(await refusal(["move"], { ...MOVE, minutes: 6000 })).toContain("100 hours and they have 8");
    expect(await refusal(["move"], { ...MOVE, expect: { ...MOVE.expect, by: addDays(TODAY, 101) } })).toContain("after the goal's own date");
  });

  test("a step out of turn, and it names the command that comes next", async () => {
    const tooSoon = await run(["numbers"], NUMBERS);
    expect(!tooSoon.ok && tooSoon.error.suggestions[0]).toStartWith("mktg grow goal ");
    await upTo("live");
    put(FILE, "Different words.\n");
    const changed = await run(["live"], { where: "x" });
    expect(!changed.ok && changed.error.suggestions[0]).toStartWith("mktg grow approve visit-six-cafes ");
  });

  test("the template's own example words as an answer", async () => {
    expect(await refusal(["goal"], { ...GOAL, metric: "<paying cafes>" })).toContain("metric still says <paying cafes>");
    expect(await refusal(["goal"], { ...GOAL, outcome: "30 paying cafes by <date>" })).toContain("<date>");
    await save(["goal"], { ...GOAL, customers: "14, listed at <https://example.com/cafes>" });
  });

  test("skipping a step, and one move on top of another", async () => {
    expect(await refusal(["move"], MOVE)).toContain("first");
    await upTo("agree");
    expect(await refusal(["made"], made())).toContain("'visit-six-cafes' is chosen");
    expect(await refusal(["live"], { where: "x" })).toContain("needs a move that is approved");
    expect(await refusal(["move"], { ...MOVE, name: "Another" })).toContain("Finish or drop 'visit-six-cafes'");
  });

  test("every problem in an input is named at once", async () => {
    const message = await refusal(["goal"], { outcome: "grow" });
    for (const field of ["metric", "start", "target", "by", "customers", "hoursPerWeek", "monthlyBudget"]) expect(message).toContain(field);
    expect(existsSync(join(cwd, "marketing/growth.json"))).toBe(false);
  });

  test("a move that costs more than the owner has, or names a skill that does not exist", async () => {
    await upTo("move");
    expect(await refusal(["move"], { ...MOVE, cost: 200 })).toContain("it costs 200 and the owner has 0 a month");
    expect(await refusal(["move"], { ...MOVE, skill: "growth-hacking" })).toContain("'growth-hacking' is not installed");
  });

  test("finished work that is missing, outside the project, or fails the copy check", async () => {
    await upTo("made");
    expect(await refusal(["made"], made())).toContain("does not exist");
    expect(await refusal(["made"], made(["../outside.md"]))).not.toBe("");
    put(FILE, `A tool ${EM_DASH} it reads invoices.\n`);
    expect(await refusal(["made"], made())).toContain("em dash");
    expect(stored().moves[0]!.state).toBe("agreed");
  });

  test("a count that is not in the agreed proof, while an agreed one passes", async () => {
    await upTo("made");
    put(FILE, "Trusted by 5,000 customers.\n");
    expect(await refusal(["made"], made())).toContain("not in the agreed proof");
    put(FILE, "Trusted by 14 cafes.\n");
    expect((await save(["made"], made())).next.step).toBe("approve");
  });

  test("publishing words that changed after the yes", async () => {
    await upTo("live");
    put(FILE, "Different words.\n");
    expect((await view()).next).toMatchObject({ step: "approve", who: "owner", say: `${FILE} changed after you said yes to "Visit six cafes". Please read it again.` });
    expect(good(await status([], flags())).growth.step).toBe("approve");
    expect(await refusal(["live"], { where: "6 cafes" })).toContain("Do not publish it");
    await save(["approve"], { approvedBy: "the founder" });
    expect((await view()).next.step).toBe("publish");
  });

  test("an edit that is undone keeps the yes", async () => {
    await upTo("live");
    const approved = readFileSync(join(cwd, FILE), "utf8");
    put(FILE, "Different words.\n");
    expect((await view()).next.step).toBe("approve");
    put(FILE, approved);
    expect((await view()).next.step).toBe("publish");
  });

  test("a result date that has already passed when the work goes out", async () => {
    await upTo("live");
    const growth = stored();
    put("marketing/growth.json", JSON.stringify({ ...growth, moves: growth.moves.map((m) => ({ ...m, expect: { ...m.expect, by: TODAY } })) }));
    expect(await refusal(["live"], { where: "6 cafes" })).toContain('add "by" with a later date');
    await save(["live"], { where: "6 cafes", by: addDays(TODAY, 7) });
    expect(stored().moves[0]!.expect.by).toBe(addDays(TODAY, 7));
  });

  test("the page follows a changed file on the next look", async () => {
    await upTo("live");
    put(FILE, "Different words.\n");
    await view();
    const page = readFileSync(join(cwd, "marketing/GROWTH.md"), "utf8");
    expect(page).toContain("changed after you said yes");
    expect(page).toContain("[script.md](visit-six-cafes/script.md)");
  });

  test("a broken file is reported and left alone", async () => {
    put("marketing/growth.json", "{ not json");
    expect(await refusal([])).toContain("not valid JSON");
    expect(await refusal(["goal"], GOAL)).toContain("nothing was changed");
    expect(readFileSync(join(cwd, "marketing/growth.json"), "utf8")).toBe("{ not json");
  });

  test("--dry-run checks the input and writes nothing", async () => {
    const result = good(await run(["goal"], GOAL, true)) as Saved;
    expect(result.dryRun).toBe(true);
    expect(result.next.step).toBe("numbers");
    expect(result.saved).toStartWith("Nothing was saved (dry run)");
    expect(existsSync(join(cwd, "marketing"))).toBe(false);
  });
});

describe("what comes next depends on time", () => {
  const later = (days: number): NextStep => nextStep(stored(), addDays(TODAY, days));

  test("the owner's weekly hours are respected, then the next move is offered", async () => {
    await upTo("measure", { ...MOVE, minutes: 240 });
    expect((await view()).next).toMatchObject({ step: "wait", until: addDays(TODAY, 7) });
    expect((await view()).next.command).toStartWith("mktg grow progress visit-six-cafes ");
    expect(later(7).step).toBe("numbers");
  });

  test("a move that is out is measured on its date, before anything else", async () => {
    await upTo("measure");
    expect(later(13).step).not.toBe("measure");
    expect(later(14)).toMatchObject({ step: "measure", move: "visit-six-cafes" });
  });

  test("two moves out at once is the most", async () => {
    await upTo("measure", { ...MOVE, minutes: 30 });
    await save(["move"], { ...MOVE, name: "Write to past customers", minutes: 30 });
    await save(["agree"], MESSAGE);
    await save(["made"], made());
    await save(["approve"], { approvedBy: "the founder" });
    expect((await save(["live"], { where: "email" })).next.step).toBe("wait");
  });

  test("a reached goal, or a passed date, asks for the next goal", async () => {
    await upTo("move");
    expect(later(101).say).toContain("has passed, at 14 of 30");
    await save(["numbers"], { ...NUMBERS, now: 31 });
    expect((await view()).next).toMatchObject({ step: "goal" });
    expect((await view()).next.say).toContain("You reached the goal");
  });
});

describe("the arithmetic", () => {
  test("small counts are never turned into a rate", async () => {
    await upTo("move");
    expect(sumsOf(stored(), TODAY)[0]).toBe("In 30 days, 300 site visits led to 6 trials. That is too few to judge the rate.");
    await save(["numbers"], { ...NUMBERS, reach: 1000, act: 50, buy: 25 });
    expect(sumsOf(stored(), TODAY).slice(0, 2)).toEqual(["In 30 days, 1000 site visits led to 50 trials: about 5 in 100.", "50 trials led to 25 new cafes: about 50 in 100."]);
  });

  test("more trials than visits is two different crowds, not a rate over 100", async () => {
    await upTo("move");
    await save(["numbers"], { ...NUMBERS, reach: 300, act: 600 });
    expect(sumsOf(stored(), TODAY)[0]).toContain("300 site visits and 600 trials. There are more of the second");
  });

  test("the pace is said the way a person would", async () => {
    await upTo("move");
    expect(sumsOf(stored(), TODAY).join(" ")).toContain("That needs about 1 more a week.");
    await save(["goal"], { ...GOAL, target: 17 });
    expect(sumsOf(stored(), TODAY).join(" ")).toContain("That needs about 1 more every 5 weeks.");
  });

  test("unknown stays unknown", async () => {
    await upTo("move");
    expect(sumsOf(stored(), TODAY).join(" ")).toContain("Not counted in those 30 days: new cafes.");
  });

  test("many visits do not make three sign-ups clear, and a wide miss from many is", () => {
    expect(strengthOf(0, 3, 3, 1850)).toBe("early sign");
    expect(strengthOf(25, 28, 28, 400)).toBe("early sign");
    expect(strengthOf(21, 40, 41, 1850)).toBe("clear");
    expect(strengthOf(0, 10, 0, 200)).toBe("clear");
    expect(strengthOf(0, 10, 10, 10)).toBe("early sign");
  });

  test("20 tries or more can make a result clear; an unknown count never does", async () => {
    await upTo("measure");
    const before = stored();
    await save(["measure"], { got: 25, count: 25, source: "Stripe", learned: "Do it again", then: "keep" });
    expect(stored().moves[0]!.result).toMatchObject({ verdict: "worked", strength: "clear" });
    put("marketing/growth.json", JSON.stringify(before));
    await save(["measure"], { got: null, count: 40, source: "nobody counted", learned: "Count first", then: "change", endEarly: "The visits are done" });
    expect(stored().moves[0]!.result).toMatchObject({ verdict: "not known", strength: "early sign" });
  });

  test("a new goal does not inherit the old goal's number", async () => {
    await upTo("move");
    await save(["goal"], { ...GOAL, outcome: "100 newsletter readers", metric: "readers", start: 0, target: 100 });
    expect(latestReading(stored())).toBeNull();
    expect((await view()).goal).toMatchObject({ now: 0, target: 100 });
  });
});

describe("the page and the terminal", () => {
  test("a person can read both, and neither has an em dash", async () => {
    await upTo("measure");
    const page = readFileSync(join(cwd, "marketing/GROWTH.md"), "utf8");
    expect(page).toBe(renderPage(stored(), TODAY));
    expect(page.startsWith("# 30 paying cafes by spring\n")).toBe(true);
    for (const text of ["14 of 30 paying cafes", "See where the supplier money went", plainDate(MOVE.expect.by, TODAY)]) expect(page).toContain(text);
    const screen = renderTerminal(stored(), TODAY, 60);
    expect(screen).toContain("30 paying cafes by spring");
    expect(screen.split("\n").every((line) => line.length <= 60)).toBe(true);
    expect(page + screen).not.toContain(EM_DASH);
  });

  test("a terminal that reports no width still gets whole lines", () => {
    expect(renderTerminal(EMPTY_GROWTH, TODAY, 0)).toContain("First I need to know what growing means for you: one number, and a date.");
  });
});

describe("every way in gives the same next step", () => {
  test("plan and status lead with it, and a blank file cannot be ticked off", async () => {
    good(await init(["--yes", "--skip-skills", "--skip-agents"], flags()));
    const say = (await view()).next.say;
    const task = (good(await plan(["next"], flags())) as { task: { id: string; action: string } }).task;
    expect(task).toMatchObject({ id: "grow-goal", action: say });
    const state = good(await status([], flags()));
    expect(state.nextActions[0]).toContain(say);
    expect(state.growth).toMatchObject({ step: "goal", say });
    for (const id of ["populate-voice-profile", "grow-goal"]) expect((await plan(["complete", id], flags())).ok).toBe(false);
  });

  test("once there is a goal, plan and status list no blank files or content to compete with it", async () => {
    good(await init(["--yes", "--skip-skills", "--skip-agents"], flags()));
    await save(["goal"], GOAL);
    put("marketing/posts/one.md", "A post nobody has sent.\n");
    const state = good(await status([], flags()));
    const tasks = (good(await plan([], flags())) as { tasks: { id: string }[] }).tasks.map((t) => t.id);
    expect(state.nextActions.filter((line: string) => /template|opulate/.test(line))).toEqual([]);
    expect(tasks[0]).toBe("grow-numbers");
    expect(tasks.filter((id) => /^populate-|distribut/.test(id))).toEqual([]);
  });

  test("the goal and its page are not counted as marketing content", async () => {
    await save(["goal"], GOAL);
    mkdirSync(join(cwd, "brand"), { recursive: true });
    const state = good(await status([], flags()));
    expect(state.content.totalFiles).toBe(0);
  });

  test("a goal typed at init is the start of the conversation", async () => {
    good(await init(["--skip-skills", "--skip-agents"], flags({ business: "Tidepool", goal: "50 cafes" })));
    expect(stored().saidGoal).toBe("50 cafes");
    expect((await view()).next.do.join(" ")).toContain('"50 cafes"');
  });

  test("the way founders ask reaches the loop, and a named asset still reaches its skill", async () => {
    const manifest = await loadManifest();
    for (const ask of [
      "Here's my product. Run the marketing and grow it.", "what should I do next", "where were we", "how do I get my first 100 customers",
      "what is our growth bottleneck", "we have 14 customers and 4 hours a week, how do we get to 50", "make a marketing plan", "check how the campaign did last week",
    ]) expect(`${ask}: ${routePrompt(ask, manifest).nextCommand}`).toBe(`${ask}: mktg grow --json`);
    expect(routePrompt("write a landing page to get more customers", manifest).skill).toBe("direct-response-copy");
    expect(routePrompt("grow my newsletter", manifest).skill).toBe("newsletter");
  });

  test("a skill loaded for the move gets the agreed message; any other skill does not", async () => {
    await upTo("made", { ...MOVE, skill: "direct-response-copy" } as typeof MOVE);
    expect(await briefForSkill(cwd, "direct-response-copy")).toEqual({
      move: "Visit six cafes", goal: GOAL.outcome, for: MESSAGE.for, say: MESSAGE.say, proof: MESSAGE.proof, limits: null, folder: "marketing/visit-six-cafes/", lessons: [], rule: expect.stringContaining("this brief wins"),
    });
    expect(await briefForSkill(cwd, "seo-content")).toBeNull();
  });

  test("the next move's skill is told what the last move taught", async () => {
    await upTo("measure");
    await save(["measure"], { got: 2, count: 6, source: "founder's count", learned: "Bring one of their own invoices", then: "change", endEarly: "The visits are done" });
    await save(["focus"], { stage: "reach", why: "Six trials came from people the owner knew" });
    await save(["move"], { ...MOVE, name: "Visit six more cafes", skill: "direct-response-copy" });
    await save(["agree"], MESSAGE);
    const lessons = (await briefForSkill(cwd, "direct-response-copy"))!.lessons;
    expect(lessons).toEqual(["Visit six cafes (fell short, early sign): Bring one of their own invoices"]);
  });

  test("every skill it suggests ships with the package", async () => {
    const { skills } = await loadManifest();
    const suggested = STAGES.flatMap((stage) => STAGE_GUIDE[stage].skills);
    expect(suggested.filter((name) => skills[name] === undefined)).toEqual([]);
  });
});
