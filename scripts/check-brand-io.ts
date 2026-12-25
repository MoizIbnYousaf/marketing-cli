#!/usr/bin/env bun
// mktg — Brand I/O drift checker.
//
// Compares each skill's SKILL.md frontmatter `reads:` / `writes:` against
// skills-manifest.json `reads` / `writes`.
//
// Convention: frontmatter uses `brand/x.md`; the manifest uses bare `x.md`.
// Frontmatter entries that are not brand files (marketing/..., docs/...,
// brand/cmo-preferences.md which is not in BRAND_FILES) are ignored.
// Skills whose frontmatter declares neither key are skipped (reported as
// "undeclared"): for them, and for all others, every brand file that the text
// names must be in the manifest, because mktg run hands over what stands there.
//
// Usage: bun scripts/check-brand-io.ts   (exit 1 on drift)

import { join } from "node:path";
import { existsSync } from "node:fs";

const BRAND_FILES = [
  "voice-profile.md",
  "positioning.md",
  "audience.md",
  "competitors.md",
  "landscape.md",
  "keyword-plan.md",
  "creative-kit.md",
  "stack.md",
  "assets.md",
  "learnings.md",
] as const;

type SkillsManifest = {
  readonly skills: Readonly<Record<string, { readonly reads: readonly string[]; readonly writes: readonly string[] }>>;
};

type SkillFrontmatter = {
  readonly name: string;
  readonly description: string;
  readonly reads?: readonly string[];
  readonly writes?: readonly string[];
};

