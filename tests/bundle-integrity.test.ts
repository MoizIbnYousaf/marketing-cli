import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

describe("bundle integrity & multi-host manifest parity", () => {
  test("derive-counts.cjs --check exits 0 with zero drift", () => {
    const out = execFileSync("node", ["scripts/derive-counts.cjs", "--check"], {
      cwd: root,
      encoding: "utf-8",
    });
    expect(out).toContain("--check OK");
  });

  test("verify-bundle.mjs exits 0", () => {
    const out = execFileSync("node", ["scripts/verify-bundle.mjs"], {
      cwd: root,
      encoding: "utf-8",
    });
    expect(out).toContain("verify-bundle OK");
  });

  test("root plugin.json intentionally omits $schema", () => {
    const manifest = JSON.parse(readFileSync(join(root, "plugin.json"), "utf-8")) as Record<string, unknown>;
    expect("$schema" in manifest).toBe(false);
    expect(manifest.name).toBe("marketing-cli");
  });

  test("package.json#pi points to existing extension and skills dir", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8")) as {
      pi?: { extensions?: string[]; skills?: string[] };
    };
    expect(pkg.pi?.extensions?.length).toBeGreaterThan(0);
    expect(pkg.pi?.skills?.length).toBeGreaterThan(0);
    for (const p of [...(pkg.pi?.extensions ?? []), ...(pkg.pi?.skills ?? [])]) {
      expect(existsSync(join(root, p))).toBe(true);
    }
  });

  test("OpenCode V1/V2 adapter exports dual setup/server shape", async () => {
    const mod = await import(join(root, ".opencode/plugins/marketing-cli.js"));
    const plugin = mod.default ?? mod.MarketingCliPlugin;
    expect(plugin.id).toBe("marketing-cli");
    expect(typeof plugin.setup).toBe("function");
    expect(typeof plugin.server).toBe("function");
    const v1 = await plugin.server();
    const cfg: { skills?: { paths?: string[] }; command?: Record<string, unknown> } = {};
    await v1.config(cfg);
    expect(cfg.skills?.paths?.length).toBe(1);
    expect(Object.keys(cfg.command ?? {}).length).toBeGreaterThanOrEqual(45);
  });
});
