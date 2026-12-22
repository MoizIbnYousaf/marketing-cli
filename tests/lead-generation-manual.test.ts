// lead-generation must still be useful, and honest, when Exa Agent is not set up.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const FILE = join(import.meta.dir, "..", "skills", "lead-generation", "SKILL.md");
const section = (markdown: string, heading: string): string => {
  const start = markdown.indexOf(`\n${heading}\n`);
  if (start === -1) throw new Error(`no heading: ${heading}`);
  return markdown.slice(start + heading.length + 2).split(/\n#{1,2} /)[0]!;
};

describe("lead-generation without Exa Agent", () => {
  test("offers a manual list instead of stopping", async () => {
    const text = await Bun.file(FILE).text();
    expect(text).not.toMatch(/^Then stop\.$/m);
    expect(section(text, "## On Activation")).toContain("(#manual-list-without-exa-agent)");
  });

  test("every row carries its source, and no email is guessed", async () => {
    const manual = section(await Bun.file(FILE).text(), "## Manual list without Exa Agent");
    expect(manual).toContain("`source_url`");
    expect(manual).toContain("owner's own contacts");
    expect(manual).toMatch(/Never guess an email/);
    expect(manual).toMatch(/do not fill it from memory/);
  });
});
