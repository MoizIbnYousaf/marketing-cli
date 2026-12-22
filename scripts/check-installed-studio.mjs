#!/usr/bin/env node
// Installs marketing-cli the way a user does and starts Studio from it.
//
// Every other test runs in this checkout, where Studio's packages are already
// installed, so a package that could not start Studio used to pass them all.
//
// Usage: node scripts/check-installed-studio.mjs [marketing-cli.tgz]
// Without a file it packs this checkout. Needs bun and the network.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const LIMIT_MS = 5 * 60_000;
const PORTS = { STUDIO_PORT: "3941", DASHBOARD_PORT: "3940" };
const root = resolve(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "mktg-installed-"));
const at = (name) => join(dir, name);
for (const name of ["home", "project"]) mkdirSync(at(name));
const env = { PATH: process.env.PATH, HOME: at("home"), CI: "1", ...PORTS };
const npm = (args, cwd) => execFileSync("npm", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

const answers = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(60_000) })).status === 200;
  } catch {
    return false;
  }
};

let studio;
let log = "";
let failure = null;
try {
  const tarball = process.argv[2] ? resolve(process.argv[2]) : at(npm(["pack", "--silent", "--pack-destination", dir], root).split("\n").at(-1));
  npm(["install", "--global", "--silent", "--prefix", at("prefix"), tarball], dir);
  // `mktg studio` starts Studio only in a terminal. Read by a program it says
  // which launcher it would run, so ask it and run that one.
  const { binary } = JSON.parse(execFileSync(at("prefix/bin/mktg"), ["studio", "--dry-run", "--json"], { cwd: at("project"), env, encoding: "utf8" }));
  studio = spawn("bun", ["run", binary, "--no-open"], { cwd: at("project"), env: { ...env, MKTG_PROJECT_ROOT: at("project") }, detached: true });
  for (const stream of [studio.stdout, studio.stderr]) stream.on("data", (chunk) => { log += chunk; });
  let ended = false;
  studio.on("exit", () => { ended = true; });
  const waiting = new Map([["server", `http://127.0.0.1:${PORTS.STUDIO_PORT}/api/health`], ["dashboard", `http://127.0.0.1:${PORTS.DASHBOARD_PORT}/`]]);
  const start = Date.now();
  while (waiting.size > 0 && !ended && Date.now() - start < LIMIT_MS) {
    for (const [name, url] of waiting) if (await answers(url)) waiting.delete(name);
    await new Promise((done) => setTimeout(done, 1_000));
  }
  if (waiting.size > 0) failure = `${[...waiting.keys()].join(" and ")} did not answer${ended ? "; Studio stopped by itself" : ""}`;
  else console.log(`check-installed-studio OK: server and dashboard answered after ${Math.round((Date.now() - start) / 1000)}s.`);
} catch (error) {
  failure = error.message;
} finally {
  if (studio?.pid) try { process.kill(-studio.pid, "SIGTERM"); } catch { /* already stopped */ }
  await new Promise((done) => setTimeout(done, 2_000));
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
if (failure) {
  console.error(`check-installed-studio FAILED: ${failure}\n${log.split("\n").slice(-25).join("\n")}`);
  process.exit(1);
}
