#!/usr/bin/env bun
// Proves that the plugin installs cleanly, by installing it.
//
//   bun scripts/verify-installs.ts [checkout] --host claude|codex|antigravity|cursor|all
//
// Takes the last commit of a checkout (default: this one), makes a clean
// temporary home, and installs the plugin with the app's own installer, from
// the plugin's GitHub address. A git setting in the temporary home points that
// address at the checkout, so nothing has to be pushed first. Then it asks the
// app what it loaded, installs the npm package on top, updates, and uninstalls.
//
//   --github       install what is public on GitHub now. No update and no npm steps.
//   --plugin-only  verify plugin install, update and uninstall without packing the native npm binary.
//   --keep         leave the temporary homes, and print where they are.
//
// It never signs in, calls no model, and never uses the real home folder.
// Exit code: 0 when nothing failed, 1 when a check failed, 2 when it could not run.

import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Check, Status } from "./verify-installs/checks";
import { verifyHost } from "./verify-installs/flow";
import { antigravityHost } from "./verify-installs/hosts/antigravity";
import { claudeHost } from "./verify-installs/hosts/claude";
import { codexHost } from "./verify-installs/hosts/codex";
import { cursorHost } from "./verify-installs/hosts/cursor";
import type { Host } from "./verify-installs/hosts/types";
import { realHomeDates } from "./verify-installs/profile";
import { canPackNpm, packNpm, prepareSource, skillFolders, uncommittedFiles } from "./verify-installs/source";

const HOSTS: readonly Host[] = [claudeHost, codexHost, antigravityHost, cursorHost];
const WORD: Readonly<Record<Status, string>> = { pass: "PASS", fail: "FAIL", note: "note", "not proven": "not proven" };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: "string", default: "all" },
    github: { type: "boolean", default: false },
    "plugin-only": { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
  },
});

const picked = values.host === "all" ? HOSTS : HOSTS.filter((host) => host.id === values.host);
if (picked.length === 0) {
  console.error(`Unknown host "${values.host}". Use ${HOSTS.map((host) => host.id).join(", ")} or all.`);
  process.exit(2);
}

const checkout = resolve(positionals[0] ?? join(import.meta.dir, ".."));
const totals: Record<Status, number> = { pass: 0, fail: 0, note: 0, "not proven": 0 };
const print = (host: Host) => (check: Check): void => {
  totals[check.status] += 1;
  console.log(`${WORD[check.status].padEnd(10)}  ${host.label.padEnd(11)}  ${check.name}: ${check.detail}`);
};

const roots: string[] = [];
let broken = false;
try {
  const changed = values.github ? [] : uncommittedFiles(checkout);
  if (changed.length) console.log(`note        ${changed.length} uncommitted ${changed.length === 1 ? "file is" : "files are"} not in this test; it takes the last commit`);
  for (const host of picked) {
    const report = print(host);
    if (host.program && !Bun.which(host.program)) {
      report({ name: "every check", status: "not proven", detail: `${host.program} is not installed on this machine` });
      broken ||= picked.length === 1; // Asked for by name, so a missing app is not a success.
      continue;
    }
    // Each app gets its own copy, because the update publishes a newer version into it.
    const root = realpathSync(mkdtempSync(join(tmpdir(), "mktg-verify-source-")));
    roots.push(root);
    try {
      const source = prepareSource(checkout, root, values.github);
      console.log(`            ${host.label}: ${source.plugin} at ${source.commit}, ${values.github ? "from public GitHub" : `from ${checkout}`}`);
      const skills = skillFolders(source.work);
      const before = realHomeDates(skills, source.plugin);
      const skipPack = values.github || values["plugin-only"] || !canPackNpm(checkout);
      await verifyHost(host, { source, canUpdate: !values.github, pack: skipPack ? null : () => packNpm(source) }, values.keep, report);
      const untouched = realHomeDates(skills, source.plugin) === before;
      report({ name: "the real home folder is untouched", status: untouched ? "pass" : "fail", detail: untouched ? "same dates as before [counted files]" : "something with one of our names changed there during this run" });
    } catch (error) {
      report({ name: "stopped early", status: "fail", detail: error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error) });
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  broken = true;
} finally {
  for (const root of roots) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${totals.fail} failed, ${totals.pass} passed, ${totals["not proven"]} not proven`);
process.exit(totals.fail > 0 ? 1 : broken ? 2 : 0);
