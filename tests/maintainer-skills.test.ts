// The skills in .claude/skills are for people working on this repository. They
// go stale silently, so check what a machine can: links, file names, and that
// the verification script still removes every provider key the app reads.

import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const skillsDir = ".claude/skills";
const docs = [...new Bun.Glob(`${skillsDir}/**/*.md`).scanSync({ cwd: root, dot: true })].sort();
const text = (path: string) => readFileSync(join(root, path), "utf8");

describe("maintainer skills", () => {
  test("exist and name themselves after their folder", () => {
    const skills = docs.filter((path) => path.endsWith("/SKILL.md"));
    expect(skills.length).toBeGreaterThan(0);
    for (const path of skills) {
      const folder = path.split("/").at(-2);
      expect(text(path)).toStartWith(`---\nname: ${folder}\ndescription: `);
    }
  });

  test("link only to files that exist", () => {
    const broken = docs.flatMap((path) =>
      [...text(path).matchAll(/\]\((?!https?:|#)([^)#]+)/g)]
        .map((match) => match[1]!)
        .filter((link) => !existsSync(resolve(root, dirname(path), link)))
        .map((link) => `${path}: ${link}`),
    );
    expect(broken).toEqual([]);
  });

  test("name only repository files that exist", () => {
    const named = /(?<![\w/.-])((?:src|studio|skills|agents|tests|scripts|docs|\.github|\.claude)\/[\w./-]*\w\.(?:tsx?|[cm]?js|json|md|sql|ya?ml))\b/g;
    const missing = docs.flatMap((path) =>
      [...text(path).matchAll(named)]
        .map((match) => match[1]!)
        .filter((file) => !existsSync(join(root, file)) && !existsSync(join(root, "studio", file)))
        .map((file) => `${path}: ${file}`),
    );
    expect(missing).toEqual([]);
  });

  test("the verification script removes every credential the app reads", () => {
    const script = text(`${skillsDir}/verify-mktg/scripts/control-mktg`);
    const removed = new Set(script.match(/^SCRUB_VARS=.*$/gm)!.join(" ").match(/[A-Z][A-Z0-9_]+/g));
    const credential = /_(?:KEY|TOKEN|SECRET|PASSWORD|LOGIN)$/;
    const sources = ["src", "tools/clis", "studio/lib", "studio/server", "studio/bin"].flatMap((folder) =>
      [...new Bun.Glob("**/*.{ts,js}").scanSync({ cwd: join(root, folder) })].map((path) => join(folder, path)),
    );
    const reads = new Set(sources.flatMap((path) =>
      [...text(path).matchAll(/env(?:\.|\[")([A-Z][A-Z0-9_]+)/g)].map((match) => match[1]!),
    ).filter((name) => credential.test(name)));
    expect(reads.size).toBeGreaterThan(5);
    expect([...reads].filter((name) => !removed.has(name)).sort()).toEqual([]);
  });

  test("do not ship to people who install the package", () => {
    const { files } = JSON.parse(text("package.json")) as { files: string[] };
    expect(files.filter((path) => path === ".claude" || path.startsWith(".claude/"))).toEqual([]);
  });
});
