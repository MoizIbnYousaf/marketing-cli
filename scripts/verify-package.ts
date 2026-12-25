#!/usr/bin/env bun
// Proves the npm package: a clean install, and an upgrade from the last version
// that copied skills into the agent apps' own folders.
//
//   bun scripts/verify-package.ts [checkout] [--only install|upgrade]
//
// Takes the last commit of a checkout (default: this one), builds and packs it,
// and installs the tarball in clean temporary homes. The apps get the plugin
// from that same commit, as in verify-installs.ts.
//
//   --tarball <file>  test this package instead of packing one
//   --from <version>  upgrade from this published version (default: 0.10.0)
//   --keep            leave the temporary homes, and print where they are
//
// Needs the npm registry for the old version. It never signs in, sends nothing,
// and never uses the real home folder. It does not start Studio:
// scripts/smoke-linux.mjs exercises the native CLI and Studio server.
// Exit code: 0 when nothing failed, 1 when a check failed, 2 when it could not run.

import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Check, Status } from "./verify-installs/checks";
import { cleanInstall, upgrade } from "./verify-installs/package";
import { realHomeDates } from "./verify-installs/profile";
import { packNpm, prepareSource, skillFolders, uncommittedFiles } from "./verify-installs/source";

const WORD: Readonly<Record<Status, string>> = { pass: "PASS", fail: "FAIL", note: "note", "not proven": "not proven" };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: "string" },
    tarball: { type: "string" },
    "platform-tarball": { type: "string" },
    from: { type: "string", default: "0.10.0" },
    keep: { type: "boolean", default: false },
  },
});
if (values.only !== undefined && values.only !== "install" && values.only !== "upgrade") {
  console.error(`Unknown part "${values.only}". Use install or upgrade.`);
  process.exit(2);
}

const checkout = resolve(positionals[0] ?? join(import.meta.dir, ".."));
const totals: Record<Status, number> = { pass: 0, fail: 0, note: 0, "not proven": 0 };
const print = (part: string) => (check: Check): void => {
  totals[check.status] += 1;
  console.log(`${WORD[check.status].padEnd(10)}  ${part.padEnd(7)}  ${check.name}: ${check.detail}`);
};

let broken = false;
const root = realpathSync(mkdtempSync(join(tmpdir(), "mktg-verify-package-")));
try {
  const changed = uncommittedFiles(checkout);
  if (changed.length) console.log(`note        ${changed.length} uncommitted ${changed.length === 1 ? "file is" : "files are"} not in this test; it takes the last commit`);
  const source = prepareSource(checkout, root, false);
  const skills = skillFolders(source.work);
  const before = realHomeDates(skills, source.plugin);
  const packed = values.tarball
    ? {
        root: realpathSync(resolve(values.tarball)),
        platform: values["platform-tarball"] ? realpathSync(resolve(values["platform-tarball"])) : null,
        platformPackageName: null,
      }
    : packNpm(source);
  console.log(`            ${values.tarball ? packed.root : `${source.commit} from ${checkout}`}`);
  const options = { source, packed, keep: values.keep };
  if (values.only !== "upgrade") cleanInstall(options, print("install"));
  if (values.only !== "install") upgrade({ ...options, from: values.from }, print("upgrade"));
  const untouched = realHomeDates(skills, source.plugin) === before;
  print("both")({ name: "the real home folder is untouched", status: untouched ? "pass" : "fail", detail: untouched ? "same dates as before [counted files]" : "something with one of our names changed there during this run" });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  broken = true;
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${totals.fail} failed, ${totals.pass} passed, ${totals["not proven"]} not proven`);
process.exit(totals.fail > 0 ? 1 : broken ? 2 : 0);
