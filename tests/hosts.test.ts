import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  VALID_HOST_IDS,
  detectInstalledHosts,
  parseHostFlag,
  parseHostSelector,
  resolveHostTargets,
  safeRealpath,
  scanRemotionPlugins,
} from "../src/core/hosts";
import { syncPluginManifests } from "../src/core/agents";
import { handler as setupHandler } from "../src/commands/setup";

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "mktg-hosts-"));
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

describe("core/hosts", () => {
  test("includes all 8 supported hosts", () => {
    expect(VALID_HOST_IDS).toEqual([
      "claude",
      "codex",
      "antigravity",
      "cursor",
      "opencode",
      "pi",
      "cline",
      "windsurf",
    ]);
  });

  test("parseHostSelector and parseHostFlag validate values", () => {
    expect(parseHostSelector("CODEX")).toBe("codex");
    expect(parseHostSelector("all")).toBe("all");
    expect(parseHostSelector("auto")).toBe("auto");
    expect(parseHostSelector("bogus")).toBeNull();

    expect(parseHostFlag(["--host", "antigravity"], "claude")).toBe("antigravity");
    expect(parseHostFlag(["--host=cursor"], "claude")).toBe("cursor");
    expect(parseHostFlag(["--host", "--json"], "claude")).toBeNull();
    expect(parseHostFlag([], "auto")).toBe("auto");
  });

  test("auto detects installed host dirs and falls back to claude when none exist", () => {
    expect(detectInstalledHosts(home)).toEqual([]);
    expect(resolveHostTargets("auto", { home, env: {} }).hosts.map((h) => h.host)).toEqual(["claude"]);

    mkdirSync(join(home, ".codex"), { recursive: true });
    mkdirSync(join(home, ".gemini", "config", "plugins"), { recursive: true });
    expect(detectInstalledHosts(home)).toEqual(["codex", "antigravity"]);
    expect(resolveHostTargets("auto", { home, env: {} }).hosts.map((h) => h.host)).toEqual([
      "codex",
      "antigravity",
    ]);
  });

  test("MKTG_HOSTS env overrides auto detection", () => {
    const resolved = resolveHostTargets("auto", {
      home,
      env: { MKTG_HOSTS: "claude, cursor, codex" },
    });
    expect(resolved.hosts.map((h) => h.host)).toEqual(["claude", "cursor", "codex"]);
  });

  test("deduplicates symlinked ~/.agents/skills -> ~/.claude/skills via safeRealpath", () => {
    const claudeSkills = join(home, ".claude", "skills");
    mkdirSync(claudeSkills, { recursive: true });
    mkdirSync(join(home, ".agents"), { recursive: true });
    symlinkSync(claudeSkills, join(home, ".agents", "skills"));

    expect(safeRealpath(join(home, ".agents", "skills", "nonexistent-skill"))).toBe(
      join(safeRealpath(claudeSkills), "nonexistent-skill"),
    );

    const resolved = resolveHostTargets("all", { home, env: {} });
    const codex = resolved.hosts.find((h) => h.host === "codex")!;
    expect(codex.aliasedSkillsTo).toBe("claude");
    // Antigravity reads ~/.agents/skills too, so 6 unique skill dirs instead of 8
    expect(resolved.hosts.find((h) => h.host === "antigravity")!.aliasedSkillsTo).toBe("claude");
    expect(resolved.uniqueSkillDirs.length).toBe(6);
  });

  test("antigravity shares ~/.agents/skills with codex and keeps its plugin folder on its own", () => {
    const shared = resolveHostTargets("auto", { home, env: { MKTG_HOSTS: "codex,antigravity" } });
    expect(shared.uniqueSkillDirs.map((d) => d.host)).toEqual(["codex"]);
    expect(shared.uniqueAgentDirs.map((d) => d.host)).toEqual(["codex", "antigravity"]);

    const alone = resolveHostTargets("antigravity", { home, env: {} });
    expect(alone.uniqueSkillDirs[0]!.dir).toBe(
      join(home, ".gemini", "config", "plugins", "marketing-cli", "skills"),
    );
  });

  test("a sync writes the manifest Antigravity needs to load the plugin", async () => {
    const manifest = join(home, ".gemini", "config", "plugins", "marketing-cli", "plugin.json");
    const hosts = resolveHostTargets("all", { home, env: {} }).hosts;

    expect(await syncPluginManifests(hosts, true)).toEqual([manifest]);
    expect(existsSync(manifest)).toBe(false);
    expect(await syncPluginManifests(hosts)).toEqual([manifest]);
    expect(JSON.parse(readFileSync(manifest, "utf8")).name).toBe("marketing-cli");
    expect(await syncPluginManifests(hosts)).toEqual([]);
  });

  test("bundled agents name no host-specific model, which makes Antigravity skip them", async () => {
    const root = join(import.meta.dir, "..", "agents");
    const files = [...new Bun.Glob("{research,review}/*.md").scanSync(root)];
    expect(files.length).toBe(7);
    for (const file of files) {
      expect(readFileSync(join(root, file), "utf8")).toMatch(/^model: inherit$/m);
    }
  });

  test("scanRemotionPlugins detects copies across hosts and flags stale versions", () => {
    const codexDir = join(home, ".codex", "plugins", "cache", "openai-curated-remote", "remotion", "4.0.557", ".codex-plugin");
    const claudeDir = join(home, ".claude", "plugins", "cache", "remotion", "remotion", "4.0.513", ".claude-plugin");
    const agyDir = join(home, ".gemini", "config", "plugins", "remotion");
    mkdirSync(codexDir, { recursive: true });
    mkdirSync(claudeDir, { recursive: true });
    mkdirSync(agyDir, { recursive: true });

    writeFileSync(join(codexDir, "plugin.json"), JSON.stringify({ version: "4.0.557" }));
    writeFileSync(join(claudeDir, "plugin.json"), JSON.stringify({ version: "4.0.513" }));
    writeFileSync(join(agyDir, "plugin.json"), JSON.stringify({ version: "4.0.513" }));

    const report = scanRemotionPlugins(home);
    expect(report.latestVersion).toBe("4.0.557");
    expect(report.installs.length).toBe(3);
    expect(report.stale.length).toBe(2);
    expect(report.stale.map((i) => i.host).sort()).toEqual(["antigravity", "claude"]);
  });

  test("setup --host codex and antigravity report honest unsupported-hook instead of installed:true", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "mktg-setup-honest-"));
    try {
      const codexRes = await setupHandler(["--host", "codex"], { json: true, dryRun: false, fields: [], cwd });
      expect(codexRes.ok).toBe(true);
      if (!codexRes.ok) return;
      expect(codexRes.data.installed).toBe(false);
      expect(codexRes.data.changed).toBe(false);
      expect(codexRes.data.results[0]?.status).toBe("unsupported-hook");

      const allRes = await setupHandler(["--host", "all"], { json: true, dryRun: true, fields: [], cwd });
      expect(allRes.ok).toBe(true);
      if (!allRes.ok) return;
      expect(allRes.data.results.find((r) => r.host === "claude")?.status).toBe("would-install");
      expect(allRes.data.results.find((r) => r.host === "antigravity")?.status).toBe("unsupported-hook");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
