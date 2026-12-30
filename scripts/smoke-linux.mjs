// Run the native CLI and Studio server with a new home, empty project, and no account keys.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, readFileSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

// node scripts/smoke-linux.mjs [path/to/bin] [--web] [--cli]
const { values, positionals } = parseArgs({
  options: { web: { type: "boolean" }, cli: { type: "boolean" } },
  allowPositionals: true,
});
assert.ok(positionals.length <= 1, "Expected at most one bin directory");
const bin = resolve(positionals[0] ?? "blood/bin");
const expected = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const cli = join(bin, "mktg");
const studio = join(bin, "mktg-studio");
assert.ok(existsSync(cli) && existsSync(studio), "Build the native CLI and Studio first");
const folder = mkdtempSync(join(tmpdir(), "mktg-smoke-"));
const home = join(folder, "home");
const cwd = join(folder, "Harbor Coffee");
for (const dir of [home, cwd]) mkdirSync(dir, { mode: 0o700 });
const launch = async () => {
  const portCheck = createServer();
  portCheck.listen(0, "127.0.0.1");
  await once(portCheck, "listening");
  const { port } = portCheck.address();
  portCheck.close();
  await once(portCheck, "close");
  return String(port);
};
let port = await launch();
while (port === "3001") port = await launch();
const env = {
  PATH: [bin, "/usr/local/bin", "/usr/bin", "/bin"].join(":"),
  HOME: home,
  TMPDIR: folder,
  LANG: "C.UTF-8",
  TZ: "UTC",
  NO_COLOR: "1",
  STUDIO_PORT: port,
  MKTG_PROJECT_ROOT: cwd,
  MKTG_STUDIO_OPEN: "false",
};
const url = "http://127.0.0.1:" + port;
const options = { cwd, env, encoding: "utf8", timeout: 15000, maxBuffer: 4_000_000 };
const get = (path) => fetch(url + path, { signal: AbortSignal.timeout(2000), redirect: "manual" });
const run = (args, expectError) => {
  const result = spawnSync(cli, [...args, "--json"], options);
  if (result.error) throw result.error;
  let data;
  try {
    data = JSON.parse(result.stdout);
  } catch {
    throw Error(args.slice(0, 3).join(" ") + ": no JSON, exit " + result.status);
  }
  if (expectError) {
    console.log("refusal", data.error?.code ?? data.code);
    assert.notEqual(result.status, 0);
    assert.equal(data.error?.code ?? data.code, expectError);
    return;
  }
  assert.equal(
    result.status,
    0,
    args.slice(0, 3).join(" ") + " failed: " + (data.error?.code ?? data.code ?? result.status),
  );
  return data.data ?? data;
};
const action = (name, body, dry = false) =>
  run(["studio", "do", name, "--as", "codex", "--input", JSON.stringify(body), ...(dry ? ["--dry-run"] : [])]);
const page = (name) => run(["studio", "read", name]);
const pass = (text) => console.log("PASS", text);
let child,
  exited,
  background = false;
