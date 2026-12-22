import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { MANIFEST_SPECS, readManifestVersions } from "../src/core/release-manifests";

const root = join(import.meta.dir, "..");
const pkg = await Bun.file(join(root, "package.json")).json() as {
  version: string;
  files: string[];
};

const readJson = async <T>(path: string): Promise<T> =>
  await Bun.file(join(root, path)).json() as T;

describe("agent packaging surfaces", () => {
  test("ships plugin metadata and agent docs in npm package files", () => {
    expect(pkg.files).toContain("plugin.json");
    expect(pkg.files).toContain(".antigravity-plugin");
    expect(pkg.files).toContain(".claude-plugin");
    expect(pkg.files).toContain(".codex-plugin");
    expect(pkg.files).toContain(".cursor-plugin");
    expect(pkg.files).toContain(".omp-plugin");
    expect(pkg.files).toContain(".kimi-plugin");
    expect(pkg.files).toContain(".grok-plugin");
    expect(pkg.files).toContain(".devin-plugin");
    expect(pkg.files).toContain("gemini-extension.json");
    expect(pkg.files).toContain("skills");
    expect(pkg.files).toContain("agents");
  });

  test("plugin metadata files exist", () => {
    for (const spec of MANIFEST_SPECS) {
      expect(existsSync(join(root, spec.relativePath)), spec.relativePath).toBe(true);
    }
    expect(existsSync(join(root, "skills", "README.md"))).toBe(true);
    expect(existsSync(join(root, "agents", "README.md"))).toBe(true);
  });

  test("agent plugin versions match package version", async () => {
    // Reads through the same shared registry (11 versioned host manifests)
    // that `mktg release` writes through, matching scripts/derive-counts.cjs,
    // so adding a new host manifest is a single MANIFEST_SPECS append.
    expect(MANIFEST_SPECS.length).toBe(11);
    const versions = await readManifestVersions(root);
    for (const spec of MANIFEST_SPECS) {
      const v = versions.get(spec.relativePath);
      expect(v, `${spec.relativePath} version`).toBe(pkg.version);
    }
  });

  test("codex plugin advertises skills and interface metadata", async () => {
    const codex = await readJson<{
      skills: string;
      interface: { displayName: string; capabilities: string[] };
    }>(".codex-plugin/plugin.json");

    expect(codex.skills).toBe("./skills/");
    expect(codex.interface.displayName).toBe("Marketing CLI");
    expect(codex.interface.capabilities).toContain("Read");
    expect(codex.interface.capabilities).toContain("Write");
  });
});
