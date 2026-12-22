// Advice inside skills that must not contradict the rest of the playbook.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { Glob } from "bun";

const SKILLS = join(import.meta.dir, "..", "skills");
const read = (path: string): Promise<string> => Bun.file(join(SKILLS, path)).text();
const section = (markdown: string, heading: string): string => {
  const start = markdown.indexOf(`\n${heading}\n`);
  if (start === -1) throw new Error(`no heading: ${heading}`);
  const rest = markdown.slice(start + heading.length + 2);
  const end = rest.search(/\n#{1,2} /);
  return end === -1 ? rest : rest.slice(0, end);
};

describe("writing skills do not recommend a phrase the copy gate bans", () => {
  test("direct-response-copy and content-atomizer", async () => {
    const filler = section(await read("cmo/references/ai-slop-patterns.md"), "## Transition/Filler Patterns");
    const banned = Array.from(filler.matchAll(/^\| "([^"]+)" \|/gm), (m) => m[1]!.toLowerCase());
    expect(banned).toContain("here's the thing");
    const found: string[] = [];
    for (const skill of ["direct-response-copy", "content-atomizer"]) {
      for (const file of new Glob("**/*.md").scanSync(join(SKILLS, skill))) {
        (await read(`${skill}/${file}`)).split("\n").forEach((line, i) => {
          const text = line.toLowerCase().replaceAll("’", "'");
          for (const phrase of banned) if (text.includes(phrase)) found.push(`${skill}/${file}:${i + 1} ${phrase}`);
        });
      }
    }
    expect(found).toEqual([]);
  });
});

describe("audits ask for evidence, not an invented lift", () => {
  test.each(["page-cro", "conversion-flow-cro"])("%s", async (skill) => {
    const text = await read(`${skill}/SKILL.md`);
    expect(text).not.toMatch(/\*\*Expected impact:\*\*/i);
    expect(text).toMatch(/\*\*Evidence:\*\* \[/);
    expect(text).toMatch(/\*\*Measure:\*\* \[/);
  });

  test("the benchmark files do not say to quote a range as the expected lift", async () => {
    for (const file of ["page-cro/references/cro-benchmarks.md", "conversion-flow-cro/references/flow-benchmarks.md"]) {
      expect(await read(file)).not.toMatch(/estimate expected lift|for "Expected impact"/i);
    }
  });

  test("page-cro looks at 390px before scoring, and says so when it cannot", async () => {
    const capture = section(await read("page-cro/SKILL.md"), "## Workflow").split("### Step 2")[0]!;
    expect(capture).toMatch(/When a browser is available[^.]*390px/);
    expect(capture).toMatch(/When no browser is available, say so/);
  });
});

test("seo-audit activation is one unbroken list of steps", async () => {
  const activation = section(await read("seo-audit/SKILL.md"), "## On Activation");
  expect(Array.from(activation.matchAll(/^(\d)\. /gm), (m) => m[1])).toEqual(["1", "2", "3", "4"]);
  expect(activation).toMatch(/Show what loaded:\s+```\nBrand context loaded:/);
});

test("launch-strategy gives an audience under 1,000 the same advice everywhere", async () => {
  const lines = (await read("launch-strategy/SKILL.md")).split("\n");
  const small = lines.filter((line) => line.startsWith("|") && /no audience|< ?1,000|<1K/.test(line));
  expect(small.length).toBe(3);
  for (const line of small) {
    expect(line).toMatch(/borrow/i);
    expect(line).toMatch(/direct/i);
    expect(line).not.toMatch(/owned (channels )?only/i);
  }
});