try {
  const version = run(["--version"]).version;
  assert.equal(version, expected);
  run(["schema", "studio"]);
  const actions = run(["studio", "do", "--list"]).actions;
  for (const name of ["post.create", "post.ready", "post.approve", "post.undo", "post.reply"])
    assert(actions.some((a) => a.name === name));
  pass("CLI " + version + " with " + actions.length + " Studio actions");
  const init = ["init", "--yes", "--skip-skills"];
  run([...init, "--dry-run"]);
  assert.deepEqual(readdirSync(cwd), []);
  run(init);
  assert(existsSync(join(cwd, "brand")));
  run(["status"]);
  run(["studio", "--no-open", "--dry-run"]);
  for (const flag of ["--rex", "--tui"]) {
    const plan = run(["studio", flag, "--project", cwd, "--dry-run"]);
    assert.equal(plan.shell, "none");
    assert.deepEqual(plan.argv, ["mktg", "studio", flag, "--project", cwd]);
  }
  assert(!existsSync(join(cwd, "marketing.db")));
  pass("Project setup, status, and dry runs");
  const start = performance.now();
  if (values.cli) {
    const launch = run(["studio", "--no-open"]);
    background = true;
    assert.equal(launch.mode, "open");
  } else {
    child = spawn(studio, ["--no-open"], { cwd, env, stdio: "ignore" });
    exited = once(child, "exit");
  }
  let response;
  for (let n = 0; n < 160 && (background || child.exitCode === null); n++) {
    response = await get("/api/health").catch(() => undefined);
    if (response?.ok) break;
    await delay(30);
  }
  assert(response?.ok, "Studio failed to start, exit " + child?.exitCode);
  const health = await response.json();
  assert.equal(health.ok, true);
  assert.equal(health.version, version);
  const privateRead = await get("/api/posts");
  assert.equal(privateRead.status, 401);
  await privateRead.body.cancel();
  const runtime = join(home, ".mktg", ".runtime");
  assert.equal(statSync(runtime).mode & 0o777, 0o700);
  const hasSocket = () => readdirSync(runtime, { withFileTypes: true }).some((file) => file.isSocket());
  // The project socket may start just after the HTTP listener. Long socket
  // paths use the short fallback directory, exercised in core.hub.
  if (Buffer.byteLength(join(runtime, "studio-" + "0".repeat(16) + ".sock")) <= 103) {
    for (let n = 0; n < 150 && !hasSocket(); n++) await delay(20);
    assert.ok(hasSocket(), "Studio did not open the agent notification socket");
    pass("Owner-only runtime and live notification socket");
  }
  assert.equal(statSync(join(home, ".mktg", ".runtime", "studio-token")).mode & 0o777, 0o600);
  pass(
    "Studio healthy, private routes protected, owner-only token (" + Math.round(performance.now() - start) + " ms)",
  );
  const web = await get("/");
  console.log("GET /", web.status);
  if (values.web) {
    assert.equal(web.status, 200);
    assert.match(web.headers.get("content-type"), /text\/html/);
    const html = await web.text();
    assert.ok(html.includes("<title>Marketing Studio</title>"));
    assert.ok(html.includes('id="studio-root"'));
    // The page is drawn on the server, so a wrong unit for text shows here: its largest words are 28 px.
    const sizes = [...html.matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
    assert.ok(sizes.length > 0 && Math.max(...sizes) < 60, "Words are drawn too large: " + Math.max(...sizes) + " px");
    const assets = [...new Set([...html.matchAll(/["'](\/ui\/[^"']+)["']/g)].map((m) => m[1]))];
    for (const ext of ["js", "wasm", "ttf"]) assert.ok(assets.some((p) => p.endsWith("." + ext)), "The page loads no ." + ext);
    for (const asset of assets) {
      const file = await get(asset);
      assert.equal(file.status, 200);
      assert.ok((await file.arrayBuffer()).byteLength > 0);
    }
    pass(
      "Web screens via " + (values.cli ? "mktg studio" : "mktg-studio") + " with all " + assets.length + " initial assets",
    );
  } else {
    assert.ok(web.status === 200 || web.status === 503, "Unexpected Studio root status");
    await web.body.cancel();
  }
  for (const name of ["home", "posts", "calendar", "leads", "made", "activity"]) assert(page(name));
  pass("Studio pages via CLI");
  run(["cmo", "take", "--as", "codex", "--dry-run"]);
  run(["cmo", "take", "--as", "codex"]);
  const checkListener = async (connected) => {
    for (let n = 0; n < 80; n++) {
      const who = run(["cmo", "who"]);
      assert.equal(who.cmo?.agent, "codex");
      assert.equal(typeof who.listenerConnected, "boolean");
      if (who.listenerConnected === connected) return;
      await delay(50);
    }
    assert.fail("Expected listenerConnected to become " + connected);
  };
  await checkListener(false);
  const listener = spawn(cli, ["cmo", "listen", "--follow", "--as", "codex"], { cwd, env, stdio: "ignore" });
  const ended = once(listener, "exit");
  try {
    await checkListener(true);
  } finally {
    listener.kill("SIGTERM");
    const stop = setTimeout(() => listener.kill("SIGKILL"), 5000);
    try {
      await ended;
    } finally {
      clearTimeout(stop);
    }
  }
  await checkListener(false);
  pass("A feedback listener can connect and disconnect while the CMO stays the same");
  const title = "Review the Tuesday note";
  const body = {
    title,
    dueAt: new Date(Date.now() + 86400000).toISOString(),
    versions: [{ platform: "x", text: "Which part of your morning would you like to get back?" }],
  };
  action("post.create", body, true);
  assert(!JSON.stringify(page("posts")).includes(title));
  const made = action("post.create", body);
  const id = made.id;
  assert(Number.isInteger(id));
  assert.equal(made.status, "working");
  assert.equal(page("posts/" + id).title, title);
  action("post.ready", { id }, true);
  assert.equal(page("posts/" + id).status, "working");
  const ready = action("post.ready", { id });
  assert.equal(ready.status, "needs_you");
  assert(JSON.stringify(page("calendar")).includes(title));
  pass("CMO draft and request for review, with readback and dry runs");
  run(
    ["studio", "do", "post.approve", "--as", "codex", "--input", JSON.stringify({ id, rev: ready.rev })],
    "NEEDS_YES",
  );
  const held = page("posts/" + id);
  assert.equal(held.status, "needs_you");
  assert.equal(held.approvedAt, null);
  pass("Agent-only approval refused and draft still awaiting review");
} finally {
  try {
    // A non-TTY CLI returns JSON and leaves Studio in the background.
    if (background) {
      run(["studio", "--close"]);
      for (let n = 0; n < 100; n++) {
        const health = await get("/api/health").catch(() => null);
        if (!health) break;
        await health.body.cancel();
        await delay(50);
      }
    }
    if (child && child.exitCode === null && !child.signalCode) {
      child.kill("SIGTERM");
      const kill = setTimeout(() => child.kill("SIGKILL"), 5000);
      try {
        await exited;
      } finally {
        clearTimeout(kill);
      }
    }
    if (child || background) {
      assert.notEqual(child?.signalCode, "SIGKILL", "Studio had to be forced to stop");
      assert.equal(await get("/api/health").catch(() => null), null, "Studio still running");
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
pass("Studio shut down and isolated state removed");
