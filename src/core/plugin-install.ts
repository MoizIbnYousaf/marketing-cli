// Inspect the known cache only. A cached version is not a claim about which
// plugins are enabled in the running agent or whether MCP auth is available.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { userHome } from "./user-home";
import { compareSemver, parseSemver } from "./semver";
import pkg from "../../package.json";

export async function codexMarketingCache(root = process.env.CODEX_HOME || join(userHome(), ".codex")) {
  const dir = join(root, "plugins/cache/marketing-cli/marketing-cli");
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    return { versions: [], current: pkg.version, unreadable: true, stale: false };
  }
  const versions = new Set<string>();
  let unreadable = false;
  for (const d of entries) {
    if (!d.isDirectory() || d.name.startsWith(".")) continue;
    try {
      const data = JSON.parse(await readFile(join(dir, d.name, ".codex-plugin", "plugin.json"), "utf8"));
      if (
        data.name === "marketing-cli" &&
        typeof data.version === "string" &&
        parseSemver(data.version).length === 3
      )
        versions.add(data.version);
      else unreadable = true;
    } catch {
      unreadable = true;
    }
  }
  const sorted = Array.from(versions).sort(compareSemver);
  const newest = sorted.at(-1);
  if (!newest && !unreadable) return undefined;
  return {
    versions: sorted,
    current: pkg.version,
    unreadable,
    stale: !!newest && compareSemver(newest, pkg.version) < 0,
  };
}
