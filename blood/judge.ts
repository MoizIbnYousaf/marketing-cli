#!/usr/bin/env bun
// Runs the tests that see the program only from outside, against any program, and
// says part by part what passes.
//
//   bun blood/judge.ts --mktg <program> --studio <program> [part or file ...]
//   bun blood/judge.ts --list
//   bun blood/judge.ts --learn [part or file ...]
//
// Without --mktg or --studio, today's program is in that place. How a program is
// started stands in tests/helpers/program.ts and studio/tests/program.ts: a test is
// from outside when it uses one of the two.
//
// A test marked `test.failing` holds a fault of today's program. The other one is
// asked it too, and the table says how many it does right. It does not fail for them.
//
// Some of these tests pass with a program that does nothing (judge-nothing/). They
// stand in judge-blind.txt, and passing one counts for nobody. A failed one always counts,
// so no row says that all of it passed while one of its tests fails.
// --learn writes that list again for the parts it is given.
//
// The screens need a browser: E2E_CHROMIUM names one, as in studio/playwright.config.ts.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isKey } from "../tests/helpers/keys";
import { FAULT, type Outcome, readNames, readRun, readScreens } from "./judge-read";

const ROOT = join(import.meta.dir, "..");
const STUDIO = join(ROOT, "studio");
const BLIND = join(import.meta.dir, "judge-blind.txt");
const DOORS = ["tests/helpers/program.ts", "studio/tests/program.ts"].map((file) => join(ROOT, file));
/** What is given to `bun` before each file. */
const TEST = ["test", "--preload", join(import.meta.dir, "judge-faults.ts")];
/** No file may take longer, in seconds. */
const LIMIT = 110;

/** Files that take longer than that in one go, and how their tests are split: by group, or each by itself. */
const SPLIT: readonly (readonly [fits: RegExp, group: (name: string) => string])[] = [
  [/server\/posts-outbox/, (name) => name.split(" > ")[0]!],
  [/ui\/faults/, (name) => name.replaceAll(" > ", " ")],
];

