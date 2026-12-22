// The packages Studio runs on. They are not in the marketing-cli download, so
// that people who only use the CLI do not wait for them. The launcher adds them
// the first time Studio starts, and again after an update replaces the folder.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** True when `name` is in the node_modules of `from` or of a folder above it. */
const isInstalled = (name: string, from: string): boolean => {
  if (existsSync(join(from, "node_modules", name, "package.json"))) return true;
  const parent = dirname(from);
  return parent !== from && isInstalled(name, parent);
};

/** Every package Studio needs to run that is not there yet. */
export const missingPackages = (studioRoot: string): readonly string[] => {
  const { dependencies = {} } = JSON.parse(readFileSync(join(studioRoot, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
  return Object.keys(dependencies).filter((name) => !isInstalled(name, studioRoot));
};

export type InstallResult = { readonly ok: true } | { readonly ok: false; readonly why: string };

/** Adds what is missing. Developer-only packages are left out. */
export const installPackages = async (studioRoot: string): Promise<InstallResult> => {
  const child = Bun.spawn({ cmd: ["bun", "install", "--production"], cwd: studioRoot, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const missing = missingPackages(studioRoot);
  if (code === 0 && missing.length === 0) return { ok: true };
  const said = `${err}\n${out}`.trim().split("\n").slice(-6).join("\n");
  return { ok: false, why: said || `still missing: ${missing.join(", ")}` };
};
