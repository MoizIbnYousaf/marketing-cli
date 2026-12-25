// What is on disk in a temporary home, and which of it is ours.

import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Path inside the folder -> fingerprint of its content. */
export type Snapshot = ReadonlyMap<string, string>;

const MIN_BYTES = 40; // Shorter files, such as an empty JSON object, say nothing about who wrote them.

export const walkFiles = (dir: string, skip: readonly string[] = [".git", "node_modules"]): string[] => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skip.includes(entry.name) ? [] : walkFiles(path, skip);
    return entry.isFile() ? [path] : [];
  });
};

export const snapshot = (dir: string): Snapshot =>
  new Map(walkFiles(dir).map((path) => [relative(dir, path), createHash("sha256").update(readFileSync(path)).digest("hex")]));

export type Ours = { readonly contents: ReadonlySet<string>; readonly skills: ReadonlySet<string>; readonly plugin: string };

/** Fingerprints of every file in the given copies of the plugin. */
export const describeOurs = (copies: readonly string[], skills: Iterable<string>, plugin: string): Ours => {
  const contents = new Set<string>();
  for (const copy of copies) {
    for (const path of walkFiles(copy)) {
      if (statSync(path).size >= MIN_BYTES) contents.add(createHash("sha256").update(readFileSync(path)).digest("hex"));
    }
  }
  return { contents, skills: new Set(skills), plugin };
};

/** Same content as one of our files, inside a skill folder with one of our names, or named after us. */
export const isOurs = (path: string, content: string, ours: Ours): boolean => {
  if (ours.contents.has(content)) return true;
  const parts = path.split("/");
  if (parts.some((part) => part === ours.plugin || part.startsWith("mktg-") || part === ".mktg")) return true;
  return parts.some((part, index) => part === "skills" && ours.skills.has(parts[index + 1] ?? ""));
};

export const ourFiles = (files: Snapshot, ours: Ours): string[] => [...files].filter(([path, content]) => isOurs(path, content, ours)).map(([path]) => path);

/** The files of ours that appeared between two snapshots. */
export const ourNewFiles = (before: Snapshot, after: Snapshot, ours: Ours): string[] => ourFiles(after, ours).filter((path) => !before.has(path));

/** "57 files in .claude/skills, 7 files in .claude/agents". With `depth` it groups by that many leading folders. */
export const byFolder = (paths: readonly string[], depth?: number): string => {
  const counts = new Map<string, number>();
  for (const path of paths) {
    const parts = path.split("/");
    const at = depth ? depth - 1 : parts.findIndex((part) => part === "skills" || part === "agents");
    const folder = at > 0 ? parts.slice(0, at + 1).join("/") : parts.slice(0, Math.min(parts.length - 1, 6)).join("/") || ".";
    counts.set(folder, (counts.get(folder) ?? 0) + 1);
  }
  const groups = [...counts].sort((a, b) => b[1] - a[1]).map(([folder, count]) => `${count} ${count === 1 ? "file" : "files"} in ${folder}`);
  return groups.length <= 6 ? groups.join(", ") : `${groups.slice(0, 6).join(", ")} and ${groups.length - 6} more folders`;
};

/** Files in the home, other than those listed, whose text has the word in it. */
export const mentions = (home: string, word: string, except: ReadonlySet<string>): string[] =>
  walkFiles(home)
    .map((path) => relative(home, path))
    .filter((path) => !except.has(path) && statSync(join(home, path)).size < 4_000_000 && readFileSync(join(home, path), "utf8").includes(word));

export const sizeOf = (dir: string): number => {
  if (!existsSync(dir)) return 0;
  const stat = lstatSync(dir);
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(dir).reduce((total, name) => total + sizeOf(join(dir, name)), 0);
};

export const megabytes = (bytes: number): string => `${(bytes / 1_000_000).toFixed(1)} MB`;
