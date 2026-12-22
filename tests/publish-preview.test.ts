// A dry run shows what would go out; a path in `content` never does.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeSandbox, runPublish, type Sandbox } from "./integration/publish-cli-harness";

type Preview = {
  item: number; adapter: string; type: string; destination: string | null; recipient: string | null;
  subject: string | null; text: string; textLength: number; truncated: boolean;
};
type Result = { dryRun: boolean; preview?: Preview[]; warnings: string[]; adapters: { results: { status: string }[] }[] };

let sb: Sandbox;
beforeEach(async () => {
  sb = await makeSandbox();
});
afterEach(async () => sb.cleanup());

const publish = async (items: unknown[], args: string[] = ["--dry-run"], env: Record<string, string> = {}) => {
  await mkdir(join(sb.project, "campaign"), { recursive: true });
  await writeFile(join(sb.project, "campaign", "publish.json"), JSON.stringify({ name: "launch", items }));
  const run = await runPublish(sb, ["campaign", ...args, "--json"], env);
  return { exitCode: run.exitCode, data: run.json as unknown as Result };
};

describe("publish --dry-run preview", () => {
  test("shows adapter, recipient, subject and shortened text, even with no API key", async () => {
    const body = `Hello Rosa. ${"We read supplier invoices. ".repeat(40)}`;
    const { exitCode, data } = await publish([
      { type: "email", adapter: "resend", content: body, metadata: { to: ["rosa@example.com", "sam@example.com"], from: "a@example.com", subject: "Two minutes?" } },
    ]);
    expect(exitCode).toBe(4); // the key is still missing
    expect(data.preview).toHaveLength(1);
    const shown = data.preview![0]!;
    expect(shown).toMatchObject({
      item: 0, adapter: "resend", type: "email", recipient: "rosa@example.com, sam@example.com",
      subject: "Two minutes?", textLength: body.length, truncated: true,
    });
    expect(shown.text.startsWith("Hello Rosa.")).toBe(true);
    expect(shown.text.length).toBeLessThan(body.length);
    expect(data.warnings).toEqual([]);
  });

  test("names where a social post, a queued post and a file would go", async () => {
    const { data } = await publish([
      { type: "social", adapter: "typefully", content: "Short post.", metadata: { platforms: ["x", "linkedin"] } },
      { type: "social", adapter: "postiz", content: "Short post.", metadata: { providers: ["bluesky"] } },
      { type: "social", adapter: "mktg-native", content: "Short post.", metadata: { providers: ["x"] } },
      { type: "file", adapter: "file", content: "Page text.", metadata: { filename: "home.txt" } },
    ]);
    const by = Object.fromEntries(data.preview!.map((p) => [p.adapter, p]));
    expect(by.typefully).toMatchObject({ destination: "x, linkedin", recipient: null, subject: null, text: "Short post.", truncated: false });
    expect(by.postiz!.destination).toBe("bluesky");
    expect(by["mktg-native"]!.destination).toBeNull(); // no such provider is connected
    expect(by.file!.destination).toBe(".mktg/published/home.txt");
  });

  test("says what a bare email would really be sent with", async () => {
    const { data } = await publish([{ type: "email", adapter: "resend", content: "Hi" }], ["--dry-run"], { RESEND_API_KEY: "test" });
    expect(data.preview![0]).toMatchObject({ recipient: null, subject: "Published via mktg" });
    expect(data.warnings.join("\n")).toContain("metadata.to");
    expect(data.warnings.join("\n")).toContain("metadata.subject");
  });
});

describe("a path in content", () => {
  beforeEach(async () => {
    await mkdir(join(sb.project, "marketing"), { recursive: true });
    await mkdir(join(sb.project, "campaign"), { recursive: true });
    await writeFile(join(sb.project, "marketing", "home page.md"), "# Home\n");
    await writeFile(join(sb.project, "campaign", "email.md"), "Hi\n");
  });

  test.each(["marketing/home page.md", "./marketing/home page.md", "@marketing/home page.md", "email.md"])(
    "warns for %s",
    async (content) => {
      const { data } = await publish([{ type: "file", adapter: "file", content }]);
      expect(data.warnings).toHaveLength(1);
      expect(data.warnings[0]).toContain("existing file");
      expect(data.warnings[0]).toContain(content);
    },
  );

  test("stops a confirmed run before any item goes out", async () => {
    const { exitCode, data } = await publish([{ type: "file", adapter: "file", content: "A real sentence." }, { type: "file", adapter: "file", content: "email.md" }], ["--confirm"]);
    expect(exitCode).toBe(2);
    expect((data as unknown as { error: { message: string } }).error.message).toStartWith("Nothing was sent. Item 1 (file)");
    expect(existsSync(join(sb.project, ".mktg", "published"))).toBe(false);
  });

  test("ordinary text, a missing file, a folder and a path outside the project do not warn", async () => {
    const { data } = await publish(
      ["Read marketing/home page.md today.", "marketing/nothing.md", "marketing", "../../etc/hosts"].map((content) => ({ type: "file", adapter: "file", content })),
    );
    expect(data.warnings).toEqual([]);
  });
});
