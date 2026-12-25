// Posts in the window: opening, the keys, words, approval, and old words. The jobs are those of
// `studio/tests/ui/posts.e2e.ts` and `change-open.e2e.ts`. After each decision the store is asked.

import { afterEach, expect, test } from "bun:test";
import { inDays, later, Window } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
const becomes = (id: number, status: string) => window.when(`post ${id} is ${status}`, async () => (await window.post(id)).status === status);

test("a post opens from Home, and the keys go through the list", async () => {
  window = await Window.open();
  await window.readyPost("First", inDays(1));
  await window.readyPost("Second", inDays(2));
  await window.button(/^LinkedIn First/, await window.card("First"));
  await window.says("First, in full.", await window.card("First"));
  await window.button("Next post");
  await window.says("Second, in full.", await window.card("Second"));
  await window.key("k");
  await window.card("First");
  await window.key("Escape");
  await window.find("text", /^Good /);
}, 30_000);

test("each tab of the sample shop has its posts, with the first one open", async () => {
  window = await Window.open({ sample: true }, { at: "/posts" });
  for (const name of ["In progress", "Closed", "Needs you"]) {
    const list = await window.find("scroll", "Posts");
    await window.button(new RegExp(`^${name}, \\d+$`), list);
    const tab = await window.when(`${name} is chosen`, async () => (await window.seen()).all("button", new RegExp(`^${name}, `), list).find((p) => p.is_chosen));
    const rows = (await window.seen()).all("button", /./, list).filter((p) => p.h === 62);
    expect(rows.length).toBe(Number(/\d+/.exec(tab.value)![0]));
    expect(rows[0]!.is_chosen).toBe(true);
  }
}, 30_000);

test("every key works on the page of a post, and the store has each decision", async () => {
  window = await Window.open();
  const { id } = await window.readyPost("Winter menu");
  await window.go(`/posts/${id}`);
  await window.says("Winter menu, in full.", await window.card("Winter menu"));
  await window.key("e");
  await window.when("the words are open", async () => (await window.over()).is_open);
  expect((await window.over()).words).toBe("Winter menu, in full.");
  await window.panel("drop");
  await window.key("f");
  await window.when("the field has the keyboard", async () => (await window.seen()).focus?.role === "field");
  await window.key("Escape");
  await window.key("a");
  await becomes(id, "scheduled");
  await window.key("z");
  await becomes(id, "needs_you");
  await later();
  await window.key("s");
  await becomes(id, "idea");
}, 30_000);

test("words are changed where they stand, and the store has them", async () => {
  window = await Window.open();
  const { id } = await window.readyPost("Winter menu");
  await window.go(`/posts/${id}`);
  await window.card("Winter menu");
  await window.key("e");
  await window.when("the words are open", async () => (await window.over()).is_open);
  await window.rewrite("The winter menu is here.");
  await window.button("Save", await window.card("Winter menu"));
  await window.when("the store has them", async () => (await window.post(id)).versions[0]!.text === "The winter menu is here.");
  expect((await window.post(id)).versions[0]!.editedBy).toBe("you");
}, 30_000);

test("a word from here starts the work, and shows in the story", async () => {
  window = await Window.open();
  const { id } = await window.readyPost("Winter menu");
  await window.go(`/posts/${id}`);
  await window.press("field", /Reply to steer your CMO/);
  await window.type("Make it shorter");
  await window.key("Enter");
  await window.says("Make it shorter", await window.card("Winter menu"));
  await becomes(id, "working");
  expect((await window.agent<{ text: string }[]>("GET", "/api/agent-requests?state=open")).map((r) => r.text)).toEqual(["Make it shorter"]);
}, 30_000);

const QUESTION = "It can go out as it is, or wait for the change you asked for.";
async function wantsAChange(where: (id: number) => string): Promise<number> {
  window = await Window.open();
  const { id } = await window.readyPost("Winter menu");
  await window.agent("POST", "/api/cmo/take", { agent: "codex", app: "Codex" });
  await window.go(where(id));
  await window.button("Feedback", await window.card("Winter menu"));
  await window.when("the field has the keyboard", async () => (await window.seen()).focus?.role === "field");
  await window.type("Say how much a bowl costs");
  await window.key("Enter");
  await window.when("the change is open", async () => (await window.post(id)).changeOpen);
  return id;
}

for (const [where, path] of [["the card", () => "/"], ["the page", (id: number) => `/posts/${id}`]] as const) test(`old words go out from ${where} only after the question`, async () => {
  const id = await wantsAChange(path);
  const post = await window.card("Winter menu");
  await later();
  // Two quick presses are one: the question must be read.
  await window.button("Approve", post);
  await window.key("a");
  await window.says(QUESTION, post);
  await window.says("Winter menu, in full.", post);
  expect((await window.post(id)).approvedAt).toBeNull();
  await window.when("the keyboard is on Wait", async () => (await window.focus()) === "Wait for it");
  await later();
  await window.key("Enter");
  await window.when("the question is gone", async () => !(await window.seen()).words.includes(QUESTION));
  expect(await window.post(id)).toMatchObject({ approvedAt: null, changeOpen: true });
  await later();
  await window.button("Approve", post);
  await window.says(QUESTION, post);
  await later();
  await window.button("Approve as it is", post);
  await becomes(id, "scheduled");
  expect((await window.post(id)).changeOpen).toBe(false);
  expect(await window.agent<unknown[]>("GET", "/api/agent-requests?state=open")).toEqual([]);
}, 40_000);

test("the question goes when the new words come, and Approve is one press again", async () => {
  const id = await wantsAChange(() => "/");
  const post = await window.card("Winter menu");
  await later();
  await window.button("Approve", post);
  await window.says(QUESTION, post);
  await window.agent("PATCH", `/api/posts/${id}`, { agent: "codex", versions: [{ platform: "linkedin", text: "A bowl is six dollars." }] });
  await window.agent("POST", `/api/posts/${id}/ready`, { agent: "codex" });
  await window.says("A bowl is six dollars.", post);
  expect((await window.seen()).words).not.toContain(QUESTION);
  await later();
  await window.button("Approve", post);
  await becomes(id, "scheduled");
  expect((await window.post(id)).versions[0]!.text).toBe("A bowl is six dollars.");
}, 40_000);

test("a post is approved from the list only after it was opened", async () => {
  window = await Window.open();
  const first = await window.readyPost("First", inDays(1));
  const second = await window.readyPost("Second", inDays(2));
  await window.go(`/posts/${second.id}`);
  await window.card("Second");
  const list = await window.find("scroll", "Posts");
  expect((await window.seen()).all("button", "Approve First")).toEqual([]);
  await window.button(/LinkedIn (Not opened yet )?First/, list);
  await window.card("First");
  const row = await window.find("button", /LinkedIn (Not opened yet )?Second/, list);
  await window.point(row.x + 40, row.y + 30);
  await window.button("Approve Second", list);
  await becomes(second.id, "scheduled");
  expect((await window.post(first.id)).status).toBe("needs_you");
}, 30_000);
