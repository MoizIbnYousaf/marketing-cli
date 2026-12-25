// Brand and Plan in the window: words changed where they are read, what the CMO changed, and what happens when both
// write in one line. The jobs are those of `studio/tests/ui/brand.e2e.ts` and `changed.e2e.ts`. After each decision the
// files are read.

import { afterEach, expect, test } from "bun:test";
import { AUDIENCE, FULL, VOICE } from "../../studio/tests/ui/brand-project";
import { PLANNED } from "../../studio/tests/ui/plan-project";
import { later, Window } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
const brand = async (): Promise<void> => {
  window = await Window.open({ files: FULL }, { at: "/brand", high: 2_400 });
  await window.says("Quiet enough for a sleeping child");
  await window.when("the first look is written down", async () => window.readText(".mktg/seen.json").includes('"brand"'));
};
const has = (file: string, words: string | RegExp) => window.when(`${file} has ${words}`, async () => { const text = window.readText(file); return typeof words === "string" ? text.includes(words) : words.test(text); });
/** Opens a line and puts these words in it. */
const write = async (line: RegExp, words: string): Promise<void> => {
  await window.button(line);
  await window.when("the words are open", async () => (await window.over()).is_open);
  await window.rewrite(words);
};
const change = (file: string, was: string, text: string) => window.agent("POST", "/api/actions/brand.line", { agent: "codex", file, was, text });

test("before anything is known it asks the CMO once, and what is written in the folder shows by itself", async () => {
  window = await Window.open({}, { at: "/brand" });
  await window.says("Who are you?");
  await window.button("Ask your CMO to write it");
  await window.says("On your CMO's list");
  expect(await window.agent<unknown[]>("GET", "/api/agent-requests?state=open")).toHaveLength(1);
  window.write("brand/positioning.md", FULL["brand/positioning.md"]!);
  await window.find("button", /: One grinder for life$/);
}, 40_000);

