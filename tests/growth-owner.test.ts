// mktg grow: what protects the owner. Each test is something an agent did, or
// could do, in a trial run: past their limits, past their yes, or past the truth.

import { describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { handler as lint } from "../src/commands/lint";
import { addDays } from "../src/core/growth/dates";
import { nextStep } from "../src/core/growth/next";
import { renderPage } from "../src/core/growth/page";
import { measureMove } from "../src/core/growth/results";
import { briefForSkill } from "../src/core/growth/summary";
import { sumsOf } from "../src/core/growth/sums";
import { cwd, FILE, flags, FOCUS, GOAL, made, MESSAGE, MOVE, NUMBERS, OUT, put, refusal, save, stored, TODAY, upTo, useProject, view, YES } from "./helpers/growth-project";

useProject();

const page = (): string => readFileSync(join(cwd, "marketing/GROWTH.md"), "utf8");
/** A page that 1,900 people saw and 21 acted on. */
const SHARE = { ...MOVE, minutes: 30, expect: { what: "free pages", from: 21, outOf: 1900, to: 38, by: addDays(TODAY, 30) } };
const RESULT = { source: "the owner's database", learned: "Say what it does first", then: "keep" };

describe("what the owner ruled out", () => {
  test("a ruled-out word is refused in the message, the work, the yes and any other copy", async () => {
    await save(["goal"], { ...GOAL, limits: "don't call it enterprise, don't name customers", neverSay: ["enterprise", "Acme Corp"] });
    await save(["numbers"], NUMBERS);
    await save(["focus"], FOCUS);
    expect(await refusal(["move"], { ...MOVE, message: { ...MESSAGE, say: "The enterprise status page" } })).toContain('says "enterprise", which the owner ruled out');
    await save(["move"], MOVE);
    await save(["agree"], YES);
    for (const line of ["Enterprise-grade monitoring.", "ACME CORP uses it every day."]) {
      put(FILE, `${line}\n`);
      expect(await refusal(["made"], made())).toContain("which the owner ruled out");
    }
    put(FILE, "An enterprising little tool.\n");
    expect((await save(["made"], made())).next.do.join(" ")).toContain("a new agent read it and found:");
    put(FILE, "The enterprise tool.\n");
    expect(await refusal(["approve"], { approvedBy: "the founder" })).toContain('"enterprise"');
    expect(JSON.stringify(await lint(["copy", FILE], flags()))).toContain('Blacklist entry: \\"enterprise');
  });

  test("a word they rule out while reading is added, reaches the skill, and stays", async () => {
    await upTo("made", { ...MOVE, skill: "direct-response-copy" } as typeof MOVE);
    await save(["avoid"], { words: ["seamless", "Next-Generation"] });
    await save(["avoid"], { words: ["Seamless"] });
    expect((await briefForSkill(cwd, "direct-response-copy"))!.neverSay).toEqual(["Seamless", "Next-Generation"]);
    put(FILE, "A seamless, next-generation status page.\n");
    expect(await refusal(["made"], made())).toContain("which the owner ruled out");
    expect(page()).toContain("**Words we never use:** Seamless, Next-Generation");
  });
});

describe("the owner's goal", () => {
  test("changing a running goal takes their yes, leaves a trace, and never drops a limit", async () => {
    await save(["goal"], { ...GOAL, limits: "never promise savings", neverSay: ["cheap"] });
    const { words: _, ...easier } = { ...GOAL, target: 15, monthlyBudget: 5000 };
    expect(await refusal(["goal"], easier)).toContain('add "agreedBy"');
    expect(await refusal(["goal"], { ...easier, agreedBy: "the agent" })).toContain("not the agent");
    await save(["goal"], { ...easier, outcome: "15 paying cafes by spring", ...YES });
    expect(stored().business).toMatchObject({ limits: "never promise savings", neverSay: ["cheap"], monthlyBudget: 5000, words: GOAL.words });
    expect(page()).toContain("with the founder's yes. It was: 30 paying cafes by spring.");
    await save(["goal"], { ...easier, ...YES, limits: "none" });
    expect(stored().business!.limits).toBeNull();
  });

  test("hours and money nobody has named stay unknown, and money then needs asking for", async () => {
    await save(["goal"], { ...GOAL, hoursPerWeek: null, monthlyBudget: null });
    await save(["numbers"], NUMBERS);
    const { next } = await save(["focus"], FOCUS);
    expect(next.do.join(" ")).toContain("nobody has said how much, so ask");
    expect(await refusal(["move"], { ...MOVE, cost: 20 })).toContain("nobody has said what may be spent");
    expect((await save(["move"], { ...MOVE, minutes: 900 })).next.step).toBe("agree");
    expect(page()).toContain("**Money:** not said yet");
  });
});

describe("the owner's time and money", () => {
  test("a second small cost in the same month counts against the budget", async () => {
    await save(["goal"], { ...GOAL, monthlyBudget: 50, currency: "$" });
    await save(["numbers"], NUMBERS);
    await save(["focus"], FOCUS);
    await save(["move"], { ...MOVE, minutes: 30, cost: 40 });
    await save(["agree"], YES);
    put(FILE, "A plain sentence.\n");
    await save(["made"], made());
    await save(["approve"], { approvedBy: "the founder" });
    await save(["live"], OUT);
    const second = { ...MOVE, name: "Print cards", cost: 40, expect: { ...MOVE.expect, what: "calls" } };
    expect(await refusal(["move"], second)).toContain("$10 left of $50 a month");
  });

  test("a move longer than a week of their hours says how many weeks it is", async () => {
    await upTo("agree", { ...MOVE, minutes: 450 });
    expect((await view()).next.do.join(" ")).toContain("450 minutes of their time, which is 2 weeks at 4 hours a week");
  });
});

describe("the message they are asked to agree", () => {
  test("it is on the page and in the next session, before anyone says yes", async () => {
    await upTo("agree");
    expect((await view()).next.message).toEqual(MESSAGE);
    expect(page()).toContain(`**It says:** ${MESSAGE.say}`);
    expect(page()).toContain("Proposed, waiting for your yes.");
  });
});

describe("finished work", () => {
  test("an empty file, a folder and the record itself are not work", async () => {
    await upTo("made");
    put(FILE, "");
    expect(await refusal(["made"], made())).toContain("is empty");
    mkdirSync(join(cwd, "marketing/visit-six-cafes/drafts"), { recursive: true });
    expect(await refusal(["made"], made(["marketing/visit-six-cafes/drafts"]))).toMatch(/folder|does not exist/);
    expect(await refusal(["made"], made(["marketing/growth.json"]))).toContain("not the work");
  });

  test("a crowd without a number is a customer count, and honest lines are not", async () => {
    await upTo("made");
    for (const line of ["Hundreds of teams use Lanternfish.", "Dozens of API teams switched last year.", "Lorem ipsum dolor sit amet."]) {
      put(FILE, `${line}\n`);
      expect(await refusal(["made"], made())).not.toBe("");
    }
    put(FILE, "Say 200 customers email you at once.\nImagine 50 customers asking the same question.\nIt is not your TODO list.\n");
    await save(["made"], made());
  });

  test("a named customer and a halved cost are shown to the owner; a viewport tag is not", async () => {
    await upTo("made");
    const html = "marketing/visit-six-cafes/index.html";
    put(html, '<meta name="viewport" content="width=device-width, initial-scale=1">\n<p>Acme Corp uses Lanternfish every day.</p>\n<p>Cut support email in half.</p>\n');
    expect((await save(["made"], made([html]))).next.claims).toEqual(["Acme Corp uses Lanternfish every day.", "Cut support email in half."]);
  });
});

describe("saying it is out", () => {
  test("a queue or a draft is not out, and nobody can skip looking", async () => {
    await upTo("live");
    expect(await refusal(["live"], { where: "the home page" })).toContain("seen is missing");
    for (const where of ["not yet, queued in Buffer", "draft saved", "scheduled for Monday"]) {
      expect(await refusal(["live"], { ...OUT, where })).toContain("not out yet");
    }
    expect(await refusal(["live"], { ...OUT, on: addDays(TODAY, -3) })).toContain("before the owner's yes");
  });

  test("the record can be corrected afterwards", async () => {
    await upTo("measure");
    await save(["live"], { ...OUT, where: "https://tidepool.example/visit" });
    expect(stored().moves[0]).toMatchObject({ state: "live", live: { on: TODAY, where: "https://tidepool.example/visit" } });
  });
});

describe("results", () => {
  const out = (): Promise<void> => upTo("measure", SHARE);
  const measured = async (got: number, count: number | null, more = {}) => {
    await out();
    const saved = await save(["measure"], { got, count, ...RESULT, endEarly: "a test", ...more });
    return { said: saved.saved, result: stored().moves[0]!.result! };
  };

  test("more visitors do not make a worse page a success", async () => {
    const { said, result } = await measured(41, 9000);
    expect(result.verdict).toBe("not known");
    expect(said).toContain("because more people came, not because of the move (0.5 in 100, against 1.1 before)");
  });

  test("a share is compared with the share before", async () => {
    await out();
    const later = addDays(TODAY, 30);
    const judge = (got: number, count: number) => {
      const judged = measureMove(stored(), stored().moves[0]!, { got, count, ...RESULT }, later);
      return judged.ok ? `${judged.value.result.verdict}, ${judged.value.result.strength}, ${judged.value.result.share}` : judged.message;
    };
    expect(judge(41, 1850)).toBe("worked, clear, 2.2 in 100, against 1.1 before");
    expect(judge(38, 19)).toContain("38 free pages cannot come from 19 tries");
    expect(judge(22, 1900)).toContain("fell short");
  });

  test("a move ended early is never called clear", async () => {
    expect((await measured(5, 1900)).result).toMatchObject({ verdict: "fell short", strength: "early sign" });
  });

  test("the table gives the number before and after", async () => {
    await measured(41, 1850);
    expect(page()).toContain("| 21 from 1900 | 41 from 1850, aimed for 38 | Worked.");
  });

  test("early news comes back as a share", async () => {
    await out();
    expect((await save(["progress"], { got: 3, count: 180, note: "Three so far" })).saved).toContain("1.7 in 100, against 1.1 before. Early numbers move a lot");
  });
});

describe("what the owner reads", () => {
  test("an old number carries its date, and looking does not make it new", async () => {
    await upTo("move");
    const later = addDays(TODAY, 30);
    const reread = { ...stored(), readings: [...stored().readings, { ...stored().readings[0]!, on: later, now: null }] };
    expect(sumsOf(reread, later).join(" ")).toContain("the last time it was counted");
    expect(sumsOf(reread, later).join(" ")).not.toContain("cafes now");
    expect(renderPage(stored(), addDays(TODAY, 3)).split("\n").at(-2)).toBe(renderPage(stored(), TODAY).split("\n").at(-2));
  });

  test("a goal far off its pace says where that pace leads", async () => {
    await save(["goal"], GOAL);
    await save(["numbers"], { ...NUMBERS, buy: 2, left: 1 });
    expect(sumsOf(stored(), TODAY).join(" ")).toContain("the number changed by 1. At that pace it is about 17 by");
  });

  test("with a move out, the page opens with it and its date, and the way to save news", async () => {
    await upTo("measure", { ...MOVE, minutes: 60 });
    const { next } = await view();
    expect(next).toMatchObject({ step: "move" });
    expect(next.say).toStartWith('"Visit six cafes" is out, and its result is due');
    expect(next.do[0]).toContain("mktg grow progress visit-six-cafes");
  });

  test("two changes to the same page wait for each other", async () => {
    await save(["goal"], GOAL);
    await save(["numbers"], NUMBERS);
    await save(["focus"], { stage: "act", why: "1,900 visits and 21 pages" });
    await save(["move"], SHARE);
    await save(["agree"], YES);
    put(FILE, "A plain sentence.\n");
    await save(["made"], made());
    await save(["approve"], { approvedBy: "the founder" });
    const { next } = await save(["live"], OUT);
    expect(next).toMatchObject({ step: "wait" });
    expect(next.say).toContain("would hide which one worked");
    expect(nextStep({ ...stored(), focus: { stage: "reach", why: "x", on: TODAY } }, TODAY).step).toBe("move");
  });
});
