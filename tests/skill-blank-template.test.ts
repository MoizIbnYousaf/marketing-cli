// `mktg init` writes every brand file as a blank form. A skill that switches to
// "update" because the file exists would ask the owner to refine nothing.
import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { dirname, join } from "node:path";

const SKILLS = join(import.meta.dir, "..", "skills");
const UPDATE_BRANCH = /^#+ If [\w-]+\.md EXISTS|\*\*Exists\*\* → Update|if it exists, this is an update/m;

const updating: string[] = [];
for (const file of new Glob("*/SKILL.md").scanSync(SKILLS)) {
  if (UPDATE_BRANCH.test(await Bun.file(join(SKILLS, file)).text())) updating.push(dirname(file));
}

const SECTION: Readonly<Record<string, string>> = {
  "brand-voice": "voice-profile.md",
  "audience-research": "audience.md",
  "competitive-intel": "competitors.md",
  "positioning-angles": "positioning.md",
  "landscape-scan": "landscape.md",
  "keyword-research": "keyword-plan.md",
};

describe("skills that update a brand file", () => {
  test.each(Object.entries(SECTION))("%s treats a blank %s as a first run", async (skill, file) => {
    const text = await Bun.file(join(SKILLS, skill, "SKILL.md")).text();
    const blank = text.split("\n").find((line) => line.includes("blank form"));
    expect(blank).toContain("mktg brand freshness --json");
    expect(blank).toContain(`\`brand/${file}\``);
    expect(blank).toContain("`template`");
    expect(blank).toContain("first run");
  });

  test("no skill switches to an update just because the file is there", () => {
    expect(updating).toEqual([]);
  });
});
