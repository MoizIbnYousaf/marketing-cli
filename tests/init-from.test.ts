// `mktg init --from <url>` says in its JSON whether the page was read, and why not.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handler, schema } from "../src/commands/init";
import { pageSignals } from "../src/core/site-source";
import type { GlobalFlags } from "../src/types";

type From = { url: string; status: string; reason: string | null; localSources: string[]; next: string | null };

let cwd: string;
beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "mktg-init-from-"));
});
afterEach(async () => rm(cwd, { recursive: true, force: true }));

const init = async (args: string[], dryRun = false) => {
  const flags: GlobalFlags = { json: true, dryRun, fields: [], cwd, jsonInput: undefined };
  const result = await handler(["--yes", "--skip-skills", "--skip-agents", ...args], flags);
  if (!result.ok) throw new Error(result.error.message);
  return { exitCode: result.exitCode, data: result.data as typeof result.data & { from?: From; scraped?: object } };
};

describe("init --from", () => {
  test("a refused address is a failure in the JSON, with the reason and the local files to read", async () => {
    await writeFile(join(cwd, "README.md"), "# Tidepool\n");
    await writeFile(join(cwd, "index.html"), "<h1>Tidepool</h1>");
    const { exitCode, data } = await init(["--from", "http://localhost:4321/"]);
    expect(exitCode).toBe(0); // the rest of init still worked
    expect(data.brand.created.length).toBe(10);
    expect(data.from).toMatchObject({ url: "http://localhost:4321/", status: "failed", localSources: ["README.md", "index.html"] });
    expect(data.from!.reason).toBeTruthy();
    expect(data.from!.next).toContain("README.md");
    expect(data.from!.next).toContain("index.html");
    expect(data.setup.nextSteps[0]).toBe(data.from!.next!);
    expect(data).not.toHaveProperty("scraped");
  });

  test("an address that does not answer is a failure too, and with no local files it says what else to do", async () => {
    const { data } = await init(["--from", "https://tidepool.invalid/"]);
    expect(data.from).toMatchObject({ status: "failed", localSources: [] });
    expect(data.from!.reason).toBeTruthy();
    expect(data.from!.next).toContain("--from");
  }, 20_000);

  test("the dry run says it would read the address, or that it would be refused", async () => {
    expect((await init(["--from", "https://example.com"], true)).data.from).toMatchObject({ url: "https://example.com", status: "would-read", reason: null });
    const refused = await init(["--from", "./index.html"], true);
    expect(refused.data.from!.status).toBe("failed");
    expect(refused.data).not.toHaveProperty("scraped");
  });

  test("--skip-brand says the address was not read; no --from adds nothing", async () => {
    expect((await init(["--skip-brand", "--from", "https://example.com"])).data.from).toMatchObject({ status: "skipped" });
    expect((await init([])).data).not.toHaveProperty("from");
  });

  test("the schema documents it", () => {
    expect(Object.keys(schema.output)).toEqual(expect.arrayContaining(["from.status", "from.reason", "from.localSources", "from.next"]));
  });
});

describe("pageSignals", () => {
  test("reads title, description and headings", () => {
    const page = '<title>Tidepool</title><meta name="description" content="Weekly cost report"><h1>Know your <b>costs</b></h1>';
    expect(pageSignals(page)).toEqual({ title: "Tidepool", description: "Weekly cost report", headings: ["Know your costs"] });
  });

  test("a page with nothing to read is not a success", () => {
    expect(pageSignals('<div id="root"></div><script src="/app.js"></script>')).toBeNull();
  });
});
