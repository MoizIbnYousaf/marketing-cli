#!/usr/bin/env node
// Installs marketing-cli the way a user does, starts Studio in an empty folder,
// and opens every page of it.
//
// Every other test runs in this checkout, where all the source is, so only this
// one sees a file that is missing from the package.
//
// Usage: node scripts/check-installed-studio.mjs [marketing-cli.tgz]
// Without a file it packs this checkout. Needs bun and the network.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const START_MS = 60_000;
const root = resolve(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "mktg-installed-"));
const at = (name) => join(dir, name);
for (const name of ["home", "project"]) mkdirSync(at(name));

const port = await new Promise((done) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => done(String(port)));
  });
});
const origin = `http://127.0.0.1:${port}`;
const env = { PATH: process.env.PATH, HOME: at("home"), CI: "1", STUDIO_PORT: port };
const npm = (args, cwd) => execFileSync("npm", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

/** Asks as the CMO does, with the token from the home folder. */
let login = {};
const ask = (path, init = {}) => fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(60_000), ...init, headers: { ...login, ...init.headers } });
const dataOf = async (path, init) => {
  const { data, error } = await (await ask(path, init)).json();
  if (error) throw new Error(`${path}: ${error.message}`);
  return data;
};

async function started(studio) {
  const until = Date.now() + START_MS;
  while (Date.now() < until && studio.exitCode === null) {
    if (await ask("/api/health").then((res) => res.ok, () => false)) return;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(studio.exitCode === null ? "Studio did not answer" : "Studio stopped by itself");
}

/** Every page Studio itself can open, and every file that those pages name, also the ones fetched later. */
async function openPages() {
  const open = await dataOf("/api/actions/screen.open");
  const pages = new Set();
  for (const page of open.input.properties.page.enum) {
    const opened = await dataOf("/api/actions/screen.open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page, agent: "check-installed-studio" }) });
    pages.add(opened.path);
  }
  const files = new Set();
  const read = async (path, type) => {
    const res = await ask(path);
    const text = await res.text();
    if (res.status !== 200 || text === "" || !res.headers.get("content-type")?.includes(type)) throw new Error(`${path} answered ${res.status}`);
    for (const [, name] of text.matchAll(/["'(](?:\/ui\/|\.\/)([\w-]+\.(?:js|css|woff2))/g)) files.add(`/ui/${name}`);
    return text;
  };
  for (const path of pages) if (!(await read(path, "text/html")).includes('<script id="boot"')) throw new Error(`${path} is not a page of Studio`);
  for (const file of files) await read(file, file.endsWith(".js") ? "javascript" : file.endsWith(".css") ? "css" : "font");
  return `${pages.size} pages with ${files.size} files`;
}

/** Everything that can be read without naming a thing. In an empty folder there is little, and nothing may break. */
async function readAll() {
  const { routes } = await (await ask("/api/schema")).json();
  const reads = routes.filter(({ method, path }) => method === "GET" && !path.includes(":")).map(({ path }) => path);
  for (const path of reads) {
    const res = await ask(path);
    await res.body?.cancel();
    if (res.status >= 500) throw new Error(`GET ${path} answered ${res.status}`);
  }
  return `${reads.length} addresses to read`;
}

let studio;
let log = "";
let failure = null;
try {
  const tarball = process.argv[2] ? resolve(process.argv[2]) : at(npm(["pack", "--silent", "--pack-destination", dir], root).split("\n").at(-1));
  npm(["install", "--global", "--silent", "--prefix", at("prefix"), tarball], dir);
  // `mktg studio` starts Studio only in a terminal. Read by a program it says
  // which launcher it would run, so ask it and run that one.
  const { binary } = JSON.parse(execFileSync(at("prefix/bin/mktg"), ["studio", "--dry-run", "--json"], { cwd: at("project"), env, encoding: "utf8" }));
  const start = Date.now();
  studio = spawn("bun", ["run", binary, "--no-open"], { cwd: at("project"), env: { ...env, MKTG_PROJECT_ROOT: at("project") }, detached: true });
  for (const stream of [studio.stdout, studio.stderr]) stream.on("data", (chunk) => { log += chunk; });
  await started(studio);
  const ms = Date.now() - start;
  login = { authorization: `Bearer ${readFileSync(at("home/.mktg/.runtime/studio-token"), "utf8").trim()}` };
  const served = [await openPages(), await readAll()].join(", ");
  console.log(`check-installed-studio OK: ${(statSync(tarball).size / 1e6).toFixed(2)} MB, up after ${ms} ms, ${served}.`);
} catch (error) {
  failure = error.message;
} finally {
  if (studio?.pid) try { process.kill(-studio.pid, "SIGTERM"); } catch { /* already stopped */ }
  await new Promise((done) => setTimeout(done, 500));
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
if (failure) {
  console.error(`check-installed-studio FAILED: ${failure}\n${log.split("\n").slice(-25).join("\n")}`);
  process.exit(1);
}
