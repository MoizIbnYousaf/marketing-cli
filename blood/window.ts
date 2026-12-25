#!/usr/bin/env bun
// Judges the native window from outside, without a screen: it is asked what stands in it by role
// and name, is pressed and typed into, and after each decision the store is asked.
//
//   bun blood/window.ts [--window <program>] [--mktg <program>] [part ...] [-t <words in a name>]
//
// Without --mktg, today's command runs behind the window.
// The parts are the files in blood/window/. Each run has its own ports, home and project, and reaches this computer
// alone. As in judge.ts, no program sees the person's home or keys.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isKey } from "../tests/helpers/keys";

const HERE = join(import.meta.dir, "window");
const { values, positionals } = parseArgs({ allowPositionals: true, options: { window: { type: "string" }, mktg: { type: "string" }, t: { type: "string", short: "t" } } });
const program = resolve(values.window ?? join(import.meta.dir, "bin", "studio"));
const all = readdirSync(HERE).filter((file) => file.endsWith(".window.ts")).map((file) => file.slice(0, -".window.ts".length));
const parts = positionals.length > 0 ? positionals : all;
const unknown = parts.filter((part) => !all.includes(part));
if (unknown.length > 0) { console.error(`No part ${unknown.join(", ")}. There are ${all.join(", ")}`); process.exit(2); }

const isFree = (port: number): Promise<boolean> => new Promise((done) => {
  const server = createServer().once("error", () => done(false)).listen(port, "127.0.0.1", () => server.close(() => done(true)));
});
/** Two ports beside each other: Studio's own, and one for a stand-in of a platform. */
async function ports(): Promise<number> {
  for (let port = 4_902 + 2 * (process.pid % 40); port < 4_998; port += 2) if (await isFree(port) && await isFree(port + 1)) return port;
  for (let port = 4_902; port < 4_998; port += 2) if (await isFree(port) && await isFree(port + 1)) return port;
  throw new Error("No port is free between 4902 and 4998");
}

const STAYS_HERE = process.platform === "darwin"
  ? ["/usr/bin/sandbox-exec", "-p", '(version 1)(allow default)(deny network-outbound (remote ip "*:*"))(allow network-outbound (remote ip "localhost:*"))']
  : [];
const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !isKey(name) && !["CLAUDECODE", "AGENT", "REPL_ID"].includes(name)));
env.BUN_INSTALL ??= join(homedir(), ".bun");

let failed = 0;
for (const part of parts) {
  const folder = mkdtempSync(join(tmpdir(), "studio-window-"));
  mkdirSync(join(folder, "home"));
  const [first, ...rest] = [...STAYS_HERE, process.execPath];
  const { status } = spawnSync(first!, [...rest, "test", `./${join("blood", "window", `${part}.window.ts`)}`, "--timeout", "60000", ...(values.t ? ["-t", values.t] : [])], {
    cwd: join(import.meta.dir, ".."), stdio: "inherit",
    env: { ...env, HOME: join(folder, "home"), TMPDIR: folder, E2E_FOLDER: folder, E2E_STUDIO_PORT: String(await ports()), WINDOW_PROGRAM: program, ...(values.mktg ? { MKTG_PROGRAM: resolve(values.mktg) } : {}) },
  });
  if (status !== 0) failed += 1;
  else rmSync(folder, { recursive: true, force: true });
  if (status !== 0) console.error(`${part}: its folder stays, ${folder}`);
}
process.exit(failed === 0 ? 0 : 1);