const BLOCK_HEADER = /^([|>])([1-9][+-]?|[+-][1-9]?)?\s*(?:#.*)?$/;
const indentOf = (line: string): number => line.length - line.trimStart().length;
const isBlank = (line: string): boolean => line.trim() === "";
const stripComment = (text: string): string => {
  const at = text.search(/(^|\s)#/);
  return at < 0 ? text : text.slice(0, at);
};
const isPlainNull = (text: string): boolean => /^(null|Null|NULL|~)$/.test(text);
const foldFlowLines = (lines: readonly string[]): string => {
  let out = "";
  let empties = 0;
  let started = false;
  for (const line of lines) {
    if (line === "") { empties += 1; continue; }
    if (started) out += empties > 0 ? "\n".repeat(empties) : " ";
    out += line;
    started = true;
    empties = 0;
  }
  return out;
};
const closingQuote = (text: string, quote: string, from: number): number => {
  for (let k = from; k < text.length; k++) {
    const c = text[k];
    if (quote === '"' && c === "\\") { k += 1; continue; }
    if (c === quote) {
      if (quote === "'" && text[k + 1] === "'") { k += 1; continue; }
      return k;
    }
  }
  return -1;
};
const readQuoted = (lines: readonly string[], start: number, first: string): { value: string; next: number } | null => {
  const quote = first[0]!;
  const parts: string[] = [];
  let rest = first.slice(1);
  let i = start;
  for (;;) {
    const end = closingQuote(rest, quote, 0);
    if (end >= 0) { parts.push(rest.slice(0, end)); break; }
    parts.push(rest);
    if (i >= lines.length) return null;
    rest = lines[i]!;
    i += 1;
  }
  const trimmed = parts.map((p, k) => {
    let t = p;
    if (k > 0) t = t.trimStart();
    if (k < parts.length - 1) t = t.trimEnd();
    return t;
  });
  return { value: quote === "'" ? foldFlowLines(trimmed).replace(/''/g, "'") : foldFlowLines(trimmed), next: i };
};
const readSequenceItem = (text: string): string => {
  const head = text.trim();
  if (head.startsWith('"') || head.startsWith("'")) {
    const quoted = readQuoted([], 0, head);
    if (quoted) return quoted.value;
  }
  const plain = stripComment(head).trim();
  return isPlainNull(plain) ? "" : plain;
};
const splitFlowItems = (body: string): string[] => {
  const items: string[] = [];
  let current = "";
  for (let k = 0; k < body.length; k++) {
    const c = body[k]!;
    if (c === '"' || c === "'") {
      const end = closingQuote(body, c, k + 1);
      const stop = end < 0 ? body.length - 1 : end;
      current += body.slice(k, stop + 1);
      k = stop;
      continue;
    }
    if (c === ",") { items.push(current); current = ""; continue; }
    current += c;
  }
  items.push(current);
  return items;
};
const readFlowSequence = (lines: readonly string[], start: number, inline: string): { items: string[]; next: number } | null => {
  const parts: string[] = [];
  let rest = inline.trim().slice(1);
  let i = start;
  for (;;) {
    let close = -1;
    for (let k = 0; k < rest.length; k++) {
      const c = rest[k]!;
      if (c === '"' || c === "'") { const end = closingQuote(rest, c, k + 1); if (end < 0) break; k = end; continue; }
      if (c === "#" && (k === 0 || /\s/.test(rest[k - 1]!))) break;
      if (c === "[" || c === "{") return null;
      if (c === "]") { close = k; break; }
    }
    if (close >= 0) { parts.push(rest.slice(0, close)); break; }
    parts.push(stripComment(rest));
    if (i >= lines.length) return null;
    rest = lines[i]!;
    i += 1;
  }
  const body = parts.join(" ");
  if (body.trim() === "") return { items: [], next: i };
  const raw = splitFlowItems(body).map((item) => item.trim());
  if (raw.length > 1 && raw[raw.length - 1] === "") raw.pop();
  return { items: raw.map(readSequenceItem), next: i };
};
const readBlock = (lines: readonly string[], start: number, header: RegExpMatchArray): { value: string; next: number } => {
  const style = header[1]!;
  let indent = Number(header[2]?.match(/[1-9]/)?.[0] ?? 0);
  let i = start;
  const body: string[] = [];
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (isBlank(line)) { body.push(indent > 0 && line.length > indent ? line.slice(indent) : ""); continue; }
    if (indent === 0) indent = indentOf(line);
    if (indent === 0 || indentOf(line) < indent) break;
    body.push(line.slice(indent));
  }
  let last = body.length;
  while (last > 0 && body[last - 1] === "") last -= 1;
  const content = body.slice(0, last);
  return { value: style === "|" ? content.join("\n") : foldFlowLines(content), next: i };
};
const readTopLevelScalar = (lines: readonly string[], start: number, inline: string): { value: string; next: number } | null => {
  const head = inline.trim();
  const header = head.match(BLOCK_HEADER);
  if (header) return readBlock(lines, start, header);
  if (head.startsWith('"') || head.startsWith("'")) return readQuoted(lines, start, head);
  const collected: string[] = [stripComment(head).trim()];
  let i = start;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (isBlank(line)) { collected.push(""); continue; }
    if (indentOf(line) === 0) break;
    if (/^\s*#/.test(line)) continue;
    collected.push(stripComment(line).trim());
  }
  const value = foldFlowLines(collected);
  return { value: isPlainNull(value) ? "" : value, next: i };
};

const parseFrontmatter = (content: string): SkillFrontmatter | null => {
  const text = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const match = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match || !match[1]) return null;
  const lines = match[1].split("\n");
  const result: Record<string, string | string[]> = {};
  let i = 0;
  while (i < lines.length) {
    const kvMatch = lines[i]!.match(/^(\w[\w-]*)\s*:(?:\s+(.*))?$/);
    i += 1;
    if (!kvMatch) continue;
    const key = kvMatch[1]!;
    const inline = kvMatch[2] ?? "";
    let j = i;
    while (j < lines.length && lines[j]!.trim() === "") j += 1;
    if (inline.trim() === "" && j < lines.length && /^\s*-(\s+|$)/.test(lines[j]!)) {
      const items: string[] = [];
      for (i = j; i < lines.length; i++) {
        const line = lines[i]!;
        if (line.trim() === "") continue;
        const item = line.match(/^\s*-\s+(.*)$/);
        if (!item) break;
        items.push(readSequenceItem(item[1]!));
      }
      result[key] = items;
      continue;
    }
    if (inline.trim().startsWith("[")) {
      const flow = readFlowSequence(lines, i, inline);
      if (!flow) return null;
      result[key] = flow.items;
      i = flow.next;
      continue;
    }
    const scalar = readTopLevelScalar(lines, i, inline);
    if (!scalar) return null;
    result[key] = scalar.value;
    i = scalar.next;
  }
  if (!result.name || !result.description) return null;
  return {
    name: result.name as string,
    description: result.description as string,
    reads: Array.isArray(result.reads) ? result.reads : undefined,
    writes: Array.isArray(result.writes) ? result.writes : undefined,
  };
};

