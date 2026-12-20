import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const skillsDir = join(root, "skills");

const MAX_SKILL_READ_CAP_BYTES = 36_000;
const MAX_SINGLE_DESC_CHARS = 500;
const MAX_TOTAL_DESC_CHARS = 24_000;

const ZOMBIE_SKILLS = [
  "mktg-x",
  "paper-marketing",
  "slideshow-script",
  "tiktok-slideshow",
  "cmo-remotion",
  "higgsfield-soul-id",
  "higgsfield-product-photoshoot",
  "gh-axi",
  "chrome-devtools-axi",
  "voice-extraction",
];

function getSkillNames(): string[] {
  return readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(skillsDir, d.name, "SKILL.md")))
    .map((d) => d.name)
    .sort();
}

function readFrontmatterDesc(content: string): string | null {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const lines = m[1]!.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.startsWith("description:")) continue;
    const rest = line.slice("description:".length).trim();
    if (rest === ">" || rest === "|" || rest === ">-" || rest === "|-") {
      const parts: string[] = [];
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j]!;
        if (/^[ \t]+/.test(next) || next.trim() === "") {
          if (next.trim()) parts.push(next.trim());
        } else break;
      }
      return parts.join(" ");
    }
    if ((rest.startsWith('"') && rest.endsWith('"')) || (rest.startsWith("'") && rest.endsWith("'"))) {
      if (rest.startsWith('"')) {
        try { return JSON.parse(rest) as string; } catch {}
      }
      return rest.slice(1, -1);
    }
    return rest;
  }
  return null;
}

describe("cross-harness skill conventions", () => {
  const skills = getSkillNames();

  test("every SKILL.md stays under the 36 KB Codex read-cap ratchet", () => {
    const offenders: string[] = [];
    for (const s of skills) {
      const bytes = statSync(join(skillsDir, s, "SKILL.md")).size;
      if (bytes > MAX_SKILL_READ_CAP_BYTES) offenders.push(`${s}: ${bytes} B > ${MAX_SKILL_READ_CAP_BYTES} B`);
    }
    expect(offenders).toEqual([]);
  });

  test("description budget stays within per-skill and total caps", () => {
    const offenders: string[] = [];
    let total = 0;
    for (const s of skills) {
      const desc = readFrontmatterDesc(readFileSync(join(skillsDir, s, "SKILL.md"), "utf-8"));
      if (!desc) {
        offenders.push(`${s}: missing description`);
        continue;
      }
      total += desc.length;
      if (desc.length > MAX_SINGLE_DESC_CHARS) offenders.push(`${s}: ${desc.length} > ${MAX_SINGLE_DESC_CHARS}`);
    }
    expect(offenders).toEqual([]);
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_DESC_CHARS);
  });

  test("zero $ARGUMENTS or CLAUDE_SKILL_DIR leaks in SKILL.md files", () => {
    const offenders: string[] = [];
    for (const s of skills) {
      const content = readFileSync(join(skillsDir, s, "SKILL.md"), "utf-8");
      if (content.includes("$ARGUMENTS")) offenders.push(`${s}: contains $ARGUMENTS`);
      if (content.includes("CLAUDE_SKILL_DIR")) offenders.push(`${s}: contains CLAUDE_SKILL_DIR`);
    }
    expect(offenders).toEqual([]);
  });

  test("zero broken relative markdown links in SKILL.md", () => {
    const offenders: string[] = [];
    const linkRe = /\]\(((?:references|assets|scripts|modes)\/[^)#\s]+)(?:#[^)]*)?\)/g;
    for (const s of skills) {
      const content = readFileSync(join(skillsDir, s, "SKILL.md"), "utf-8");
      let m: RegExpExecArray | null;
      const re = new RegExp(linkRe.source, "g");
      while ((m = re.exec(content)) !== null) {
        if (!existsSync(join(skillsDir, s, m[1]!))) {
          offenders.push(`skills/${s}/SKILL.md -> ${m[1]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  test("zero zombie references to deleted skills inside SKILL.md", () => {
    const offenders: string[] = [];
    for (const s of skills) {
      const content = readFileSync(join(skillsDir, s, "SKILL.md"), "utf-8");
      for (const z of ZOMBIE_SKILLS) {
        const re = new RegExp(`\\b${z.replace(/-/g, "\\-")}\\b`, "i");
        if (re.test(content)) offenders.push(`skills/${s}/SKILL.md references deleted '${z}'`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
