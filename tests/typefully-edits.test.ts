import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { planProblem, buildTypefullyDraft, outcome } from "../src/core/publish/typefully-plan";
import type { PublishItem } from "../src/core/publish/types";

const dir = join(import.meta.dir, "..", "skills", "typefully", "scripts");
const edit = require(join(dir, "draft-edit.cjs"));
const invoke = (...args: string[]) =>
  spawnSync("node", [join(dir, "typefully.js"), ...args], {
    cwd: dir,
    env: { PATH: process.env.PATH, HOME: dir },
    encoding: "utf8",
    timeout: 5000,
  });
const draft = {
  id: 3,
  social_set_id: 2,
  status: "draft",
  updated_at: "2026-12-20T18:34:20Z",
  scheduled_date: null,
  platforms: {
    x: {
      enabled: true,
      settings: { reply_to_url: "https://x.com/example/status/123" },
      posts: [
        { text: "The first shot", media_ids: ["a"] },
        { text: "The second shot", media_ids: ["b"], hide_link_preview: true },
      ],
    },
    linkedin: {
      enabled: true,
      settings: null,
      posts: [
        { text: "A longer explanation.", media_ids: ["c"], linkedin_reshare_urn: null, hide_link_preview: false },
      ],
    },
  },
};
const scheduled = { ...draft, status: "scheduled", scheduled_date: "2030-01-01T15:00:00Z" };
const item = (metadata: Record<string, unknown>): PublishItem => ({
  type: "social",
  adapter: "typefully",
  content: "A new photo.",
  metadata,
});

describe("Typefully native skill and CLI adapter", () => {
  test("the script runs under the package module scope and alias dry runs are offline", () => {
    expect(invoke("help").status).toBe(0);
    for (const args of [
      ["drafts:create", "12", "--text", "Hello"],
      ["create-draft", "Hello", "--social-set-id", "12"],
    ]) {
      const run = invoke(...args, "--platform", "x", "--dry-run", "--plan", "next-free-slot");
      expect(run.status).toBe(0);
      const data = JSON.parse(run.stdout);
      expect(data.dryRun).toBe(true);
      expect(data.body.plan_at).toBe("next-free-slot");
      expect(data.body.publish_at).toBeUndefined();
    }
  });
  test("rejects invalid pagination before accessing credentials", () => {
    for (const flag of [
      ["--limit", "51"],
      ["--offset", "-1"],
    ]) {
      const result = invoke("drafts:list", "12", ...flag);
      expect(result.status).toBe(1);
      expect(JSON.parse(result.stdout).error).toContain(flag[0]);
    }
  });
  test("replacing text retains each platform's own media and explicit false flags", () => {
    const { body } = edit.planEdit(draft, { platform: "linkedin" }, ["Revised"]);
    expect(body.platforms).toEqual({
      linkedin: { enabled: true, posts: [{ text: "Revised", media_ids: ["c"], hide_link_preview: false }] },
    });
    const thread = edit.planEdit(draft, { platform: "x" }, ["One", "Two"]).body.platforms.x;
    expect(thread.posts[1].media_ids).toEqual(["b"]);
    expect(thread.posts[1].hide_link_preview).toBe(true);
    expect(thread.settings).toEqual(draft.platforms.x.settings);
    expect(draft.platforms.x.posts[0]!.text).toBe("The first shot");
  });
  test("appending to two platforms preserves the LinkedIn original", () => {
    const { body } = edit.planEdit(draft, { append: true }, ["Extra"], ["photo"]);
    expect(body.platforms.x.posts).toHaveLength(3);
    expect(body.platforms.linkedin.posts.map((p: { text: string }) => p.text)).toEqual([
      "A longer explanation.",
      "Extra",
    ]);
    expect(body.platforms.linkedin.posts[1].media_ids).toEqual(["photo"]);
  });
  test("clearing media is explicit and trimming media or comment anchors fails closed", () => {
    expect(() => edit.planEdit(draft, { platform: "x" }, ["Shorter"])).toThrow(/attachments/);
    expect(
      edit.planEdit(draft, { platform: "x", "clear-media": true }, ["Shorter"]).body.platforms.x.posts[0].media_ids,
    ).toEqual([]);
    const annotated = {
      ...draft,
      platforms: {
        x: {
          enabled: true,
          posts: [
            { text: '<typ:comment-thread id="00000000-0000-0000-0000-000000000000">Words</typ:comment-thread>' },
          ],
        },
      },
    };
    expect(() => edit.planEdit(annotated, { platform: "x" }, ["Replacement"])).toThrow(/markers/);
  });
  test("preview, stale review and unschedule use distinct states", () => {
    expect(() => edit.planEdit(scheduled, { unschedule: true })).toThrow(/auto-publish/);
    expect(() => edit.planEdit(scheduled, { "dry-run": true, "expected-updated-at": "stale" })).toThrow(/changed/);
    expect(edit.planEdit(scheduled, { unschedule: true, "dry-run": true }).body).toEqual({ publish_at: null });
    expect(edit.planEdit(scheduled, { unschedule: true, "confirm-scheduled": true }).body).toEqual({
      publish_at: null,
    });
    expect(() => edit.planEdit({ ...draft, publish_state: "in_progress" }, { title: "Oops" })).toThrow(/editable/);
    expect(() => edit.planEdit({ ...draft, status: "published" }, { title: "Oops" })).toThrow(/editable/);
    expect(() => edit.timing({ plan: "now" })).toThrow();
    expect(() => edit.timing({ plan: "next-free-slot", schedule: "now" })).toThrow();
  });
  test("readback detects a dropped attachment, timing change or missing channel", () => {
    edit.verifyEdit(scheduled, { publish_at: null }, draft);
    expect(() => edit.verifyEdit(scheduled, { publish_at: null }, scheduled)).toThrow(/unschedule/);
    expect(() => edit.verifyEdit(scheduled, {}, draft)).toThrow(/schedule/);
    expect(() => edit.verifyEdit(draft, {}, { ...draft, platforms: { x: draft.platforms.x } })).toThrow(
      /platforms/,
    );
    const copy = structuredClone(draft);
    copy.platforms.linkedin.posts[0]!.media_ids = [];
    expect(() => edit.verifyEdit(draft, {}, copy)).toThrow(/linkedin/);
  });
  test("a profile cannot satisfy a company URL, even with the same display name", () => {
    const account = { id: 2, platforms: { linkedin: { profile_url: "https://www.linkedin.com/in/example/" } } };
    expect(() => edit.assertProfile(account, 2, ["linkedin"], "https://www.linkedin.com/company/example/")).toThrow(
      /mismatch/,
    );
    edit.assertProfile(account, 2, ["linkedin"], "https://www.linkedin.com/in/example");
    expect(() => edit.assertProfile(account, 4, ["linkedin"], "https://www.linkedin.com/in/example")).toThrow(
      /mismatch/,
    );
  });
  test("plans stay inert and asynchronous publishing is reported accurately", () => {
    const p = item({ plan_at: "next-free-slot" });
    expect(planProblem(p)).toBeNull();
    expect(buildTypefullyDraft(p).plan_at).toBe("next-free-slot");
    expect(outcome(p, { id: 9, status: "planned" }).status).toBe("draft-external");
    expect(
      outcome(item({ publish_at: "now" }), { id: 9, status: "draft", publish_state: "in_progress" }).detail,
    ).toContain("asynchronous");
    for (const metadata of [
      { plan_at: "now" },
      { plan_at: "next-free-slot", publish_at: "now" },
      { publish_at: "2027-02-30T01:00:00Z" },
      { publish_at: "2030-03-06T09:00:00" },
      { social_set_id: 0 },
      { platforms: [] },
      { platforms: ["x", "linkedin"], expected_profile_url: "https://example.com/profile" },
    ]) {
      expect(planProblem(item(metadata))).not.toBeNull();
    }
  });
});

