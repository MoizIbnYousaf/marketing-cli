import { describe, test, expect } from "bun:test";
import { mkdtempSync, chmodSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handler as cmoHandler } from "../src/commands/cmo";

const flags = { json: true, dryRun: true, fields: [], cwd: process.cwd() };

describe("mktg cmo --runner regression fixes", () => {
  test("--runner value does not leak into prompt", async () => {
    const res = await cmoHandler(["audit", "--runner", "codex"], flags);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.prompt).toBe("/cmo audit");
  });

  test("matches basename(binary) for absolute Bun.which() paths", async () => {
    const binDir = mkdtempSync(join(tmpdir(), "mktg-cmo-bin-"));
    const prevPath = process.env.PATH;
    try {
      const fakeCodex = join(binDir, "codex");
      const fakeAgy = join(binDir, "agy");
      writeFileSync(fakeCodex, "#!/bin/sh\necho codex 1.0.0\n");
      writeFileSync(fakeAgy, "#!/bin/sh\necho agy 1.0.0\n");
      chmodSync(fakeCodex, 0o755);
      chmodSync(fakeAgy, 0o755);
      process.env.PATH = `${binDir}:/usr/bin:/bin`;

      const codexRes = await cmoHandler(["audit my site", "--runner", "codex"], flags);
      expect(codexRes.ok).toBe(true);
      if (!codexRes.ok) return;
      expect(codexRes.data.metadata.runner).toBe("codex");
      expect(codexRes.data.metadata.binary).toBe(fakeCodex);
      expect(codexRes.data.preview?.cmd).toEqual([fakeCodex, "exec", "/cmo audit my site"]);

      const agyRes = await cmoHandler(["audit my site", "--runner", "agy"], flags);
      expect(agyRes.ok).toBe(true);
      if (!agyRes.ok) return;
      expect(agyRes.data.metadata.runner).toBe("agy");
      expect(agyRes.data.metadata.binary).toBe(fakeAgy);
      expect(agyRes.data.preview?.cmd).toEqual([fakeAgy, "-p", "/cmo audit my site"]);
    } finally {
      process.env.PATH = prevPath;
      rmSync(binDir, { recursive: true, force: true });
    }
  });
});
