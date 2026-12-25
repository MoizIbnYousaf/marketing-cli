// The window never waits: how long it needs for an answer while a program takes four seconds, and with 10,000 posts
// and 10,000 companies. What is measured is the time from a question at its door to the answer, asked again and
// again, so the longest one is the longest time that a key or a press would have to wait.

import { Database } from "bun:sqlite";
import { afterEach, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { many } from "../../studio/tests/ui/lead-project";
import { commandFolder } from "../../studio/tests/program";
import { Seen, Window } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
/** So long a hand may wait. An eye takes two pictures of a film that lie this far apart for one movement. */
const LONGEST = Number(process.env.WINDOW_PAUSE ?? 100);

/** Asks until `during` is over, and says how long the longest answer took. */
async function longest(what: string, during: () => Promise<unknown>): Promise<number> {
  const all: number[] = [];
  let over = false;
  const done = during().finally(() => { over = true; });
  while (!over) { all.push(await window.beat()); await new Promise((next) => setTimeout(next, 4)); }
  await done;
  all.sort((a, b) => b - a);
  const say = (ms: number | undefined) => `${(ms ?? 0).toFixed(1)} ms`;
  console.log(`${what}: ${all.length} answers, the longest took ${say(all[0])}, then ${all.slice(1, 4).map(say).join(", ")}, half of them ${say(all[Math.floor(all.length / 2)])}`);
  return all[0]!;
}

test("while a program takes four seconds, the window answers at once and a yes is written down", async () => {
  const ran = join(process.env.E2E_FOLDER!, "ran");
  const slow = commandFolder(join(process.env.E2E_FOLDER!, "slow"), `import { appendFileSync } from "node:fs";
appendFileSync(${JSON.stringify(ran)}, "started\\n");
await Bun.sleep(4_000);
appendFileSync(${JSON.stringify(ran)}, "over\\n");`);
  window = await Window.open({ env: { MKTG_CLI_ROOT: slow } });
  const { id } = await window.readyPost("Winter menu");
  await window.card("Winter menu");
  const times = (word: string): number => (existsSync(ran) ? readFileSync(ran, "utf8").split("\n").filter((line) => line === word).length : 0);
  await window.when("what opens with Studio is over", async () => times("started") === times("over"), 30_000);
  const before = times("started");
  const ms = await longest("A program of four seconds", async () => {
    await window.go("/accounts");
    await window.when("the slow program runs", async () => times("started") > before);
    await window.go("/");
    await window.button("Approve", await window.card("Winter menu"));
    await window.when("the store has the yes", async () => (await window.post(id)).approvedAt !== null);
    expect(times("over")).toBe(before);
    await window.when("the program is over", async () => times("over") > before, 20_000);
  });
  expect(ms).toBeLessThan(LONGEST);
}, 60_000);

test("10,000 posts", async () => {
  window = await Window.open({ sample: true });
  await window.stop();
  const db = new Database(join(window.folder, "marketing.db"));
  const names = (table: string) => db.query<{ name: string }, []>(`PRAGMA table_info(${table})`).all().map((c) => c.name).join(", ");
  const [posts, versions] = [names("posts"), names("post_versions")];
  const from = db.query<{ n: number }, []>("SELECT max(id) n FROM posts").get()!.n;
  db.transaction(() => {
    db.run(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10000)
      INSERT INTO posts (${posts}) SELECT ${posts.replace(/^id/, "i + 100000")} FROM n JOIN posts p ON p.id = 1 + i % ${from}`);
    db.run(`INSERT INTO post_versions (${versions}) SELECT ${versions.replace(/^post_id/, "p.id").replace("updated_at", "v.updated_at")} FROM posts p JOIN post_versions v ON v.post_id = 1 + (p.id - 100000) % ${from} WHERE p.id > 100000`);
  })();
  const all = db.query<{ n: number }, []>("SELECT count(*) n FROM posts").get()!.n;
  db.close();
  expect(all).toBeGreaterThan(10_000);
  await window.run();
  // How long it takes to open is a number of its own. The pauses count from there.
  console.log(`Opening with ${all} posts, until it answers: ${(await window.beat()).toFixed(0)} ms`);
  const ms = await longest("10,000 posts", async () => {
    for (const at of ["/", "/posts", "/calendar", "/posts/100001", "/"]) {
      await window.go(at);
      await window.when(`${at} is drawn`, async () => (await window.seen()).told.window.waits === 0, 30_000);
    }
    // It joins at the end of 1,500 others, so what shows it at once is their number.
    const waiting = async () => Seen.named(await window.find("button", /^Needs you/));
    const before = await waiting();
    await window.readyPost("One more");
    await window.when("one more waits", async () => (await waiting()) !== before);
  });
  expect(ms).toBeLessThan(LONGEST);
}, 120_000);

test("10,000 companies", async () => {
  window = await Window.open({ files: many(10_000) });
  console.log(`Opening with 10,000 companies, until it answers: ${(await window.beat()).toFixed(0)} ms`);
  const ms = await longest("10,000 companies", async () => {
    await window.go("/leads/all");
    // Who fits stands first. No Amber sells online, so none of them is in sight.
    await window.when("the table is drawn", async () => { const seen = await window.seen(); return seen.all("group", /^10,000 companies/).length === 1 && seen.words.includes("Blue Bakery"); });
    for (let i = 0; i < 12; i++) await window.events([[3, 0, 700 * 16, 500 * 16], [6, 0, 0, -4_000 * 16]]);
  });
  expect(ms).toBeLessThan(LONGEST);
}, 90_000);