export type BrandIoDrift = {
  readonly skill: string;
  readonly field: "reads" | "writes";
  readonly frontmatter: readonly string[];
  readonly manifest: readonly string[];
  readonly missingInManifest: readonly string[];
  readonly extraInManifest: readonly string[];
};

export type BrandIoReport = {
  readonly checked: readonly string[];
  readonly undeclared: readonly string[];
  readonly drift: readonly BrandIoDrift[];
  readonly unlisted: readonly { readonly skill: string; readonly files: readonly string[] }[];
};

const BRAND_SET = new Set<string>(BRAND_FILES);

export const normalizeBrandRefs = (refs: readonly string[] | undefined): string[] => {
  if (!refs) return [];
  const out = new Set<string>();
  for (const ref of refs) {
    const trimmed = ref.trim().replace(/^\.\//, "");
    const bare = trimmed.startsWith("brand/") ? trimmed.slice("brand/".length) : trimmed;
    if (bare.includes("/")) continue;
    if (BRAND_SET.has(bare)) out.add(bare);
  }
  return [...out].sort();
};

const namedIn = (text: string): string[] =>
  [...new Set([...text.matchAll(/(?<![\w/[-])(?:brand\/)?([\w-]+\.md)/g)].map((m) => m[1]!))].filter((file) => BRAND_SET.has(file));

const diff = (a: readonly string[], b: readonly string[]): string[] =>
  a.filter((x) => !b.includes(x)).sort();

export const checkBrandIo = async (root: string): Promise<BrandIoReport> => {
  const manifest: SkillsManifest = await Bun.file(join(root, "skills-manifest.json")).json();
  const checked: string[] = [];
  const undeclared: string[] = [];
  const drift: BrandIoDrift[] = [];
  const unlisted: { skill: string; files: string[] }[] = [];

  for (const [name, entry] of Object.entries(manifest.skills)) {
    const skillPath = join(root, "skills", name, "SKILL.md");
    if (!existsSync(skillPath)) continue;
    const text = await Bun.file(skillPath).text();
    const files = diff(namedIn(text), [...entry.reads, ...entry.writes]);
    if (files.length > 0) unlisted.push({ skill: name, files });
    const fm = parseFrontmatter(text);
    const block = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
    const declared = /^(reads|writes)\s*:/m.test(block);
    if (!fm || !declared) {
      undeclared.push(name);
      continue;
    }
    checked.push(name);
    for (const field of ["reads", "writes"] as const) {
      const fromFm = normalizeBrandRefs(fm[field]);
      const fromManifest = [...(entry[field] ?? [])].sort();
      const missingInManifest = diff(fromFm, fromManifest);
      const extraInManifest = diff(fromManifest, fromFm);
      if (missingInManifest.length === 0 && extraInManifest.length === 0) continue;
      drift.push({ skill: name, field, frontmatter: fromFm, manifest: fromManifest, missingInManifest, extraInManifest });
    }
  }
  return { checked, undeclared, drift, unlisted };
};

export const formatBrandIoReport = (report: BrandIoReport): string => {
  const lines: string[] = [];
  lines.push(`checked ${report.checked.length} skills, ${report.undeclared.length} undeclared (no reads/writes frontmatter)`);
  if (report.undeclared.length > 0) lines.push(`  undeclared: ${report.undeclared.join(", ")}`);
  for (const { skill, files } of report.unlisted) lines.push(`NOT IN THE MANIFEST: ${skill} names ${files.join(", ")}`);
  if (report.drift.length === 0) {
    lines.push("no drift");
    return lines.join("\n");
  }
  lines.push(`DRIFT (${report.drift.length}):`);
  for (const d of report.drift) {
    lines.push(`  ${d.skill}.${d.field}`);
    if (d.missingInManifest.length > 0) lines.push(`    + manifest missing: ${d.missingInManifest.join(", ")}`);
    if (d.extraInManifest.length > 0) lines.push(`    - manifest extra:   ${d.extraInManifest.join(", ")}`);
  }
  return lines.join("\n");
};

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  const report = await checkBrandIo(root);
  console.log(formatBrandIoReport(report));
  process.exit(report.drift.length + report.unlisted.length === 0 ? 0 : 1);
}
