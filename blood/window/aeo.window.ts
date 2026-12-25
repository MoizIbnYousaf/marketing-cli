// AI answers in the window. The jobs are those of `studio/tests/ui/aeo.e2e.ts`.

import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import type { AeoNow } from "./types";
import { FULL, HALF, SETUP } from "../../studio/tests/ui/ai-project";
import { Window } from "./window";

let window: Window, engines: ChildProcess, env: Record<string, string>;
beforeAll(async () => {
  engines = spawn("bun", [fileURLToPath(new URL("../../studio/tests/server/ai-stand-ins.ts", import.meta.url)), "I would pick **Bigroaster** or Mill & Moon. [Harbor Coffee](https://harbor.example) is there too."]);
  env = JSON.parse(String((await once(engines.stdout!, "data"))[0])) as Record<string, string>;
});
afterAll(() => { engines.kill(); });
afterEach(async () => { await window.stop(); });
const now = () => window.agent<AeoNow>("GET", "/api/aeo");

test("from nothing to whom AI recommends, one step at a time", async () => {
  window = await Window.open({ env }, { at: "/aeo" });
  await window.says("Does AI recommend you?");
  await window.button("Ask your CMO for the questions");
  await window.says("On your CMO's list");

  // The person checks what the CMO wrote, and leaves one out.
  await window.agent("POST", "/api/actions/aeo.questions", { agent: "codex", ...SETUP, questions: SETUP.questions.map(({ id: _id, ...words }) => words) });
  await window.says("Would your buyers ask this?");
  await window.press("switch", "What does single origin mean?");
  await window.button("Agree to 20 questions");
  await window.says("Nobody has asked AI about you yet");

  // Nothing is asked before there is a limit, and the price is there before the press.
  await window.says(/no monthly limit is set/);
  expect((await now()).check).toBeNull();
  // The page of the sources has tests of its own, so the limit is only there now.
  await window.button("Set up a source");
  await window.when("the sources are open", async () => (await window.seen()).told.window.page === "/sources");
  const home = join(window["env"].HOME!, ".mktg");
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, "spending.json"), JSON.stringify({ version: 1, limits: { treg: 2 }, months: {}, open: {} }));
  await window.go("/aeo");
  await window.says(/treg: up to \$/);
  await window.button("Ask now");
  await window.when("the answers are in", async () => /AI names you in \d+ of \d+ answers/.test((await window.seen()).words), 30_000);
  await window.when("every answer is in", async () => { return !(await now()).busy; }, 30_000);

  // The CMO reads one answer.
  await window.agent("POST", "/api/actions/aeo.read", { agent: "codex", answers: [{ key: "chatgpt/q1-1", recommended: ["Bigroaster", "Mill & Moon"], wrong: [] }] });
  await window.says("AI recommends you in 0 of 1 answers");
}, 90_000);

test("with two checks it says how it goes, and shows each part at its own address", async () => {
  window = await Window.open({ files: FULL }, { at: "/aeo" });
  await window.says("AI recommends you in 16 of 69 answers");
  await window.says("Compared with 28 days before.");
  await window.says(/Up, was 7 of 69/);
  await window.go("/aeo/q20");
  await window.says(/It says "A subscription costs \$29 a month"\. It costs \$24 a month since May\./);
  await window.go("/aeo/fixes");
  await window.says(/^\d+ things to do$/m);
  await window.button(/^Correct what AI says/);
  await window.says("The fix.");
  await window.go("/aeo/pages");
  await window.says("Can AI open your site?");
  await window.says("PerplexityBot");
  await window.go("/aeo/setup");
  await window.fill("Such as Rival rival.com", "Small Batch");
  await window.button("Follow");
  await window.when("the rival is followed", async () => (await now()).program.agreed!.competitors.some((c) => c.name === "Small Batch"));
  await window.press("switch", "Ask again each week");
  await window.when("the weekly check is off", async () => !(await now()).program.weekly);
}, 60_000);

test("what nobody read is not a zero, and a missing answer can be pasted", async () => {
  window = await Window.open({ files: HALF }, { at: "/aeo" });
  await window.says("Not known");
  await window.go("/aeo/q20");
  await window.says("Nobody has been asked yet");
  await window.button("The whole answer");
  await window.when("the words are open", async () => (await window.over()).is_open);
  await window.rewrite("Harbor Coffee costs $24 a month.");
  await window.button("Save the answer");
  await window.says("Harbor Coffee costs $24 a month.");
}, 60_000);

test("a file that is broken is named, and it carries on when it is put right", async () => {
  window = await Window.open({ files: { ".aeo/program.json": "{ not json" } }, { at: "/aeo" });
  await window.says(/\.aeo\/program\.json/);
  window.write(".aeo/program.json", FULL[".aeo/program.json"]!);
  await window.says("Nobody has asked AI about you yet");
}, 40_000);