describe("Typefully guardrails", () => {
  test("config status never echoes any part of an API key", () => {
    const status = spawnSync("node", [join(dir, "typefully.js"), "config:show"], {
      cwd: dir,
      env: { PATH: process.env.PATH, HOME: dir, TYPEFULLY_API_KEY: "visible-canary" },
      encoding: "utf8",
    });
    expect(status.status).toBe(0);
    expect(JSON.parse(status.stdout)).toMatchObject({ configured: true });
    expect(status.stdout).not.toContain("visible");
  });
  test("typos, repeated targets, invalid date rollover and media omissions fail closed", () => {
    for (const args of [
      ["--platfrom", "linkedin"],
      ["--platform", "x", "--platform", "linkedin"],
      ["--platform", "x", "--plan", "2099-02-30T10:00:00Z"],
    ]) {
      const result = invoke("drafts:create", "12", "--text", "One shot", "--dry-run", ...args);
      expect(result.status).toBe(1);
    }
    expect(planProblem(item({ media_paths: [""] }))).toContain("media_paths");
    expect(planProblem(item({ media_ids: [false] }))).toContain("media_ids");
  });
  test("a timing change cannot silently affect a second enabled destination", () => {
    expect(() => edit.planEdit(scheduled, { unschedule: true, "dry-run": true, platform: "linkedin" })).toThrow(
      /entire draft/,
    );
  });
  test("media preview checks a real local file and returns without any connection", () => {
    const result = invoke("media:upload", "12", join(dir, "..", "..", "..", "banner.svg"), "--dry-run");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("supported media file");
  });
});
