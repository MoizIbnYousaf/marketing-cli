// Integration tests for learnings.md activation
// Tests mktg run --learning and mktg brand append-learning via CLI.
// Real file I/O in isolated temp dirs, no mocks.

import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { join } from "node:path";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";

const projectRoot = import.meta.dir.replace("/tests/integration", "");

const run = async (args: string[]): Promise<{ stdout: string; stderr: string; exitCode: number }> => {
  const proc = Bun.spawn(["bun", "run", "src/cli.ts", ...args], {
    cwd: projectRoot,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, NO_COLOR: "1" },
  });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode: await proc.exited };
};

describe("mktg brand append-learning", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "mktg-learning-int-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  test("append-learning with --input creates learnings.md", async () => {
    const input = JSON.stringify({
      action: "Voice extraction",
      result: "Success",
      learning: "Technical tone works",
      nextStep: "Test in emails",
    });
    const { stdout, exitCode } = await run([
      "brand", "append-learning", "--input", input, "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.appended).toContain("Voice extraction");
    expect(parsed.file).toBe("brand/learnings.md");

    // Verify file was written
    const content = await readFile(join(tmpDir, "brand", "learnings.md"), "utf-8");
    expect(content).toContain("Voice extraction");
    expect(content).toContain("| Date | Action | Result | Learning | Next Step |");
  });

  test("append-learning --dry-run does not write file", async () => {
    const input = JSON.stringify({
      action: "Test action",
      result: "Test result",
      learning: "Test learning",
      nextStep: "Test next",
    });
    const { stdout, exitCode } = await run([
      "brand", "append-learning", "--input", input, "--json", "--cwd", tmpDir, "--dry-run",
    ]);
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.appended).toContain("Test action");

    // File should NOT exist
    const exists = await Bun.file(join(tmpDir, "brand", "learnings.md")).exists();
    expect(exists).toBe(false);
  });

  test("append-learning without --input returns INVALID_ARGS", async () => {
    const { stdout, exitCode } = await run([
      "brand", "append-learning", "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(2);
    const parsed = JSON.parse(stdout);
    expect(parsed.error.code).toBe("INVALID_ARGS");
  });

  test("append-learning rejects control characters", async () => {
    const input = JSON.stringify({
      action: "bad\x00action",
      result: "ok",
      learning: "ok",
      nextStep: "ok",
    });
    const { stdout, exitCode } = await run([
      "brand", "append-learning", "--input", input, "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(2);
    const parsed = JSON.parse(stdout);
    expect(parsed.error.code).toBe("INVALID_ARGS");
  });

  test("append-learning rejects pipe characters", async () => {
    const input = JSON.stringify({
      action: "A | B",
      result: "ok",
      learning: "ok",
      nextStep: "ok",
    });
    const { stdout, exitCode } = await run([
      "brand", "append-learning", "--input", input, "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(2);
  });
});

describe("mktg run --learning", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "mktg-runlearn-int-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  test("run with --learning appends to learnings.md", async () => {
    const learning = JSON.stringify({
      action: "Brand voice run",
      result: "Extracted voice",
      learning: "Casual tone preferred",
      nextStep: "Apply to landing page",
    });
    const { stdout, exitCode } = await run([
      "run", "brand-voice", "--learning", learning, "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.learningAppended).toContain("Brand voice run");
    // Verify file
    const content = await readFile(join(tmpDir, "brand", "learnings.md"), "utf-8");
    expect(content).toContain("Brand voice run");
  });

  test("run with --learning --dry-run returns row without writing", async () => {
    const learning = JSON.stringify({
      action: "Dry run test",
      result: "ok",
      learning: "testing",
      nextStep: "verify",
    });
    const { stdout, exitCode } = await run([
      "run", "brand-voice", "--learning", learning, "--json", "--cwd", tmpDir, "--dry-run",
    ]);
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.learningAppended).toContain("Dry run test");
    // File should NOT exist in dry-run
    const exists = await Bun.file(join(tmpDir, "brand", "learnings.md")).exists();
    expect(exists).toBe(false);
  });

  test("run without --learning has null learningAppended", async () => {
    const { stdout, exitCode } = await run([
      "run", "brand-voice", "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.learningAppended).toBeNull();
  });

  test("run with invalid --learning JSON returns INVALID_ARGS", async () => {
    const { stdout, exitCode } = await run([
      "run", "brand-voice", "--learning", "not-json", "--json", "--cwd", tmpDir,
    ]);
    expect(exitCode).toBe(2);
    const parsed = JSON.parse(stdout);
    expect(parsed.error.code).toBe("INVALID_ARGS");
  });
});

// UTC+14 and UTC-12 are never on the same date, so at any moment at least one
// of them differs from the UTC date.
describe("an entry with no date gets the local one", () => {
  const entry = JSON.stringify({ action: "Asked for introductions", result: "Two replies", learning: "Ask by name", nextStep: "Ask three more" });
  const zoned = async (tz: string, args: string[]): Promise<{ row: string; today: string[] }> => {
    const cwd = await mkdtemp(join(tmpdir(), "mktg-local-date-"));
    const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
    try {
      const before = today();
      const proc = Bun.spawn(["bun", "run", join(import.meta.dir, "../../src/cli.ts"), ...args, "--json", "--cwd", cwd], {
        stdout: "pipe", stderr: "pipe", env: { ...process.env, NO_COLOR: "1", TZ: tz },
      });
      const out = JSON.parse(await new Response(proc.stdout).text()) as { appended?: string; learningAppended?: string };
      return { row: out.appended ?? out.learningAppended ?? "", today: [before, today()] };
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  };

  test.each(["Pacific/Kiritimati", "Etc/GMT+12"])("in %s", async (tz) => {
    for (const args of [["brand", "append-learning", "--input", entry], ["run", "brand-voice", "--learning", entry]]) {
      const { row, today } = await zoned(tz, args);
      expect(today).toContain(row.split("|")[1]!.trim());
    }
  });
});
