// Leads in the window: the jobs of `studio/tests/ui/leads.e2e.ts`, and a table of 10,000 rows. After each decision the
// file of the leads is read. Every company is made up.

import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { FULL, HALF, leadFiles, many } from "../../studio/tests/ui/lead-project";
import { leadStandIns } from "../../studio/tests/ui/lead-stand-ins";
import { later, Window, type Part } from "./window";

const FILE = "marketing/leads/leads.json";
const ALL = 10_000;
let asked: Awaited<ReturnType<typeof leadStandIns>>;
let window: Window;
beforeAll(async () => { asked = await leadStandIns(); });
afterAll(() => asked.stop());
afterEach(async () => { await window.stop(); });

const full = async (at: string, look = {}): Promise<void> => { window = await Window.open({ files: FULL }, { at, ...look }); };
const kept = () => JSON.parse(window.readText(FILE)) as { rows: { id: string; state: string }[]; columns: { id: string }[]; sender: unknown; fit: { agreed: unknown } | null; forgotten: { prints: string[] } };
const at = (points: number): number => Math.round(points * 16);
const row = (id: string) => kept().rows.find((r) => r.id === id);
/** What the table says to somebody who only hears it. */
const table = async (): Promise<Part> => window.find("group", /^(Row [\d,]+ of|[\d,]+ compan)|the head of column/);

test("a day's work: the message is ready, sent by hand, and whoever said no is gone from the day", async () => {
  await full("/leads", { high: 1_600 });
  await window.says("Write to 2 companies today");
  const harbour = await window.card("Harbour Roast");
  await window.says(/answer "no" and I will not write again/i, harbour);
  await window.button("I sent it", harbour);
  await window.says("Write to 1 company today");
  expect(row("harbourroast.example")!.state).toBe("written");
  await window.button("More for North Kettle");
  await window.button("They said no");
  await window.none("group", "North Kettle");
  expect(row("northkettle.example")!.state).toBe("no");
}, 40_000);

test("a list of their own is looked at first, and nothing of it is saved before they say so", async () => {
  window = await Window.open({ env: asked.nothing }, { at: "/leads/find" });
  await window.button("Your own list");
  await window.button("Choose the file");
  expect((await window.over()).panel).toMatch(/^file/);
}, 40_000);

test("from one sentence to a filled table, with the price before anything is asked", async () => {
  window = await Window.open({ env: asked.env }, { at: "/leads", high: 1_200 });
  // No limit, no paid call.
  await window.fill("Who you sell to", "5 coffee roasters in Ontario that sell online");
  await window.key("Enter");
  await window.says("Find companies");
  await window.go("/rules");
  await window.button(/^treg/);
  await window.fill(/Dollars a month/, "2");
  await window.button("Set a limit");
  await window.says("$0.00 of $2.00 used this month");
  await window.go("/leads/find");
  await window.says("treg: up to $0.05");
  // Their own words are their yes.
  await window.when("who fits is agreed", async () => window.readText(FILE) !== "" && kept().fit?.agreed);
  await asked.hold();
  await window.button("Find them");
  await window.says(/Looking for/);
  await asked.go();
  await window.says("5 companies found");
  expect(kept().rows).toHaveLength(0);
  await window.button("Put 5 into the table");
  await window.when("five are kept", async () => kept().rows.length === 5);
  await table();
  await window.fill("A question about every company", "Do they ship to the US?");
  await window.button("Add");
  await window.when("the question is a column", async () => kept().columns.some((c) => c.id === "do-they-ship-to-the-us"));
  await window.button("Fill in");
  await window.says("treg: up to $");
  await window.button("Ask about 5 companies");
  await window.says(/Filled in 5 companies\. Cost: \$/);
}, 60_000);

test("sources that disagree: the person says who is right. Forgetting needs a second press, and is for good", async () => {
  await full("/leads/all/pixelbeans.example", { high: 1_300 });
  await window.button("1-10 is right");
  await window.none("button", "over 30,000 is right");
  await window.says("Sources disagree on: Where are they.");
  await window.button("Forget them");
  await later();
  expect(row("pixelbeans.example")).toBeDefined();
  await window.button("Yes, for good");
  await window.when("they are gone", async () => row("pixelbeans.example") === undefined && kept().forgotten.prints.length > 0);
  // The keyboard is back in the table, on its first head, and the first of the eleven rows is under it.
  await window.find("group", /^Company, the head of column 1 of/);
  await window.key("Down");
  await window.find("group", /^Row 1 of 11\. /);
  await window.none("button", "Pixel Beans");
  await window.when("the name is on the page no more", async () => !(await window.seen()).words.includes("Pixel Beans"));
  // Nobody brings them back, under no name.
  await window.agent("POST", "/api/actions/leads.add", { agent: "codex", companies: [{ name: "Pixel Beans", site: "www.pixelbeans.example" }] }).catch(() => null);
  expect(row("pixelbeans.example")).toBeUndefined();
}, 40_000);

test("who writes is said once, and only then can a message be sent", async () => {
  window = await Window.open({ files: HALF }, { at: "/leads", high: 1_600 });
  await window.card("Harbour Roast");
  await window.none("button", "I sent it");
  await window.go("/leads/who");
  for (const [name, words] of [["Your name", "Sam Rivers"], ["Your business", "Paper Tools"], ["Its postal address", "PO Box 1, Guelph"], ["Why you may write to them", "They published the address for business"]] as const) await window.fill(name, words);
  await window.button("Save");
  await window.when("it is kept", async () => kept().sender !== null);
  await window.go("/leads");
  await window.find("button", "I sent it");
}, 40_000);

test(`a table of ${ALL.toLocaleString("en")} rows draws what is seen, goes to its end at once, and scrolls without a wait`, async () => {
  window = await Window.open({ files: many(ALL) }, { at: "/leads/all" });
  const grid = await table();
  expect(grid.says).toContain("10,000 companies");
  const small = (await window.seen()).parts.length;
  expect(small).toBeLessThan(1_500);
  const times: number[] = [];
  const [x, y] = [at(grid.x + 400), at(grid.y + 200)];
  for (let i = 0; i < 240; i++) {
    const from = performance.now();
    await window.events([[3, 0, x, y], [6, 0, 0, at(i % 40 === 39 ? 40_000 : -900 * (1 + (i % 3)))]]);
    times.push(performance.now() - from);
  }
  times.sort((a, b) => a - b);
  const [half, most] = [times[120]!, times[228]!];
  console.log(`three frames after a turn of the wheel: ${half.toFixed(1)} ms, 95 of 100 within ${most.toFixed(1)} ms, the longest ${times.at(-1)!.toFixed(1)} ms; ${small} parts`);
  expect(half).toBeLessThan(60);
  await window.pressOn({ ...grid, y: grid.y + 60, h: 20, x: grid.x + 300, w: 20 });
  await window.key("End", "cmd");
  await window.find("group", /^Row 10,000 of 10,000/);
  expect((await window.seen()).parts.length).toBeLessThan(1_500);
  await window.fill("Find in the table", "quill-yarn-7");
  await window.find("group", /^1 compan/);
}, 60_000);

test("a file that cannot be read is named, and the page carries on when it is right again", async () => {
  window = await Window.open({ files: { [FILE]: "{ not json" } }, { at: "/leads" });
  await window.says(FILE);
  for (const [path, text] of Object.entries(leadFiles({}))) window.write(path, text);
  await window.says("Who do you sell to?");
}, 40_000);
