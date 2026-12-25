// Brands taken apart, in the window. The jobs are those of `studio/tests/ui/plan.e2e.ts`.

import { afterEach, expect, test } from "bun:test";
import { BRANDS, PICTURE_GONE, PLANNED } from "../../studio/tests/ui/plan-project";
import { Window } from "./window";

let window: Window;
afterEach(async () => { await window.stop(); });
const page = async () => (await window.seen()).told.window.page;

test("a canvas opens each piece large, by a press and by key", async () => {
  window = await Window.open({ files: { ...PLANNED, ...PICTURE_GONE } }, { at: "/plan" });
  await window.button(/^Breadbox/);
  await window.when("the canvas is open", async () => (await page()) === "/plan/breadbox.example");
  await window.says("Yours, to hold everything else against");
  // Nobody can reach the site of the picture here, so its words stand there.
  await window.find("text", /^Your bakery deserves mornings/);
  await window.button(/mornings that start with coffee/);
  const large = await window.find("scroll", /mornings that start with coffee/);
  await window.says("It names the hour", large);
  await window.button("Open the source");
  await window.when("the source is open", async () => (await window.over()).browsed.includes("https://ad-1.example/ad"));
  await window.key("Right");
  await window.says("It names the work");
  await window.key("Left");
  await window.key("Left");
  await window.says("The lesson is the ad");
  await window.key("Escape");
  await window.none("button", "Open the source");
  await window.when("the piece has the keyboard again", async () => /mornings that start with coffee/.test(await window.focus()));
  await window.button("All brands");
  await window.when("all of them", async () => (await page()) === "/plan/together");
  await window.find("button", /^Loaf/);
}, 60_000);

test("a brand appears in the plan when it is taken apart, and one that was not says so", async () => {
  window = await Window.open({}, { at: "/plan" });
  await window.none("button", /^Breadbox/);
  for (const [path, text] of Object.entries(BRANDS)) window.write(path, text);
  await window.find("button", /^Breadbox/);
  await window.go("/plan/nobody.example");
  await window.says(/nobody\.example was not taken apart here/);
}, 40_000);
