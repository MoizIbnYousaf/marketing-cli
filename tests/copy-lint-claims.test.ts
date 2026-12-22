// Customer counts and results need a source; a price does not; empty words warn.
import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { lintText } from "../src/core/copy-lint";

const lint = (text: string) => lintText("copy.md", text, []);
const rules = (text: string) => lint(text).map((i) => `${i.rule}:${i.severity}`);
const CLAIM = "unsupported-claim:error";

describe("unsupported claims", () => {
  test.each([
    "Trusted by 5,000 cafes, saving 30% on average.",
    "# Trusted by 5,000 cafes",
    "Loved by thousands of founders.",
    "Join 12,000+ happy customers.",
    "We have 340 teams on the paid plan.",
    "It saves cafes 30% on supplies.",
    "Increase your conversions by 40% in a week.",
    "Our pages load 3x faster.",
    "Get 25% more replies.",
    "Customers cut food waste 18%.",
    "We offer 42% faster growth.",
    "| Pro | Used by 2,400 teams |",
  ])("error: %s", (line) => {
    expect(rules(line)).toEqual([CLAIM]);
  });

  test.each([
    "Trusted by 5,000 cafes (https://example.com/customers).",
    "It saves cafes 30% on supplies [Documented].",
    "Customers cut food waste 18%, see brand/research/waste.md",
  ])("a source on the line clears it: %s", (line) => {
    expect(rules(line)).toEqual([]);
  });

  test.each([
    "Tidepool costs $9 a month.",
    "Pro is $49/mo, or $1,200 a year.",
    "| Starter | $19 |",
    "Up to 10 users per workspace.",
    "Save 20% when you pay yearly.",
    "Use code CAFE for 15% off.",
    "Interview 5 customers this week.",
    "Find your first 100 customers.",
    "Talk to 10 users before you write a word.",
    "It takes 5 minutes to set up.",
    "I built it for a year and got 0 users.",
    "Your 8 team members will lose access.",
  ])("not a claim: %s", (line) => {
    expect(rules(line)).toEqual([]);
  });

  test("other bare numbers, targets and large sums still get the mild warning", () => {
    expect(rules("Margins sit near 12%.")).toEqual(["unattributed-numeric-claims:warn"]);
    expect(rules("Goal: increase trials by 20% before March.")).toEqual(["unattributed-numeric-claims:warn"]);
    expect(rules("The market is worth $4 billion.")).toEqual(["unattributed-numeric-claims:warn"]);
    expect(rules("We made $40,000 in revenue.")).toEqual(["unattributed-numeric-claims:warn"]);
  });
});

describe("empty words", () => {
  test("every filler and vocabulary entry in the shipped slop list warns", async () => {
    const list = await readFile(join(import.meta.dir, "../skills/cmo/references/ai-slop-patterns.md"), "utf8");
    const phrases: string[] = [];
    for (const heading of ["## Transition/Filler Patterns", "## Vocabulary Tells"]) {
      const section = list.split(heading)[1]!.split("\n## ")[0]!;
      for (const row of section.split("\n")) {
        const quoted = row.match(/^\|\s*"([^"]+)"/)?.[1];
        if (quoted) phrases.push(quoted);
      }
    }
    expect(phrases.length).toBeGreaterThan(10);
    for (const phrase of phrases) {
      const line = phrase === "landscape" ? "The competitive landscape is crowded." : `${phrase} this one line of copy.`;
      expect({ phrase, rules: rules(line) }).toEqual({ phrase, rules: ["empty-words:warn"] });
    }
  });

  test("a curly apostrophe is still the same phrase, and one line gives one warning", () => {
    const found = lint("Here\u2019s the thing: we delve into nuanced data.");
    expect(found.map((i) => i.rule)).toEqual(["empty-words"]);
    expect(found[0]!.message).toContain("delve");
    expect(found[0]!.message).toContain("nuanced");
  });

  test.each([
    "Read brand/landscape.md before you write.",
    "# Market Landscape",
    "Shoot it in landscape and in portrait.",
    "Most people say they will think about it.",
    "The landscape around Banff is worth the drive.",
  ])("ordinary use is fine: %s", (line) => {
    expect(rules(line)).toEqual([]);
  });
});
