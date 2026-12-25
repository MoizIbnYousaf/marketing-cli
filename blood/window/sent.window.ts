// What becomes of a post after the yes, decided in the window: its day, taking it back, sending it oneself, one that
// may be out already, and what happens when the window ends in the middle or its folder is closed. The jobs come from
// `hold`, `by-hand`, `unsure` and `posts.e2e.ts`. What counts is always what the store says afterwards, and what
// reached the stand-in for Slack.

import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { chmodSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { PLATFORM_PORT } from "../../studio/tests/ui/ports";
import { inDays, later, Window } from "./window";

let window: Window;
const HERE = `http://127.0.0.1:${PLATFORM_PORT}`;
/** Every post that reached Slack. */
const got: string[] = [];
/** How many of the next ones get an answer that says nothing. */
let unclear = 0;
const slack = createServer((req, res) => {
  const parts: Buffer[] = [];
  req.on("data", (part: Buffer) => parts.push(part));
  req.on("end", () => {
    const sent = Buffer.concat(parts).toString();
    const say = (status: number, body: string) => res.writeHead(status, { "Content-Type": "text/plain" }).end(body);
    if (sent === "{}") return say(400, "no_text");
    got.push(sent);
    return unclear-- > 0 ? say(502, "bad gateway") : say(200, "ok");
  });
});
beforeAll(() => new Promise<void>((done) => { slack.listen(PLATFORM_PORT, "127.0.0.1", done); }));
beforeEach(() => { got.length = 0; unclear = 0; });
afterEach(async () => { await window.stop(); });
afterAll(() => { slack.closeAllConnections(); slack.close(); });

const SLACK = { id: "slack:T0001/B0001", platform: "slack", name: "#launches", connectedAt: "2026-12-01T09:00:00.000Z", signInUntil: null, facts: { workspace: "T0001", link: "B0001" }, secrets: { key: "madeUpSlackLink0123" } };
/** A window for a project whose Slack was connected before. */
async function withSlack(undoSeconds = 1): Promise<void> {
  window = await Window.open({ undoSeconds, env: { MKTG_SLACK_API: HERE } });
  await window.stop();
  window.keepAccounts(SLACK);
  await window.run();
}
const words = (platform: string, dueAt?: string) => ({ ...(dueAt ? { dueAt } : {}), versions: [{ platform, text: "The winter menu is here." }] });
const inSeconds = (n: number): string => new Date(Date.now() + n * 1_000).toISOString();
const state = async (id: number) => (await window.post(id)).delivery[0]?.state;
const becomes = (id: number, what: string) => window.when(`post ${id} is ${what}`, async () => (await window.post(id)).status === what, 20_000);
/** Later than a second press by accident. */
const press = async (name: string): Promise<void> => { await later(); await window.button(name, await window.card("Winter menu")); };

test("the day is changed on the Mac's own calendar, and closing it leaves it as it was", async () => {
  window = await Window.open();
  const { id, dueAt } = await window.readyPost("Winter menu", inDays(3));
  await window.go(`/posts/${id}`);
  const open = async () => {
    await window.button(/^Change the date/, await window.card("Winter menu"));
    await window.when("the calendar is open", async () => (await window.over()).panel === `day ${Math.floor(Date.parse(dueAt!) / 1_000)}`);
  };
  await open();
  await window.panel("day");
  await later();
  expect((await window.post(id)).dueAt).toBe(dueAt);
  await open();
  await window.panel(`day ${new Date(2031, 4, 6, 9, 30).getTime() / 1_000}`);
  await window.when("the store has the day", async () => Date.parse((await window.post(id)).dueAt!) === new Date(2031, 4, 6, 9, 30).getTime());
  await window.find("button", /^Change the date: .*:30/);
}, 40_000);

test("feedback on a post that is on its way takes it back, and Undo lets it go out after all", async () => {
  await withSlack();
  const { id } = await window.readyPost("Winter menu", words("slack"));
  await window.go(`/posts/${id}`);
  await press("Approve");
  await window.when("it waits here for its time", async () => (await state(id)) === "handed_over", 20_000);
  await press("Feedback");
  await window.when("the field has the keyboard", async () => (await window.seen()).focus?.role === "field");
  await window.type("Say six dollars");
  await window.key("Enter");
  await becomes(id, "working");
  expect(await window.post(id)).toMatchObject({ approvedAt: null, delivery: [{ state: "none" }] });
  expect((await window.agent<{ text: string }[]>("GET", "/api/agent-requests?state=open")).map((r) => r.text)).toEqual(["Say six dollars"]);
  await press("Undo");
  await window.when("it waits here again", async () => (await state(id)) === "handed_over", 20_000);
  expect(await window.agent<unknown[]>("GET", "/api/agent-requests?state=open")).toEqual([]);
  expect(got).toEqual([]);
}, 60_000);

test("a post they send themselves: its page opens, it takes the link, and nothing is sent from here", async () => {
  window = await Window.open({ undoSeconds: 0.5 });
  const { id } = await window.readyPost("Winter menu", words("linkedin", inSeconds(3)));
  await window.go("/");
  await press("Approve");
  await window.when("it is their turn", async () => (await window.post(id)).delivery[0]?.needs === "post", 20_000);
  await window.when("its time has come", async () => (await window.seen()).all("button", "Open in LinkedIn")[0], 15_000);
  await press("Open in LinkedIn");
  await window.when("its page is open", async () => window.opened().length > 0);
  expect(window.opened()).toEqual([expect.stringContaining("https://www.linkedin.com/")]);
  await window.fill(/link to your post/i, "www.linkedin.com/posts/winter-menu");
  await press("It is out");
  await window.when("the store has it", async () => (await state(id)) === "sent");
  expect(await window.post(id)).toMatchObject({ status: "posted", delivery: [{ state: "sent", url: "https://www.linkedin.com/posts/winter-menu" }] });
}, 60_000);

test("before its day it can be left out, with a second press", async () => {
  window = await Window.open({ undoSeconds: 0.5 });
  const { id } = await window.readyPost("Winter menu", { ...inDays(3), ...words("linkedin") });
  await window.go(`/posts/${id}`);
  await press("Approve");
  await window.when("it can be opened", async () => (await window.seen()).all("button", "Open in LinkedIn")[0], 20_000);
  await press("Open in LinkedIn");
  await press("Back");
  await press("Leave it out");
  await later();
  expect((await window.post(id)).status).toBe("scheduled");
  await press("Leave it out");
  await becomes(id, "idea");
}, 60_000);

test("one that may be out is never sent twice by itself, and goes out again only after they looked", async () => {
  await withSlack();
  unclear = 1;
  const { id } = await window.readyPost("Winter menu", words("slack", inSeconds(3)));
  await window.go(`/posts/${id}`);
  await press("Approve");
  await window.when("they are asked", async () => (await window.seen()).words.includes("This may be out. Look on Slack, then say if it is there."), 25_000);
  expect(got).toHaveLength(1);
  await press("Not there");
  await press("Send it");
  await becomes(id, "posted");
  expect(got).toHaveLength(2);
}, 60_000);

test("a window that is ended in the middle of a yes: the store has it whole or not at all, and it goes out once", async () => {
  await withSlack(0.3);
  for (let n = 0; n < 4; n++) {
    got.length = 0;
    const title = `Menu ${n}`;
    const { id } = await window.readyPost(title, words("slack", inSeconds(2)));
    await window.go(`/posts/${id}`);
    await window.card(title);
    await later();
    const pressed = window.button("Approve", await window.card(title)).catch(() => {});
    await new Promise((done) => setTimeout(done, 40 + 90 * n));
    await window.kill();
    await pressed;
    await window.run();
    const { status, approvedAt } = await window.post(id);
    expect([status === "needs_you", approvedAt === null]).toEqual(status === "needs_you" ? [true, true] : [false, false]);
    if (status !== "needs_you") {
      await window.when("it is out, or they are asked", async () => ["sent", "unclear", "failed"].includes((await state(id)) ?? ""), 30_000);
      await later();
    }
    expect(got.length).toBeLessThanOrEqual(1);
  }
}, 160_000);

test("a yes and new words in the same moment: only words that they saw go out", async () => {
  window = await Window.open();
  for (let n = 0; n < 6; n++) {
    const title = `Menu ${n}`;
    const { id, rev } = await window.readyPost(title);
    await window.go(`/posts/${id}`);
    await window.says(`${title}, in full.`, await window.card(title));
    await later();
    const agent = window.agent("POST", "/api/actions/post.words", { agent: "codex", id, rev, platform: "linkedin", text: "Nobody read this." }).catch(() => {});
    await Promise.all([window.key("a"), agent]);
    await later();
    await window.when("nothing is on its way", async () => (await window.seen()).told.window.waits === 0);
    const post = await window.post(id);
    if (post.approvedAt !== null) expect(post.versions[0]!.text).toBe(`${title}, in full.`);
  }
}, 80_000);

test("a folder that takes nothing says so, and what they typed stays", async () => {
  window = await Window.open();
  const { id } = await window.readyPost("Winter menu");
  await window.go(`/posts/${id}`);
  await window.card("Winter menu");
  const all = [window.folder, ...["marketing.db", "marketing.db-wal", "marketing.db-shm"].map((f) => join(window.folder, f))];
  for (const one of all) chmodSync(one, one === window.folder ? 0o500 : 0o400);
  try {
    await window.key("e");
    await window.when("the words are open", async () => (await window.over()).is_open);
    await window.rewrite("The winter menu is here.");
    await window.button("Save", await window.card("Winter menu"));
    await later();
    await window.when("the answer is there", async () => (await window.seen()).told.window.waits === 0);
  } finally { for (const one of all) chmodSync(one, one === window.folder ? 0o700 : 0o600); }
  const seen = await window.seen();
  const stored = (await window.post(id)).versions[0]!.text;
  // An open file goes on taking what comes. Either it is kept, or the words stand there still and it says why.
  if (stored !== "The winter menu is here.") expect(seen.told.over.words).toBe("The winter menu is here.");
}, 40_000);