test("a guess is made certain with one press, and the file says who said so", async () => {
  await brand();
  await window.button("That is right", await window.find("group", "Who it is for"));
  await has("brand/audience.md", /\(from: you, /);
}, 40_000);

test("words are changed with the keyboard, Escape puts them back, and a line goes with a second press", async () => {
  await brand();
  const who = /^Who: People who make filter coffee at home$/;
  await write(who, "Something else");
  await window.panel("drop");
  await window.find("button", who);
  await write(who, "People with a hand and a kettle");
  await window.panel("save");
  await has("brand/audience.md", /\*\*Who:\*\* People with a hand and a kettle \(from: you, /);
  await write(/game changer/, "");
  await window.panel("drop");
  const line = await window.still("button", /game changer/);
  await window.point(line.x + 20, line.y + 5);
  const out = await window.when("the line can go", async () => (await window.seen()).all("button", "Take it out").find((p) => p.y > line.y && p.y < line.y + 60));
  await window.pressOn(out);
  await later();
  await window.button("Yes, take it out");
  await window.none("button", /game changer/);
  expect(window.readText("brand/voice-profile.md")).not.toContain("game changer");
}, 40_000);

test("on the card: nothing is written over unseen, and Keep mine puts theirs there", async () => {
  await brand();
  await write(/^Who: /, "People with a hand and a kettle");
  window.terminal("start", "change", "--input", JSON.stringify({ for: "Families who camp", said: "it is for families" }));
  await window.says(/Your CMO changed this meanwhile:\s+Families who camp/);
  // Leaving it does not put theirs over the CMO's.
  await window.panel("left");
  await later();
  expect(window.readText("brand/audience.md")).toContain("Families who camp");
  await window.button("Keep mine");
  await has("brand/audience.md", /People with a hand and a kettle \(from: you, /);
  await window.none("button", "Keep mine");
}, 40_000);

test("a line beyond the card: both are there, and the person says which", async () => {
  await brand();
  await write(/Electric grinders wake the house/, "Electric ones wake us");
  window.write("brand/audience.md", AUDIENCE.replace("Electric grinders wake the house", "Every grinder wakes the house"));
  await window.says(/Your CMO changed this meanwhile:\s+Every grinder wakes the house/);
  expect((await window.over()).words).toBe("Electric ones wake us");
  await window.panel("save");
  await has("brand/audience.md", /Electric ones wake us \(from: you, /);
  await write(/Electric ones wake us/, "Not this");
  window.write("brand/audience.md", AUDIENCE.replace("Electric grinders wake the house", "Loud mornings"));
  await window.says(/Your CMO changed this meanwhile:\s+Loud mornings/);
  await window.panel("left");
  await window.button("Take that one");
  await window.find("button", /Loud mornings$/);
  expect((await window.seen()).words).not.toContain("meanwhile");
  expect(window.readText("brand/audience.md")).not.toContain("Not this");
}, 40_000);

test("a line that is taken out: the words go on no other line, and are said once more", async () => {
  await brand();
  const lines = async () => (await window.seen()).all("button", /^Never say: /).map((p) => p.value);
  const [first, ...others] = await lines();
  await write(new RegExp(`^${first!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "Do not say cheap");
  await change("voice-profile.md", first!.replace("Never say: ", ""), "");
  await window.says(/The line you wrote on is gone, so yours was not saved: "Do not say cheap"/);
  expect(await lines()).toEqual(others);
  expect(window.readText("brand/voice-profile.md")).not.toContain("cheap\"");
}, 40_000);

test("a refusal says why, and the words stay to be put right", async () => {
  await brand();
  await write(/^Primary: /, "seagreenish");
  await window.panel("save");
  await window.says(/not a colour. Write it like #0f766e/);
  await window.find("button", "Primary: seagreenish");
  await window.says("Not saved yet");
  await window.button("Put it back");
  await window.none("button", "Primary: seagreenish");
}, 40_000);

test("the yes is the person's, and what an agent changes afterwards is a guess by it", async () => {
  await brand();
  await window.button("Yes, this is us");
  await window.says(/You said yes to this on/);
  await change("positioning.md", "One grinder for life", "A grinder for your children too");
  await window.says(/A guess by codex/);
}, 40_000);

test("everything can start again after a second press", async () => {
  await brand();
  await window.button("Empty the brand");
  await later();
  expect(window.readText("brand/positioning.md")).toContain("Harbor");
  await window.button("Yes, empty them all");
  await window.when("the files are empty", async () => !window.readText("brand/positioning.md").includes("Harbor"));
}, 40_000);

test("what an agent wrote into the brand stands above it until they have seen it, and their own words are no news", async () => {
  await brand();
  expect((await window.seen()).words).not.toContain("since you last looked");
  window.write("brand/voice-profile.md", VOICE.replace("A craftsman who does not boast", "A neighbour who does not boast"));
  await window.says("Your CMO changed 1 thing since you last looked");
  await window.find("group", "Gone: craftsman");
  await window.find("group", "New: neighbour");
  await write(/Electric grinders wake the house/, "Loud mornings");
  await window.panel("save");
  await has("brand/audience.md", "Loud mornings");
  await write(/^In one line: /, "Grinders for quiet mornings");
  await window.panel("save");
  await has("brand/positioning.md", "Grinders for quiet mornings");
  await window.go("/");
  await window.go("/brand");
  await window.says("Your CMO changed 1 thing since you last looked");
  await window.button("Got it");
  await window.when("nothing is new", async () => !(await window.seen()).words.includes("since you last looked"));
  await window.when("the store knows it", async () => (await window.agent<{ changes: unknown[] }>("GET", "/api/changes?of=brand")).changes.length === 0);
}, 40_000);

test("what the CMO changed in the plan stands above it until they have seen it", async () => {
  window = await Window.open({ files: PLANNED }, { at: "/plan" });
  await window.when("the first look is written down", async () => window.readText(".mktg/seen.json").includes('"plan"'));
  window.write("marketing/growth.json", PLANNED["marketing/growth.json"]!.replace("Call the five who left", "Write to the five who left"));
  await window.says("Your CMO changed 1 thing since you last looked");
  await window.find("group", "New: Write to");
  await window.button("Got it");
  await window.when("nothing is new", async () => !(await window.seen()).words.includes("since you last looked"));
}, 40_000);

test("a card says that the CMO changed the words after the person last did something, and which", async () => {
  window = await Window.open();
  const { id } = await window.readyPost("Winter hours", { versions: [{ platform: "linkedin", text: "We are open from nine to five.\n\nCome in and try the new beans." }] });
  const words = async (text: string) => { const { rev } = await window.post(id); await window.agent("POST", "/api/actions/post.words", { agent: "codex", id, rev, platform: "linkedin", text }); };
  await words("We are open from eight to five.\n\nCome in and try the new beans.");
  const card = await window.card("Winter hours");
  await window.says(/from eight to five/, card);
  expect((await window.seen()).words).not.toContain("Changed since");
  await window.button("Feedback", card);
  await window.when("the field has the keyboard", async () => (await window.seen()).focus?.role === "field");
  await window.type("Open earlier");
  await window.key("Enter");
  await window.when("the change is open", async () => (await window.post(id)).changeOpen);
  await words("We are open from seven to five.\n\nCome in and try the new beans.");
  await words("We are open from seven to six.\n\nCome in and try the new beans.");
  await window.agent("POST", `/api/posts/${id}/ready`, { agent: "codex" });
  await window.says(/Changed since you last read it/, card);
  await window.button("See what changed", card);
  for (const name of ["Gone: eight", "New: seven", "Gone: five.", "New: six."]) await window.find("group", name, card);
  await window.button("See what changed", card);
  await window.none("group", "New: seven", card);
}, 40_000);
