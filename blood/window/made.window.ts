// What the CMO made, in the window: the list, a page in the Mac's own web view, and what is said about a part of it.
// The jobs are those of `studio/tests/ui/made.e2e.ts`. A page needs the real window, which nobody sees; the list does not.

import { afterEach, expect, test } from "bun:test";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { AgentRequest, MadeOpen } from "./types";
import { Window, type Part } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
const PAGE = "marketing/site/index.html", POSTER = "marketing/Winter poster.svg", ASK = "What should change here?";
/** The head is as high as the page is wide in parts, so it is found at the same place in any window. */
const page = (head = "Fresh beans every Friday", more = "") => `<!doctype html><title>Harbor Coffee</title><style>body { margin: 0; font: 24px system-ui } header { height: 400px } h1 { margin: 0; height: 300px; background: #dcebe2 } a { display: block; height: 100px } section { height: 1600px }</style><header><h1>${head}</h1><a href="https://harborcoffee.example/order">Order a bag</a></header><section><p>${"Roasted on Thursday. ".repeat(4)}</p>${more}</section>`;
const poster = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500"><rect width="800" height="500" fill="#dcebe2"/></svg>`;
const home = () => join(process.env.E2E_FOLDER!, "home");
const hears = () => window.agent<AgentRequest[]>("GET", "/api/agent-requests?state=open&agent=codex");
const idOf = async (path: string): Promise<string> => (await window.agent<{ made: { id: string; path: string }[] }>("GET", "/api/made")).made.find((m) => m.path === path)!.id;
const now = async (path: string): Promise<MadeOpen> => window.agent("GET", `/api/made/${await idOf(path)}`);
async function open(path: string, unseen = true): Promise<string> {
  window = await Window.open({ files: { [PAGE]: page(), [POSTER]: poster } }, { unseen });
  await window.agent("POST", "/api/cmo/take", { agent: "codex", app: "Codex" });
  const id = await idOf(path);
  await window.go(`/made/${id}`);
  return id;
}
/** The page can be spoken to: only then does the line say that it can be pressed. */
const ready = () => window.says("Press any part to say what should change.");
/** The place where it lies in the window. */
const stage = async (): Promise<Part> => window.find(null, "What your CMO made");
async function pressPart(name: RegExp, x: number, y: number): Promise<Part> {
  const { x: left, y: top } = await stage();
  return window.when(`the field about ${name}`, async () => {
    await window.pressAt(left + x, top + y);
    await new Promise((next) => setTimeout(next, 150));
    return (await window.seen()).all("group", name)[0];
  });
}

test("everything stands in the list, and one press opens it", async () => {
  window = await Window.open({ files: { [PAGE]: page(), [POSTER]: poster } });
  await window.go("/made");
  await window.says("1 page and 1 picture");
  await window.press("button", /^Harbor Coffee, Page, Today/);
  await window.find("button", "Try");
  await window.button("Back to everything made for you");
  rmSync(join(window.folder, PAGE));
  rmSync(join(window.folder, POSTER));
  await window.says("Nothing here yet");
  await window.says("Every page, picture and video your CMO makes opens here.");
}, 40_000);

test("press a part, say what should change, and it comes back changed", async () => {
  await open(PAGE);
  await ready();
  await window.when("it counts as seen", async () => { const m = await now(PAGE); return m.seen === m.version; });
  await pressPart(/^About “Heading/, 60, 60);
  await window.type("Say that we roast on Thursday");
  await window.key("Enter");
  await window.none("field", ASK);
  await window.find("button", "You said 1 thing");
  const [heard] = await hears();
  expect(heard).toMatchObject({ text: "Say that we roast on Thursday", about: { words: "Fresh beans every Friday", made: { file: PAGE, selector: "h1", nth: 0 } } });
  window.write(PAGE, page("Roasted on Thursday, yours on Friday"));
  await window.button("Your CMO changed 1 thing");
  await window.agent("POST", "/api/actions/talk.answer", { agent: "codex", to: heard!.id, text: "Done. The headline says it now." });
  await window.press("button", "Show Heading in the page");
  await window.button("Before");
  await window.says(/This is how it was on/);
  await window.button("Now");
  await window.button("Got it");
  await window.none("button", /^Your CMO changed/);
  const after = await now(PAGE);
  expect(after.seen).toBe(after.version);
  await window.button("You said 1 thing");
  await window.says("Done. The headline says it now.");
}, 60_000);

test("words that were not sent stand beside the same part after the window was ended", async () => {
  const id = await open(PAGE);
  await ready();
  await pressPart(/^About “Heading/, 60, 60);
  await window.type("Say that we ro");
  await window.when("they are kept", async () => (await window.find("field", ASK)).value === "Say that we ro");
  await new Promise((next) => setTimeout(next, 700));
  await window.kill();
  await window.run();
  await window.go(`/made/${id}`);
  await window.when("they are there again", async () => (await window.find("field", ASK)).value === "Say that we ro");
}, 60_000);

test("Try leaves the page to itself, and a link says where it leads", async () => {
  await open(PAGE);
  await ready();
  await window.button("Try");
  await window.says("Try it as a visitor would. Type nothing secret.");
  const { x, y } = await stage();
  await window.when("the link says where it leads", async () => { await window.pressAt(x + 40, y + 240); await new Promise((next) => setTimeout(next, 200)); return (await window.seen()).words.includes("This leads to harborcoffee.example"); });
  expect((await window.seen()).all("field", ASK)).toEqual([]);
  await window.button("Open it");
  expect((await window.over()).browsed).toEqual(["https://harborcoffee.example/order"]);
}, 60_000);

test("a picture has places instead of parts", async () => {
  await open(POSTER, false);
  await window.says("Press the place that should change.");
  const still = await window.find("group", /Press the place that should change/);
  await window.pressOn(still);
  await window.find("group", "About “Picture, 50% from the left, 50% from the top”");
  await window.type("Brighter here");
  await window.key("Enter");
  await window.find("button", "You said 1 thing");
  expect((await hears())[0]).toMatchObject({ text: "Brighter here", about: { label: "Picture, 50% from the left, 50% from the top", made: { file: POSTER } } });
}, 40_000);

test("all of it, onto the website, and the file itself", async () => {
  await open(PAGE, false);
  await window.button("Say something about all of it");
  await window.type("Calmer, please");
  await window.key("Escape");
  await window.none("field", ASK);
  await window.button("Say something about all of it");
  expect((await window.find("field", ASK)).value).toBe("Calmer, please");
  await window.key("Escape");
  await window.button("Put it on your website");
  await window.none("button", "Put it on your website");
  expect((await hears())[0]!.text).toStartWith("Please put this page on my website.");
  mkdirSync(join(home(), "Downloads"), { recursive: true });
  await window.press(null, "More");
  await window.button("Save the file");
  await window.says("Saved to your downloads.");
  const saved = join(home(), "Downloads", "index.html");
  expect(readFileSync(saved, "utf8")).toBe(page());
}, 40_000);
