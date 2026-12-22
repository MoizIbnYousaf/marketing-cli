// Two promises about requests that change data, with the login check on:
//   - Studio's file routes stay out of hidden folders, however the path is written.
//   - Only the dashboard's own pages can use the browser's login to change things.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn } from "bun";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3978;
const DASHBOARD_PORT = 3979;
const BASE = `http://127.0.0.1:${PORT}`;
const DASHBOARD = `http://localhost:${DASHBOARD_PORT}`;
const TOKEN = "a".repeat(64);
const bearer = { Authorization: `Bearer ${TOKEN}` };
const cookie = { Cookie: `mktg_studio_session=${TOKEN}` };
const json = { "Content-Type": "application/json" };

let proc: ReturnType<typeof spawn>;
let root: string;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "mktg-studio-guards-"));
  for (const dir of ["brand", "marketing", ".claude", "node_modules/pkg"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "marketing", "post.md"), "# Post\n");
  writeFileSync(join(root, ".claude", "settings.json"), "original");
  symlinkSync(join(root, ".claude"), join(root, "marketing", "linked"));
  proc = spawn({
    cmd: ["bun", "run", "server.ts"],
    cwd: join(import.meta.dir, "..", ".."),
    env: {
      ...process.env,
      STUDIO_PORT: String(PORT),
      DASHBOARD_PORT: String(DASHBOARD_PORT),
      MKTG_PROJECT_ROOT: root,
      MKTG_STUDIO_DB: join(root, "studio.sqlite"),
      MKTG_STUDIO_TOKEN: TOKEN,
      MKTG_STUDIO_AUTH: "",
    },
    stdout: "ignore",
    stderr: "ignore",
  });
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) return;
    await Bun.sleep(100);
  }
  throw new Error("Studio did not start");
});

afterAll(async () => {
  proc.kill("SIGINT");
  await proc.exited;
  rmSync(root, { recursive: true, force: true });
});

const save = (path: string, query = "") =>
  fetch(`${BASE}/api/cmo/content/file${query}`, {
    method: "PUT",
    headers: { ...bearer, ...json },
    body: JSON.stringify({ path, content: "changed" }),
  });

const toast = (headers: Record<string, string>, body: string | undefined = JSON.stringify({ level: "info", message: "hi" })) =>
  fetch(`${BASE}/api/toast`, { method: "POST", headers, body });

const refusal = async (res: Response) => {
  const body = (await res.json()) as { error: { code: string; message: string; fix?: string } };
  return { status: res.status, ...body.error };
};

describe("project files", () => {
  const hidden = [
    ".claude/settings.json",
    "./.claude/settings.json",
    "marketing/../.claude/settings.json",
    "marketing/linked/settings.json",
    "marketing/.draft.md",
    "new/.hidden/deep/file.json",
    "node_modules/pkg/package.json",
  ];

  test.each(hidden)("does not save %s", async (path) => {
    expect(await refusal(await save(path))).toMatchObject({ status: 400, code: "PATH_TRAVERSAL" });
    expect(readFileSync(join(root, ".claude", "settings.json"), "utf8")).toBe("original");
    expect(existsSync(join(root, "new"))).toBe(false);
  });

  test("a dry run gives the same refusal as the save", async () => {
    expect(await refusal(await save(".claude/settings.json", "?dryRun=true"))).toMatchObject({ status: 400, code: "PATH_TRAVERSAL" });
  });

  test.each([".claude/settings.json", "marketing/linked/settings.json"])("does not read %s", async (path) => {
    const res = await fetch(`${BASE}/api/cmo/content/file?path=${encodeURIComponent(path)}`, { headers: bearer });
    expect(await refusal(res)).toMatchObject({ status: 400, code: "PATH_TRAVERSAL" });
  });

  test("still saves and reads marketing files", async () => {
    expect((await save("marketing/post.md")).status).toBe(200);
    expect((await save("marketing/new/idea.md")).status).toBe(200);
    expect(readFileSync(join(root, "marketing", "post.md"), "utf8")).toBe("changed");
  });
});

describe("where a change comes from", () => {
  test.each(["http://localhost:5173", "https://evil.example", "null", `http://localhost.evil.example:${DASHBOARD_PORT}`])(
    "refuses a change from %s, even with a valid login",
    async (origin) => {
      for (const login of [cookie, bearer]) {
        expect(await refusal(await toast({ ...login, ...json, Origin: origin }))).toMatchObject({ status: 403, code: "UNAUTHORIZED" });
      }
    },
  );

  test("refuses the browser login when no page is named", async () => {
    expect((await toast({ ...cookie, ...json })).status).toBe(403);
  });

  test.each([DASHBOARD, `http://127.0.0.1:${DASHBOARD_PORT}`])("accepts the dashboard at %s", async (origin) => {
    expect((await toast({ ...cookie, ...json, Origin: origin })).status).toBe(200);
  });

  test("accepts an agent or script that sends the token", async () => {
    expect((await toast({ ...bearer, ...json })).status).toBe(200);
  });

  test("covers a change that sends no body", async () => {
    const remove = (headers: Record<string, string>) =>
      fetch(`${BASE}/api/activity/1?confirm=true&dryRun=true`, { method: "DELETE", headers });
    expect((await remove({ ...cookie, Origin: "http://localhost:5173" })).status).toBe(403);
    expect((await remove({ ...cookie, Origin: DASHBOARD })).status).not.toBe(403);
    expect((await remove(bearer)).status).not.toBe(415);
  });

  test("reading is not affected", async () => {
    expect((await fetch(`${BASE}/api/cmo/content/manifest`, { headers: cookie })).status).toBe(200);
  });
});

describe("what a change is written in", () => {
  test.each(["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "application/jsonp"])(
    "refuses a %s body",
    async (type) => {
      expect(await refusal(await toast({ ...bearer, "Content-Type": type }))).toMatchObject({ status: 415, code: "BAD_INPUT" });
    },
  );

  test("accepts JSON with a charset", async () => {
    expect((await toast({ ...bearer, "Content-Type": "application/json; charset=utf-8" })).status).toBe(200);
  });
});
