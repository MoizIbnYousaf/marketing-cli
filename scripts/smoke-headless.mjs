#!/usr/bin/env bun
// Linux offscreen smoke. Use the same stand-ins, window, fixtures and input
// path as the outside judges. Pass an empty output directory for the PNGs.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FULL } from "../studio/tests/ui/lead-project.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const folder = mkdtempSync(join(tmpdir(), "mktg-window-"));
const output = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), "studio-png-"));
mkdirSync(output, { recursive: true });
assert.equal(readdirSync(output).length, 0, "Please use an empty screenshot folder");
delete process.env.E2E_STUDIO_PORT;
Object.assign(process.env, {
  HOME: join(folder, "home"),
  TMPDIR: folder,
  E2E_FOLDER: folder,
  WINDOW_PROGRAM: resolve(process.argv[3] ?? join(root, "blood/bin/studio")),
  MKTG_PROGRAM: resolve(process.argv[4] ?? join(root, "blood/bin/mktg")),
});
mkdirSync(process.env.HOME, { mode: 0o700 });
const { Window } = await import("../blood/window/window.ts");
const site = "marketing/site/index.html";
const files = {
  ...FULL,
  "brand/positioning.md": "# Positioning\n\n**Name:** Harbor Coffee\n\nCoffee for people who brew at home.\n",
  [site]: `<!doctype html><title>Harbor Coffee</title>
  <style>
  body { margin:0; font:24px system-ui; background:#fff9ec; color:#123e38 }
  header { background:#123e38; color:#ffefbc; padding:42px 64px }
  h1 { font-size:82px; margin:0; padding:64px 64px 16px; line-height:1.1 }
  p { font-size:32px; margin:0; padding:16px 64px }
  a { display:block; background:#d7ea99; color:#123e38; padding:28px 44px; width:260px; margin:40px 64px; text-align:center; border-radius:46px }
  section { height:820px; background:#fff9ec }
  </style><header>HARBOR COFFEE &nbsp; / &nbsp; WINTER COLLECTION</header>
  <section><h1>Fresh beans every Friday</h1>
  <p>Small batches. Roasted by the water. Delivered to your door.</p>
  <a href="https://harborcoffee.example/order">Choose your roast</a></section>`,
};
async function shoot(wide, high, scale) {
  const win = await Window.open({ sample: true, files, undoSeconds: 10 },
    { wide, high, night: true, unseen: true, flags: ["--asked", "--scale", String(scale)] });
  try {
    await win.agent("POST", "/api/cmo/take", { agent: "codex", app: "Codex" });
    async function save(name, page, night = true) {
      await win.when(page, async () => {
        const { window } = (await win.seen()).told;
        return window.page === page && !window.why_down && window.waits === 0 && window.is_night === night;
      });
      const file = join(output, name + ".png");
      await win.picture(file);
      const bytes = readFileSync(file);
      assert.equal(bytes.subarray(1, 4).toString(), "PNG");
      assert.equal(bytes.readUInt32BE(16), wide * scale);
      assert.equal(bytes.readUInt32BE(20), high * scale);
      console.log("PASS", name, wide * scale, high * scale, bytes.length, "bytes");
    }
    await win.when("Harbor Coffee", async () => (await win.seen()).words.includes("Harbor Coffee"));
    async function checkPhone(width) {
      await win.find(null, "Quick actions");
      const seen = await win.seen();
      const [bar] = seen.all(null, "Quick actions");
      assert.equal(bar.y + bar.h, high, "quick actions must sit at the bottom");
      function separate(items) {
        let end = 0;
        for (const part of items) {
          assert.ok(part && part.x >= end && part.x + part.w <= width &&
            part.h >= 44 && part.w >= 44, `separate 44 pt targets: ${part?.name} at ${part?.x} (${part?.w}x${part?.h})`);
          end = part.x + part.w;
        }
      }
      separate(["Approve", "Feedback", "Skip", "Chat"].map((name) => seen.all(null, name, bar)[0]));
      const [tools] = seen.all(null, "Markup tools");
      separate(["Select", "Box", "Arrow", "Pin"].map((name) => seen.all(null, new RegExp("^" + name + " tool"), tools)[0]));
      const [send] = seen.all(null, "Send to CMO");
      assert.ok(send && send.y + send.h <= bar.y, "feedback field is clear of the bar");
      await win.pressOn(seen.all(null, "Feedback", bar)[0]);
      await win.when("feedback has focus", async () => (await win.seen()).focus?.role === "field");
      await win.key("Escape");
      // The next viewport gets its own deliberate tap outside the 180 ms jitter guard.
      await Bun.sleep(210);
      console.log("PASS", width, "pt phone tap targets and feedback focus");
    }
    if (wide <= 560) {
      await win.go("/review");
      await save("iphone-review", "/review");
      await checkPhone(wide);
      for (const w of [320, 390, 560]) {
        await win.resize(w, high);
        await checkPhone(w);
      }
      await win.resize(561, high);
      await win.none(null, "Quick actions");
      await win.resize(wide, high);
      await win.go("/");
      await save("iphone-home", "/");
      return;
    }
    await win.says(/Why our espresso tastes different/);
    await save("home-dark", "/");
    await win.light(false);
    await save("home-light", "/", false);
    await win.light(true);
    for (const page of ["calendar", "leads", "review"]) {
      await win.go("/" + page);
      await win.when("screen is populated", async () => (await win.seen()).parts.length > 35);
      await save(page, "/" + page);
    }
    const { made } = await win.agent("GET", "/api/made");
    const path = "/made/" + made.find((entry) => entry.path === site).id;
    await win.go(path);
    await win.says("Press any part to say what should change.");
    const stage = await win.find(null, "What your CMO made");
    await save("made-for-you", path);
    await win.pressAt(stage.x + 106, stage.y + 148);
    await win.find("group", /^About “Heading/);
    await save("point", path);
    await win.type("Lead with the Friday roast.");
    await win.key("Enter");
    await win.when("heading feedback reaches the CMO", async () => {
      const requests = await win.agent("GET", "/api/agent-requests?state=open&agent=codex");
      return requests.some((r) => r.about?.made?.selector === "h1" && r.about?.made?.file === site &&
        r.about.words === "Fresh beans every Friday" && r.text === "Lead with the Friday roast.");
    });
    console.log("PASS Point feedback delivered to the expected heading");
  } finally {
    await win.stop();
  }
}
try {
  await shoot(1280, 1160, 1);
  await shoot(420, 840, 3);
  console.log("Screenshots in", output);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
