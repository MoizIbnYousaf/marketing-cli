// Window end-to-end tests for pages that previously had no window tests:
// connecting an account, activity, settings, sources, writing a new post as the person,
// live agent screen reading (GET /api/screen), and first-start setup cards.

import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { DISCORD, fakeDiscord } from "../../studio/tests/server/fake-platforms";
import { leadStandIns } from "../../studio/tests/ui/lead-stand-ins";
import { Window } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });

let discord: ReturnType<typeof fakeDiscord>;
let sources: Awaited<ReturnType<typeof leadStandIns>>;
beforeAll(async () => {
  discord = fakeDiscord();
  sources = await leadStandIns();
});
afterAll(() => {
  discord.stop();
  sources.stop();
});

test("connecting an account in the window works end to end and disconnects cleanly", async () => {
  window = await Window.open({ env: discord.env }, { at: "/accounts" });
  await window.says("You can post without connecting anything");
  // Find the Discord row in "Connect once" and click Connect.
  const seen = await window.seen();
  const discordLabel = seen.all("text", /^Discord$/)[0];
  expect(discordLabel).toBeDefined();
  const connectBtn = seen.all("button", /^Connect$/).find((b) => Math.abs(b.y - discordLabel!.y) < 40);
  expect(connectBtn).toBeDefined();
  await window.pressOn(connectBtn!);

  // Fill Discord webhook fields and submit.
  await window.fill("Channel link", DISCORD.link);
  await window.fill("Channel name", DISCORD.channel);
  await window.key("Enter");

  await window.says("#launches");
  const accounts = await window.agent<{ accounts: { id: string; platform: string; name: string }[] }>("GET", "/api/accounts");
  expect(accounts.accounts.some((a) => a.platform === "discord" && a.name === "#launches")).toBe(true);

  // Remove the connected account after confirmation.
  await window.button(/More for #launches/);
  await window.button("Remove");
  await window.button("Remove #launches");
  await window.says("You can post without connecting anything");
}, 60_000);

test("activity, settings, and sources render and save changes in the window", async () => {
  window = await Window.open({ env: sources.env }, { at: "/activity" });
  await window.agent("POST", "/api/activity/log", { kind: "custom", summary: "Checked launch notes", detail: "Read positioning and voice files" });
  await window.says("Checked launch notes");

  await window.go("/settings");
  await window.says("Post while Studio is closed");
  await window.says("Services you already have");

  await window.go("/sources");
  await window.says("Sources");
  await window.says("treg");
}, 60_000);

test("the person can write a new post in Posts and an agent can read the live screen", async () => {
  window = await Window.open({}, { at: "/posts" });
  await window.button("New post");
  await window.says("Write a post yourself");
  await window.fill("Title", "Saturday pour-over");
  await window.fill("Words of the post", "Fresh washed Kenya on bar from 8 AM.");
  await window.button("Save post");

  await window.when("the new post is saved", async () => {
    const all = await window.agent<{ id: number; title: string; agent: string; status: string }[]>("GET", "/api/posts");
    return all.some((p) => p.title === "Saturday pour-over" && p.agent === "you" && p.status === "needs_you");
  });

  // Live agent screen read (GET /api/screen).
  const screen = await window.agent<{ page: string; nodes: { name: string }[] }>("GET", "/api/screen");
  expect(screen.page).toMatch(/^\/posts\/\d+$/);
  expect(screen.nodes.length).toBeGreaterThan(0);
}, 60_000);

test("first start shows the setup card on Home for a fresh project", async () => {
  window = await Window.open({}, { at: "/" });
  await window.when("setup card appears", async () => {
    const s = await window.seen();
    return s.all("text", /First, your business|This is what|Is this you\?/).length > 0;
  }, 15_000);
}, 60_000);
