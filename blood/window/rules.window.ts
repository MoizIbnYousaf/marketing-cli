// Rules in the window: what goes out by itself, what always asks, and what a month may cost. The jobs are those of
// `studio/tests/ui/rules.e2e.ts`.

import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { leadStandIns } from "../../studio/tests/ui/lead-stand-ins";
import { Window } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
type Rule = { platform: string; mode: string };
const mode = async (platform: string) => (await window.agent<Rule[]>("GET", "/api/post-rules")).find((r) => r.platform === platform)?.mode;

test("nothing yet: it says so, and what always asks", async () => {
  window = await Window.open({}, { at: "/rules" });
  await window.says("Nothing goes out without your yes");
  await window.says(/A place shows up here with its first post/);
  await window.says("It names a price or a percentage");
  await window.button("See the sources");
  await window.when("the sources are open", async () => (await window.seen()).told.window.page === "/sources");
}, 40_000);

test("a number lets a place go out by itself, and the CMO can only take that back", async () => {
  window = await Window.open({ sample: true }, { at: "/rules" });
  await window.says(/^On .*LinkedIn.* you post yourself/m);
  await window.button("Change Email");
  expect((await window.find("button", "Ask me each time")).is_chosen).toBe(true);
  await window.fill("How many a day", "some");
  await window.button("Save");
  await window.says("Type a whole number, such as 3.");
  await window.fill("How many a day", "2");
  await window.button("Save");
  await window.says("Email goes out without asking");
  await window.says("Up to 2 a day go out by themselves");
  expect(await mode("email")).toBe("auto");
  await window.agent("POST", "/api/actions/rule.ask", { platform: "email", agent: "cmo" });
  await window.says("Nothing goes out without your yes");
  expect(await mode("email")).toBe("ask");
  await expect(window.agent("POST", "/api/actions/rule.auto", { platform: "email", perDay: 2, agent: "cmo" })).rejects.toThrow(/403/);
  expect(await mode("email")).toBe("ask");
}, 40_000);

let asked: Awaited<ReturnType<typeof leadStandIns>>;
beforeAll(async () => { asked = await leadStandIns(); });
afterAll(() => asked.stop());

test("the limit for a month", async () => {
  window = await Window.open({ env: asked.env }, { at: "/rules" });
  await window.button(/^treg/);
  await window.press("field", /The most treg may cost in a month|Dollars a month/);
  await window.type("lots");
  await window.button("Set a limit");
  await window.says("Type a number, such as 5.");
  await window.fill(/The most treg may cost in a month|Dollars a month/, "$5");
  await window.button("Set a limit");
  await window.says("$0.00 of $5.00 used this month");
  const limits = await window.agent<{ id: string; limit: number | null }[]>("GET", "/api/sources");
  expect(limits.find((s) => s.id === "treg")!.limit).toBe(5);
}, 40_000);
