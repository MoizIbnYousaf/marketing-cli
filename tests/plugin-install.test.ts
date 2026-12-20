import { test, expect } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { codexMarketingCache } from "../src/core/plugin-install";
import pkg from "../package.json";

test("detects a stale plugin even when the command itself is current", async () => {
  const root = await mkdtemp(join(tmpdir(), "cache-review-"));
  const install = async (version: string) => {
    const dir = join(root, "plugins/cache/marketing-cli/marketing-cli", version, ".codex-plugin");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "plugin.json"), JSON.stringify({ name: "marketing-cli", version }));
  };
  try {
    expect(await codexMarketingCache(root)).toBeUndefined();
    await install("0.0.1");
    expect(await codexMarketingCache(root)).toMatchObject({ stale: true, unreadable: false });
    await install(pkg.version);
    expect(await codexMarketingCache(root)).toMatchObject({ stale: false, versions: ["0.0.1", pkg.version] });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