/** A file belongs to the first that fits. */
const PARTS: readonly (readonly [part: string, fits: RegExp])[] = [
  ["yes", /^tests\/(tool-)?yes[.-]|server\/(actions|start)-yes/],
  ["outbox", /^tests\/send\/(outbox|side-by-side|as-shown|never-twice|stopped)/],
  ["send", /^tests\/send\//],
  ["publish", /^tests\/(integration\/)?(publish|postiz)/],
  ["skills", /^tests\/(skill-|run|route|e2e\/skills|integration\/(skill|learnings))/],
  ["maker", /^tests\/(e2e\/release|integration\/(release|ship-check))/],
  ["release", /^tests\/(project-catalogs|integration\/(catalog|node-runtime))/],
  ["start", /^tests\/(start|areas|status|cmo-runner|init-from|e2e\/(weakest|studio-behind)|integration\/(status|studio))/],
  ["notebook", /^tests\/(notebook|e2e\/notebook)/],
  ["growth", /^tests\/(growth|plan)/],
  ["teardown", /^tests\/(teardown|firecrawl)/],
  ["leads", /^tests\/(leads|sources)/],
  ["seo", /^tests\/seo/],
  ["aeo", /^tests\/aeo/],
  ["research", /^tests\/(find|compete|voice|integration\/transcribe)/],
  ["project", /^tests\/(brand|setup|init|home-view|broken|integration\/brand)/],
  ["shell", /^tests\//],
  ["studio-posts", /server\/(posts|seed-posts|signals)/],
  ["studio-outbox", /server\/(outbox|accounts|planted|results)/],
  ["studio-guard", /tests\/security|server\/(request|symlink|env-local|settings|assets|content|project)/],
  ["studio-door", /tests\/(integration|unit|dx|agent-dx)|server\/(health|route-schema|terminal)/],
  ["studio-areas", /tests\/server\//],
  ["screens-work", /ui\/(posts|by-hand|calendar|unsure|as-seen|accounts|cmo|hands|activity)/],
  ["screens-areas", /ui\/(aeo|leads|seo|plan|results)/],
  ["screens-rest", /ui\//],
];
/** `mktg release`, `verify` and `ship-check` release marketing-cli itself and stay in TypeScript, so another mktg is asked for them only by name. */
const MAKER = "maker";
const partOf = (file: string): string => PARTS.find(([, fits]) => fits.test(file))![0];
const isScreen = (file: string): boolean => file.endsWith(".e2e.ts");
/** The terminal Studio is not in Blood: the window is the only one. */
const isGone = (file: string): boolean => /^tests\/tui\//.test(file);

const { values: options, positionals: wanted } = parseArgs({
  allowPositionals: true,
  options: { mktg: { type: "string" }, studio: { type: "string" }, jobs: { type: "string", default: "4" }, list: { type: "boolean" }, learn: { type: "boolean" } },
});
const own = mkdtempSync(join(tmpdir(), "mktg-judge-"));
/** Today's program comes in by the same door as another one, so each run also shows that the door is right. */
const TODAY = {
  mktg: `exec '${join(import.meta.dir, "bin", "mktg")}' "$@"`,
  studio: `exec '${join(import.meta.dir, "bin", "mktg-studio")}' "$@"`,
};
function program(name: "mktg" | "studio"): string {
  const given = options.learn ? join(import.meta.dir, "judge-nothing", name) : options[name];
  const fallback = join(import.meta.dir, "bin", name === "mktg" ? "mktg" : "mktg-studio");
  const path = given ? resolve(given) : fallback;
  if (!existsSync(path)) {
    const tmp = join(own, name);
    writeFileSync(tmp, `#!/bin/sh\n${TODAY[name]}\n`, { mode: 0o755 });
    throw new Error(`There is no program at ${path}`);
  }
  return path;
}
/** A test of today's program may steer it in a way that another one does not know. Nothing it asks then leaves this computer. */
const STAYS_HERE = process.platform === "darwin"
  ? ["/usr/bin/sandbox-exec", "-p", '(version 1)(allow default)(deny network-outbound (remote ip "*:*"))(allow network-outbound (remote ip "localhost:*"))']
  : [];
/** Inside that lock Chromium cannot lock up its own pages as well, so it is told to leave that out. Playwright always does. */
function browser(): string | undefined {
  const named = process.env.E2E_CHROMIUM;
  if (!named || STAYS_HERE.length === 0) return named;
  const path = join(own, "browser");
  writeFileSync(path, `#!/bin/sh\nexec '${named}' --no-sandbox "$@"\n`, { mode: 0o755 });
  return path;
}
const env: NodeJS.ProcessEnv = { ...process.env, MKTG_PROGRAM: program("mktg"), STUDIO_PROGRAM: program("studio"), E2E_CHROMIUM: browser(), E2E_BUILT: "1" };
// With one of the first three, Bun leaves out the tests that pass. With one of the
// others, all screens would want the same port.
for (const name of ["CLAUDECODE", "AGENT", "REPL_ID", "E2E_STUDIO_PORT"]) delete env[name];
// Bun gives a program that a test starts the settings from before the first test. So the person's home and keys are gone here already.
for (const name of Object.keys(env)) if (isKey(name)) delete env[name];
env.BUN_INSTALL ??= join(homedir(), ".bun");
env.PLAYWRIGHT_BROWSERS_PATH ??= join(homedir(), process.platform === "darwin" ? "Library/Caches/ms-playwright" : ".cache/ms-playwright");
env.HOME = join(own, "home");
mkdirSync(env.HOME, { recursive: true });

const running = new Set<number>();
const kill = (group: number): void => { try { process.kill(-group, "SIGKILL"); } catch { /* All of it has ended. */ } };
process.on("exit", () => { running.forEach(kill); rmSync(own, { recursive: true, force: true }); });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(130));

/** In a group of its own, so that nothing a test started is left over. */
function start(cwd: string, ...args: string[]): Promise<{ out: string; err: string; late: boolean }> {
  const [first, ...rest] = [...STAYS_HERE, process.execPath, ...args];
  const child = spawn(first!, rest, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const said = { out: "", err: "", late: false };
  running.add(child.pid!);
  child.stdout.on("data", (text) => { said.out += text; });
  child.stderr.on("data", (text) => { said.err += text; });
  const clock = setTimeout(() => { said.late = true; kill(child.pid!); }, LIMIT * 1000);
  child.once("exit", () => kill(child.pid!));
  return new Promise((done, fail) => {
    child.once("error", fail);
    child.once("close", () => { clearTimeout(clock); running.delete(child.pid!); done(said); });
  });
}

const imports = new Bun.Transpiler({ loader: "ts" });
const known = new Map<string, boolean>(DOORS.map((door) => [door, true]));
function isOutside(path: string): boolean {
  if (known.has(path)) return known.get(path)!;
  known.set(path, false);
  const found = imports.scanImports(readFileSync(path, "utf8"))
    .filter((used) => used.path.startsWith("."))
    .flatMap((used) => [used.path, `${used.path}.ts`].map((name) => resolve(dirname(path), name)))
    .some((next) => next.includes("/tests/") && next.endsWith(".ts") && existsSync(next) && isOutside(next));
  known.set(path, found);
  return found;
}

const place = (file: string): { cwd: string; name: string } => file.startsWith("studio/") ? { cwd: STUDIO, name: file.slice("studio/".length) } : { cwd: ROOT, name: file };

/** Every test there is, without running one. */
async function namesOf(files: readonly string[]): Promise<Map<string, string[]>> {
  const all = new Map<string, string[]>();
  for (const cwd of [ROOT, STUDIO]) {
    const mine = files.filter((file) => place(file).cwd === cwd && !isScreen(file)).map((file) => place(file).name);
    if (mine.length === 0) continue;
    const report = join(own, `${basename(cwd)}.xml`);
    const { err } = await start(cwd, ...TEST, "-t", "^no test has this name$", "--reporter=junit", `--reporter-outfile=${report}`, ...mine.map((name) => `./${name}`));
    const names = readNames(existsSync(report) ? readFileSync(report, "utf8") : "");
    for (const name of mine) {
      if (!names.has(name)) throw new Error(`${name} cannot be read:\n${err}`);
      all.set(cwd === STUDIO ? `studio/${name}` : name, names.get(name)!);
    }
  }
  if (files.some(isScreen)) {
    const { out } = await start(STUDIO, "x", "playwright", "test", "--list", "--reporter=json");
    const screens = readScreens(out);
    for (const file of files.filter(isScreen)) all.set(file, screens.filter((screen) => screen.file === basename(file)).map(({ name }) => name));
  }
  return all;
}

type Run = { readonly file: string; readonly names: readonly string[]; readonly group?: string };
function runsOf(file: string): Run[] {
  const all = names.get(file)!;
  const split = SPLIT.find(([fits]) => fits.test(file));
  if (!split) return [{ file, names: all }];
  return [...Map.groupBy(all, split[1])].map(([group, mine]) => ({ file, names: mine, group }));
}

/** One outcome for each test of the run, also for those that never ran. */
async function judge({ file, names, group }: Run): Promise<Outcome[]> {
  const { cwd, name } = place(file);
  const only = group && `${RegExp.escape(group)}( |$)`;
  const { out, err, late } = isScreen(file)
    ? await start(cwd, "x", "playwright", "test", name, "--reporter=json", `--global-timeout=${(LIMIT - 10) * 1000}`, ...(only ? ["-g", only] : []))
    : await start(cwd, ...TEST, "--timeout", "60000", ...(only ? ["-t", `^${only}`] : []), `./${name}`);
  const told = isScreen(file) ? (out ? readScreens(out) : []) : readRun(err);
  // Such a run says nothing about what a test sees, and the list would lose every line of the file.
  if (options.learn && told.length === 0 && !late) throw new Error(`${file} did not run, so nothing was learned:\n${err || out}`);
  const why = told.find((outcome) => outcome.name.endsWith("(unnamed)"))?.why || (late ? `the file did not end in ${LIMIT} seconds` : "it never ran");
  return names.map((test) => {
    const at = told.findIndex((outcome) => outcome.name === test);
    return at < 0 ? { name: test, state: "fail", why } : told.splice(at, 1)[0]!;
  });
}

const files = ["tests", "studio/tests"]
  .flatMap((folder) => [...new Bun.Glob("**/*.{test,e2e}.ts").scanSync(join(ROOT, folder))].map((name) => join(folder, name)))
  .filter((file) => !isGone(file) && isOutside(join(ROOT, file)))
  .filter((file) => (wanted.length === 0 && !(options.mktg && partOf(file) === MAKER)) || wanted.some((word) => word === partOf(file) || (word.endsWith(".ts") && file.endsWith(word))))
  .sort();
if (files.length === 0) throw new Error(`No part and no file from outside is called ${wanted.join(" or ")}. The parts: ${PARTS.map(([part]) => part).join(", ")}`);

const key = (file: string, name: string): string => `${file}\t${name}`;
const names = await namesOf(files);
const blind = new Set(existsSync(BLIND) ? readFileSync(BLIND, "utf8").split("\n").filter(Boolean) : []);
const seeing = (file: string): string[] => names.get(file)!.filter((name) => !blind.has(key(file, name)));

if (options.list) {
  for (const [part] of PARTS) for (const file of files.filter((one) => partOf(one) === part)) {
    const [all, faults] = [seeing(file), seeing(file).filter((name) => name.endsWith(FAULT)).length];
    console.log(`${part}\t${all.length - faults} of ${names.get(file)!.length}${faults ? `, and ${faults} for faults of today` : ""}\t${file}`);
  }
  process.exit();
}

if (files.some(isScreen) && existsSync(join(STUDIO, "scripts", "build-ui.ts"))) {
  const { err } = await start(STUDIO, "run", "scripts/build-ui.ts", "--ui");
  if (err) console.error(err);
}

type Failure = { readonly file: string; readonly name: string; readonly why: string; readonly counted: boolean };
const failures: Failure[] = [];
const isToday = !options.learn && !options.mktg && !options.studio;
/** Where another program is wrong in the same way as today's. */
const shared: Failure[] = [];
console.log("| part | tests there | passed | failed | today's faults done right | seconds | the first difference |\n|---|--:|--:|--:|--:|--:|---|");
for (const [part] of PARTS) {
  const mine = files.filter((file) => partOf(file) === part);
  if (mine.length === 0) continue;
  const began = Date.now();
  const outcomes = new Map<string, Outcome[]>(mine.map((file) => [file, []]));
  const queue = mine.flatMap(runsOf).sort((a, b) => b.names.length - a.names.length);
  await Promise.all(Array.from({ length: Number(options.jobs) }, async () => {
    for (let run = queue.shift(); run; run = queue.shift()) {
      const since = Date.now();
      outcomes.get(run.file)!.push(...await judge(run));
      console.error(`${part}: ${run.file}${run.group ? `, ${run.group}` : ""}, ${Math.round((Date.now() - since) / 1000)} s, ${queue.length} to start`);
    }
  }));

  let [there, passed, faults, right] = [0, 0, 0, 0];
  const failed: Failure[] = [];
  for (const file of mine) {
    for (const { name, state, why } of outcomes.get(file)!) {
      if (options.learn) blind[state === "pass" ? "add" : "delete"](key(file, name));
      const counted = options.learn || !blind.has(key(file, name));
      if (name.endsWith(FAULT)) {
        if (!counted) continue;
        faults++;
        if (state === "pass") right++;
        else if (!isToday) shared.push({ file, name, why, counted });
        if (state === "pass" && isToday) failed.push({ file, name, why: "today's program does it right, so `.failing` can go", counted });
        continue;
      }
      if (state === "fail") failed.push({ file, name, why, counted });
      if (state === "fail" || (counted && state !== "skip")) { there++; if (state === "pass") passed++; }
    }
  }
  failures.push(...failed);
  const [first] = failed;
  console.log(`| ${part} | ${there} | ${passed} | ${there - passed} | ${faults ? `${right} of ${faults}` : ""} | ${Math.round((Date.now() - began) / 1000)} | ${first ? `${first.name}: ${first.why}`.replaceAll("|", "\\|") : ""} |`);
}

if (options.learn) {
  const there = (line: string): boolean => existsSync(join(ROOT, line.split("\t")[0]!)) && (!names.has(line.split("\t")[0]!) || names.get(line.split("\t")[0]!)!.includes(line.split("\t")[1]!));
  writeFileSync(BLIND, [...blind].filter(there).sort().map((line) => `${line}\n`).join(""));
} else {
  for (const { file, name, why, counted } of failures) console.log(`\n${file}${counted ? "" : " (it passes with a program that does nothing, so only failing it counts)"}\n  ${name}\n  ${why}`);
  if (shared.length > 0) console.log(`\nWrong here as in today's program:\n${shared.map(({ file, name, why }) => `  ${file}: ${name.slice(0, -FAULT.length)}: ${why}`).join("\n")}`);
}
process.exit(failures.length > 0 && !options.learn ? 1 : 0);
