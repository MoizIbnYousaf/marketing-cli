import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handler } from "../src/commands/lint";
import type { GlobalFlags } from "../src/types";
import { checkCampaign } from "../src/core/campaign-lint";

let cwd: string;
beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "calendar-review-"));
});
afterEach(async () => {
  await rm(cwd, { force: true, recursive: true });
});
function flags(input?: unknown): GlobalFlags {
  return {
    cwd,
    fields: [],
    json: true,
    dryRun: false,
    jsonInput: input === undefined ? undefined : JSON.stringify(input),
  };
}
const x = {
  channel: "x",
  account: "@desk",
  status: "scheduled",
  scheduledAt: "2027-01-02T01:01:00Z",
  copy: "Put your editor beside the window you use to read the docs.",
};
const li = {
  channel: "linkedin",
  status: "draft",
  account: "https://www.linkedin.com/in/example/",
  targetAccount: "https://www.linkedin.com/company/example/",
  copy: "A screen can be wider than its frame.",
};
async function report(input: unknown) {
  const result = await checkCampaign([], flags(input), false);
  if (!result.ok) throw Error(result.error.message);
  return result.data as {
    ok: boolean;
    total: number;
    messages: number;
    assets: number;
    issues: { rule: string; row: number | null; severity: string }[];
    scheduled: { firstDate: string; lastDate: string; activeDays: number };
  };
}
describe("local campaign review", () => {
  test("derives counts from thread parts, holds LinkedIn and uses the calendar timezone", async () => {
    const r = await report({
      timezone: "America/Toronto",
      posts: [{ ...x, copy: [x.copy, "Scroll right to see the next window."] }, li],
      expected: {
        total: 2,
        channels: { x: 1, linkedin: 1 },
        messages: 3,
        statuses: { scheduled: 1, draft: 1 },
        activeDays: 1,
        firstDate: "2027-01-01",
        lastDate: "2027-01-01",
      },
    });
    expect(r.ok).toBe(true);
    expect(r.total).toBe(2);
    expect(r.messages).toBe(3);
    expect(r.scheduled).toEqual({ firstDate: "2027-01-01", lastDate: "2027-01-01", activeDays: 1 });
    expect(r.issues).toMatchObject([{ rule: "account-mismatch", row: 2, severity: "warn" }]);
    expect(await readdir(cwd)).toEqual([]);
  });
  test("a live profile mismatch is an error and an inert plan is excluded from the automatic schedule", async () => {
    const r = await report([
      { ...li, status: "scheduled", scheduledAt: x.scheduledAt },
      { ...x, status: "planned", scheduledAt: "2027-02-06T19:00:00Z" },
    ]);
    expect(r.ok).toBe(false);
    expect(r.issues).toMatchObject([{ rule: "account-mismatch", row: 1, severity: "error" }]);
    expect(r.scheduled.lastDate).toBe("2027-01-02");
  });
  test("detects duplicated URLs with different tracking, repeated IDs, offsets and stale declared totals", async () => {
    const r = await report({
      posts: [
        { ...x, id: 1, copy: x.copy + " https://example.org/?src=old" },
        { ...x, id: "1", scheduledAt: "2027-01-01T20:01:00-05:00", copy: x.copy + " https://example.org/?src=new" },
      ],
      expected: { total: 30, channels: { x: 25 }, firstDate: "2027-01-03" },
    });
    expect(r.issues.map((x) => x.rule)).toEqual(
      expect.arrayContaining([
        "duplicate-copy",
        "duplicate-slot",
        "duplicate-id",
        "count-mismatch",
        "date-mismatch",
      ]),
    );
  });
  test("warns for repeated openers and keeps cross-channel reuse separate", async () => {
    const intro = "Which window would you give the most space?";
    const r = await report([
      { ...x, copy: intro + "\n\nAn editor." },
      { ...x, scheduledAt: "2027-01-03T03:05:00Z", copy: intro + "\n\nYour calendar." },
      { ...li, account: li.targetAccount, copy: intro + "\n\nAn editor." },
    ]);
    expect(r.issues.map((x) => x.rule)).toEqual(["similar-copy"]);
  });
  test("surfaces an invalid day, missing zone and draft timestamp", async () => {
    const r = await report([
      { ...x, scheduledAt: "2027-02-30T12:00:00Z" },
      { ...x, scheduledAt: "2027-03-12T11:00" },
      { ...x, status: "draft" },
      { ...x, scheduledAt: null },
    ]);
    expect(r.issues.filter((x) => x.rule === "date")).toHaveLength(2);
    expect(r.issues.map((x) => x.rule)).toEqual(expect.arrayContaining(["draft-date", "missing-date"]));
  });
  test("validates each thread part, Unicode estimates, URLs and existing lint rules", async () => {
    const r = await report([
      {
        ...x,
        copy: ["a".repeat(253) + " https://example.org/" + "x".repeat(450), "米".repeat(141), "[TO FILL OUT]"],
      },
    ]);
    expect(r.issues.map((x) => x.rule)).toEqual(["length", "unresolved-markers"]);
    const strict = await handler(["campaign", "--strict"], flags([li]));
    expect(strict.ok).toBe(false);
    expect(strict.exitCode).toBe(4);
  });
  test("checks real files, refuses symlink paths and diagnoses directories and missing files", async () => {
    await writeFile(join(cwd, "post.md"), x.copy);
    await symlink(join(cwd, "post.md"), join(cwd, "link.md"));
    await writeFile(
      join(cwd, "schedule.json"),
      JSON.stringify([{ ...x, media: ["post.md", "link.md", "../elsewhere", "none", "."] }]),
    );
    const out = await handler(["campaign", "schedule.json"], flags());
    expect(out.ok).toBe(true);
    if (out.ok) {
      const r = out.data as { assets: number; issues: { rule: string }[] };
      expect(r.assets).toBe(1);
      expect(r.issues.map((i) => i.rule)).toEqual(["media-path", "media-path", "missing-media", "missing-media"]);
    }
    expect(await readFile(join(cwd, "post.md"), "utf8")).toBe(x.copy);
  });
  test("rejects invalid input, ambiguous sources and unrecognized expectations", async () => {
    for (const bad of [
      [],
      {},
      null,
      { posts: [x], expected: { dates: 1 } },
      { posts: [x], timezone: "Mars/City" },
      { posts: [x], expected: { channels: { x: "1" } } },
    ]) {
      expect((await handler(["campaign"], flags(bad))).exitCode).toBe(2);
    }
    expect((await handler(["campaign", "calendar.json"], flags([x]))).exitCode).toBe(2);
    expect((await handler(["campaign", "../outside"], flags())).exitCode).toBe(2);
  });
});
