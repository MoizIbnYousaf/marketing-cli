// A skill that hands work to a skill nobody ships leaves the agent at a dead end.
// Handovers are read from the places that make them (a Related Skills list, a
// "Skills used" line, a table column headed "skill", an arrow, "hand to", "the
// x skill"), so an ordinary bold or code word is never taken for a skill name.
import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

/** Skills other projects ship. A skill may use one when it is installed, and must work without it. */
const COMPANIONS = new Set([
  "last30days", // added with `mktg skill add last30days`
  "exa-search", "company-research", // Exa's own skills
  "remotion-best-practices", "remotion-captions", "remotion-create", "remotion-elements", "remotion-markup", // Remotion's
  "openseo-competitor-analysis", "openseo-keyword-clustering", "openseo-keyword-research",
  "openseo-link-prospecting", "openseo-project-setup", // OpenSEO's
  "higgsfield-product-photoshoot", "higgsfield-soul-id", // Higgsfield's
]);

const NAME = "/?([a-z][a-z0-9]*(?:-[a-z0-9]+)*)";
const BOLD = `\\*\\*${NAME}\\*\\*`;
const MARKED = `(?:${BOLD}|\`${NAME}\`)`;
const LISTED = new RegExp(MARKED, "g");
const HAND_TO = new RegExp(`\\b[Hh]and(?:s|ed)?(?: [^.|]{1,40})? to (?:the )?${MARKED}`, "g");
const CALLED_SKILL = new RegExp(`${MARKED} skill\\b`, "g"); // "the **x** skill"
const SLASH = /(?:→|->|\b[Rr]un|\b[Ii]nvoke:?) `?\/([a-z][a-z0-9]*(?:-[a-z0-9]+)+)`?(?![\w/])/g;
/** Weak signs: "→ **kill**" is a verdict, "→ **revops**" is a handover. Only a skill-like name counts. */
const POINTS_AT = new RegExp(`(?:→|->|\\b[Ss]ee|\\blives? in|\\b[Uu]se|\\b[Rr]oute to) (?:the )?${BOLD}`, "g");

/** Skills of the upstream set some of ours were adapted from. None ships under this name. */
const UPSTREAM = [
  "aso", "co-marketing", "community-marketing", "competitor-profiling", "competitors", "customer-research",
  "events", "influencer-marketing", "marketing-plan", "offers", "product-marketing", "prospecting",
  "public-relations", "revops", "sales-enablement", "sms", "video",
];

const names = (text: string, pattern: RegExp): string[] =>
  Array.from(text.matchAll(pattern), (m) => (m[1] ?? m[2])!);

/** Skill names one markdown file hands work to, with their line numbers. */
export const handovers = (markdown: string, retired: ReadonlySet<string> = new Set(UPSTREAM)): { line: number; name: string }[] => {
  const found: { line: number; name: string }[] = [];
  let related = false;
  let skillColumns: number[] | null = null; // null outside a table
  markdown.split("\n").forEach((text, i) => {
    const add = (list: string[]) => list.forEach((name) => found.push({ line: i + 1, name }));
    if (/^#+ /.test(text)) related = /^#+ Related Skills/i.test(text);
    const row = text.trim().startsWith("|") ? text.split("|") : null;
    if (!row) skillColumns = null;
    else if (skillColumns === null) skillColumns = row.flatMap((cell, c) => (/^\s*(?:The )?skills?\b/i.test(cell) ? [c] : []));
    else add(skillColumns.flatMap((c) => names(row[c] ?? "", LISTED)));

    if (related && /^\s*[-*] /.test(text)) add(names(text.split(/: | — | - /)[0]!, LISTED));
    if (/\*\*Skills used\*\*:/.test(text)) add(names(text.replace(/\([^)]*\)/g, "").replace("**Skills used**", ""), LISTED));
    for (const pattern of [CALLED_SKILL, SLASH]) add(names(text, pattern));
    for (const pattern of [HAND_TO, POINTS_AT]) {
      add(names(text, pattern).filter((name) => name.includes("-") || retired.has(name)));
    }
  });
  return found;
};

describe("skill handovers", () => {
  test("every one names a shipped skill, or a companion another project ships", async () => {
    const manifest = await Bun.file(join(ROOT, "skills-manifest.json")).json();
    const shipped = new Set(Object.keys(manifest.skills));
    const retired = new Set([...UPSTREAM, ...Object.keys(manifest.redirects)]);
    const dead = new Set<string>();
    let seen = 0;
    for (const file of new Glob("skills/**/*.md").scanSync(ROOT)) {
      for (const { line, name } of handovers(await Bun.file(join(ROOT, file)).text(), retired)) {
        seen++;
        if (!shipped.has(name) && !COMPANIONS.has(name)) dead.add(`${file}:${line} ${name}`);
      }
    }
    expect([...dead].sort()).toEqual([]);
    expect(seen).toBeGreaterThan(200); // the patterns still find handovers at all
  });

  test("Studio's brand file tables name shipped skills", async () => {
    const manifest = await Bun.file(join(ROOT, "skills-manifest.json")).json();
    for (const file of ["studio/lib/brand-files.ts", "studio/lib/brand-editor.ts"]) {
      const writers = Array.from((await Bun.file(join(ROOT, file)).text()).matchAll(/(?:skill|writer): "([\w-]+)"/g), (m) => m[1]!);
      expect(writers.length).toBeGreaterThan(5);
      expect(writers.filter((name) => !(name in manifest.skills))).toEqual([]);
    }
  });

  test("no companion is also shipped", async () => {
    const manifest = await Bun.file(join(ROOT, "skills-manifest.json")).json();
    expect([...COMPANIONS].filter((name) => name in manifest.skills)).toEqual([]);
  });

  test.each([
    ["## Related Skills\n\n- **revops**: pipeline stages", ["revops"]],
    ["## Related Skills\n\n- Channel skills (`ads`, `emails`): loop bodies", ["ads", "emails"]],
    ["- **Skills used**: `seo-audit`, `analytics` (thresholds in `ads`)", ["seo-audit", "analytics"]],
    ["| Found | Skill that runs it |\n|---|---|\n| Links | **link-building** |", ["link-building"]],
    ["Pipeline stages → **revops**. Attribution feeds it.", ["revops"]],
    ["Hand the findings to **revops** to act on.", ["revops"]],
    ["This is covered in the **analytics** skill.", ["analytics"]],
    ["-> /visual-style (writes creative-kit.md)", ["visual-style"]],
  ])("reads the handover in %j", (markdown, expected) => {
    expect(handovers(markdown).map((h) => h.name)).toEqual(expected);
  });

  test.each([
    "The creative is **not** the bottleneck; **offers** and **pricing** are.",
    "CPA above 2x target → **kill**. Under the floor → **wait**.",
    "Use **bold** once, see **Table 2**, and run `ffmpeg` with the `wait` flag.",
    "Hand the frames to `ffmpeg`.",
    "- **draft**: written, nothing sent\n- **send**: needs approval",
    "Set `draft-external` in the result, then link to `/pricing` and /alternatives.",
    "| Status | Meaning |\n|---|---|\n| **published** | live |",
    "| Problem | Command |\n|---|---|\n| Skill missing | `mktg` |\n| Tool missing (`ffmpeg`) | `mktg doctor` |",
    "## Related Metrics\n\n- **activation**: first value reached",
    "Install the skill, then read the **same** page twice.",
  ])("finds nothing in %j", (markdown) => {
    expect(handovers(markdown)).toEqual([]);
  });
});
