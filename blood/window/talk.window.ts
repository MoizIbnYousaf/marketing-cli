// The talk with the CMO in the window, pointing at a thing on any page, and words that are not sent yet. The jobs are
// those of `studio/tests/ui/talk.e2e.ts` and `point.e2e.ts`. What the CMO is given is asked from the store.

import { afterEach, expect, test } from "bun:test";
import type { AgentRequest } from "./types";
import { Seen, Window, type Part } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
const take = () => window.agent("POST", "/api/cmo/take", { agent: "codex", app: "Codex" });
const hears = () => window.agent<AgentRequest[]>("GET", "/api/agent-requests?state=open&agent=codex&wait=5");
const answers = (text: string, choices: string[] = [], to?: number) => window.agent("POST", "/api/actions/talk.answer", { agent: "codex", text, choices, to });
const FIELD = "Tell your CMO something";
const say = async (text: string) => { await window.press("field", FIELD); await window.type(text); await window.key("Enter"); };
const value = async (name: string) => (await window.find("field", name)).value;

test("each message says where it stands, from what the CMO really did", async () => {
  window = await Window.open();
  await take();
  await say("Can we post on Sundays too?");
  await window.find("group", "Can we post on Sundays too?");
  await window.says("Sent");
  expect(await value(FIELD)).toBe("");
  const [heard] = await hears();
  expect(heard!.text).toBe("Can we post on Sundays too?");
  await window.says("Seen");
  await window.agent("POST", "/api/actions/post.create", { agent: "codex", title: "Sunday", versions: [{ platform: "x", text: "Open on Sundays." }] });
  await window.says("Working");
  await answers("Yes. The first one is written.", [], heard!.id);
  await window.find("group", "Yes. The first one is written.");
  await window.says("Done");
}, 40_000);

test("the CMO asks, and one press answers it, also while the person types", async () => {
  window = await Window.open();
  await take();
  await window.press("field", FIELD);
  await window.type("I am wri");
  await answers("Which day is quiet in the shop?", ["Monday", "Tuesday"]);
  await window.find("button", "Tuesday");
  expect((await window.seen()).focus?.role).toBe("field");
  await window.type("ting");
  expect(await value(FIELD)).toBe("I am writing");
  await window.button("Tuesday");
  await window.none("button", "Monday");
  const [heard] = await hears();
  expect(heard!.text).toBe("Tuesday");
  expect(await value(FIELD)).toBe("I am writing");
}, 40_000);

test("a picture goes along, and only a picture", async () => {
  window = await Window.open();
  await take();
  window.write("notes.txt", "no picture");
  await window.button("Add a picture");
  await window.when("the panel is open", async () => (await window.over()).panel .startsWith("file png"));
  await window.panel(`file ${window.folder}/notes.txt`);
  await window.says("“notes.txt” cannot go along. PNG, JPEG, WebP or GIF pictures up to 10 MB can.");
  await Bun.write(`${window.folder}/cup.png`, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  await window.button("Add a picture");
  await window.panel(`file ${window.folder}/cup.png`);
  await window.find("button", /^Take out/);
  await say("Use this cup");
  const [heard] = await hears();
  expect(heard!.pictures).toHaveLength(1);
}, 40_000);

test("P points at a post, and the CMO hears which one and which words", async () => {
  window = await Window.open();
  await take();
  const { id } = await window.readyPost("Winter menu");
  const card = await window.card("Winter menu");
  await window.key("p");
    const words = await window.find("text", /Winter menu, in full/, card);
  await window.pressOn(words);
  const about = await window.find("group", /^About Winter menu/);
  await window.type("Name the soup");
  await window.key("Enter");
  await window.none("group", /^About /);
  const [heard] = await hears();
  expect(heard).toMatchObject({ text: "Name the soup", about: { page: "home", post: id } });
  expect(heard!.about!.words).toContain("in full");
  expect(Seen.named(about) || about.value).toBe(`About ${heard!.about!.label}`);
}, 40_000);

test("keys alone point too, Escape sends nothing, and the words are there again", async () => {
  window = await Window.open({ sample: true }, { at: "/rules" });
  await window.key("p");
  await window.key("Tab");
  await window.key("Enter");
  const about = await window.find("group", /^About /);
  await window.type("Say this shorter");
  await window.key("Escape");
  await window.none("group", /^About /);
  expect(await window.agent<AgentRequest[]>("GET", "/api/agent-requests?state=open")).not.toContainEqual(expect.objectContaining({ text: "Say this shorter" }));
  await window.key("p");
  await window.key("Tab");
  await window.key("Enter");
  await window.find("group", about.value);
  const field = (await window.seen()).all("field", /./, about)[0] as Part;
  expect(field.value).toBe("Say this shorter");
  expect(Seen.named(field)).not.toBe("");
}, 40_000);

test("words that were not sent are there after a crash, and a key is never written down", async () => {
  window = await Window.open({ sample: true });
  await window.press("field", FIELD);
  await window.type("Half a thought about the decaf");
  await window.when("they are on the disk", async () => (await kept()).includes("Half a thought about the decaf"));
  await window.kill();
  await window.run();
  await window.when("they stand there again", async () => (await value(FIELD)) === "Half a thought about the decaf");
  await window.press("field", FIELD);
  await window.key("a", "cmd");
  await window.type("sk-thisisonelongwordlikeakey0123456789");
  await window.when("nothing is kept", async () => !(await kept()).includes("decaf"));
  expect(await kept()).not.toContain("sk-this");
}, 60_000);
const kept = async (): Promise<string> => {
  const folder = `${process.env.E2E_FOLDER}/home/Library/Application Support/Marketing Studio`;
  const all = await Array.fromAsync(new Bun.Glob("unsent-*.json").scan(folder)).catch(() => []);
  return (await Promise.all(all.map((f) => Bun.file(`${folder}/${f}`).text()))).join("\n");
};
