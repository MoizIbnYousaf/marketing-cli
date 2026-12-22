// BRAND_REVIEW_DAYS is the one place that says how old a brand file may get.
// Everything that states or uses a number must agree with it.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handler as brand } from "../src/commands/brand";
import { getBrandStatus, scaffoldBrand } from "../src/core/brand";
import { BRAND_APPEND_FILES, BRAND_FILES, BRAND_REVIEW_DAYS, type GlobalFlags } from "../src/types";

const ROOT = join(import.meta.dir, "..");
const read = (path: string) => readFile(join(ROOT, path), "utf8");

/** { "voice-profile.md": 30, ... } from a Files table; "never stale" is null. */
const daysInTable = (markdown: string): Record<string, number | null> =>
  Object.fromEntries(
    Array.from(markdown.matchAll(/^\| `?([\w-]+\.md)`? \|[^|]*\|[^|]*\|([^|]*)\|/gm), ([, file, cell]) => {
      if (/never stale/.test(cell!)) return [file!, null];
      expect(cell!.match(/\d+/g)).toHaveLength(1); // one file, one number
      return [file!, Number(cell!.match(/(\d+) days/)![1])];
    }),
  );

let cwd: string;
beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "mktg-review-days-"));
});
afterEach(async () => rm(cwd, { recursive: true, force: true }));

const freshness = async () => {
  const flags: GlobalFlags = { json: true, dryRun: false, fields: [], cwd, jsonInput: undefined };
  const result = await brand(["freshness"], flags);
  if (!result.ok) throw new Error(result.error.message);
  return (result.data as { files: { file: string; reviewIntervalDays: number | null; freshness: string }[] }).files;
};

const writeAged = async (file: string, days: number) => {
  await mkdir(join(cwd, "brand"), { recursive: true });
  const path = join(cwd, "brand", file);
  await writeFile(path, "# Real notes\n\nWritten by a person.\n");
  const then = new Date(Date.now() - days * 86_400_000);
  await utimes(path, then, then);
};

describe("brand review days", () => {
  test("cover every brand file, and only append-only files never go stale", () => {
    expect(Object.keys(BRAND_REVIEW_DAYS)).toEqual([...BRAND_FILES]);
    expect(BRAND_FILES.filter((file) => BRAND_REVIEW_DAYS[file] === null)).toEqual([...BRAND_APPEND_FILES]);
  });

  test("the SCHEMA.md that init writes and the one in this repository state them", async () => {
    await scaffoldBrand(cwd);
    expect(daysInTable(await readFile(join(cwd, "brand", "SCHEMA.md"), "utf8"))).toEqual(BRAND_REVIEW_DAYS);
    expect(daysInTable(await read("brand/SCHEMA.md"))).toEqual(BRAND_REVIEW_DAYS);
  });

  test("brand freshness reports them", async () => {
    expect(Object.fromEntries((await freshness()).map((f) => [f.file, f.reviewIntervalDays]))).toEqual(BRAND_REVIEW_DAYS);
  });

  test("a file turns stale the day after its number, for the command and for status", async () => {
    for (const file of BRAND_FILES) await writeAged(file, (BRAND_REVIEW_DAYS[file] ?? 1000) - 0.5);
    expect((await freshness()).map((f) => f.freshness)).toEqual(BRAND_FILES.map(() => "current"));
    expect((await getBrandStatus(cwd)).map((f) => f.freshness)).toEqual(BRAND_FILES.map(() => "current"));

    for (const file of BRAND_FILES) await writeAged(file, (BRAND_REVIEW_DAYS[file] ?? 1000) + 1.5);
    const expected = BRAND_FILES.map((file) => (BRAND_REVIEW_DAYS[file] === null ? "current" : "stale"));
    expect((await freshness()).map((f) => f.freshness)).toEqual(expected);
    expect((await getBrandStatus(cwd)).map((f) => f.freshness)).toEqual(expected);
  });

  test("Studio's three tables hold the same numbers", async () => {
    const specs = Array.from((await read("studio/lib/brand-files.ts")).matchAll(/name: "([\w-]+\.md)".*?freshnessDays: (\w+)/g));
    const editor = Array.from((await read("studio/lib/brand-editor.ts")).matchAll(/"([\w-]+\.md)": \{[^}]*?freshnessDays: (\w+)/g));
    const settings = Array.from((await read("studio/components/settings/brand-health-section.tsx")).matchAll(/file: "([\w-]+\.md)".*?freshnessDays: (\w+)/g));
    for (const table of [specs, editor, settings]) {
      const days = Object.fromEntries(table.map(([, file, n]) => [file!, /^\d+$/.test(n!) ? Number(n) : null]));
      expect(days).toEqual(BRAND_REVIEW_DAYS);
    }
  });
});
