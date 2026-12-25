// What a good install looks like, as checks on what an app says and what is on disk.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { byFolder, megabytes, sizeOf, walkFiles } from "./files";
import type { Host, Listing } from "./hosts/types";
import { personaFiles, type Source } from "./source";

export type Status = "pass" | "fail" | "note" | "not proven";
export type Check = { readonly name: string; readonly status: Status; readonly detail: string };

/** The seven personas that plan, research and review for the skills. */
const PERSONAS = 7;
/** The tracked files are about 15-20 MB with Blood sources and packs. Twice that is a mistake. */
const MAX_BYTES = 30_000_000;

const few = (names: readonly string[], max = 4): string => (names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} and ${names.length - max} more`);
const shortName = (name: string): string => name.split(":").at(-1) ?? name;
const check = (name: string, good: boolean, detail: string): Check => ({ name, status: good ? "pass" : "fail", detail });

/** Every folder in skills/ is listed once, and nothing else of ours is. `before` is the app without us. */
export const skillsOnce = (name: string, host: Host, before: Listing, now: Listing, expected: readonly string[]): Check => {
  const known = new Set(before.skills);
  const added = now.skills.filter((skill) => !known.has(skill)).map(shortName);
  const count = (skill: string): number => added.filter((other) => other === skill).length;
  const wanted = new Set(expected);
  const missing = expected.filter((skill) => count(skill) === 0);
  const twice = expected.filter((skill) => count(skill) > 1);
  const extra = [...new Set(added.filter((skill) => !wanted.has(skill)))];
  const problems = [
    ...(missing.length ? [`${missing.length} missing (${few(missing)})`] : []),
    ...(twice.length ? [`${twice.length} listed more than once (${few(twice)})`] : []),
    ...(extra.length ? [`${extra.length} not in skills/ (${few(extra)})`] : []),
  ];
  const once = expected.length - missing.length - twice.length;
  return check(name, problems.length === 0, `${once} of ${expected.length} listed once${problems.length ? `; ${problems.join("; ")}` : ""} [${host.evidence}]`);
};

/** A Markdown file in agents/ that has no frontmatter is a document, and an app that lists it as an agent is wrong. */
export const noDocumentAsAgent = (host: Host, before: Listing, now: Listing): Check => {
  const name = "no README or other document listed as an agent";
  if (now.agents === null) return { name, status: "not proven", detail: `${host.label} does not say which agents it loaded` };
  const known = new Set(before.agents ?? []);
  const agents = now.agents.filter((agent) => !known.has(agent));
  const documents = agents.filter((agent) => {
    const parts = agent.split(":");
    if (parts.at(-1)?.toLowerCase() === "readme") return true;
    const file = [parts, parts.slice(1)].map((path) => join(now.folder ?? "", "agents", ...path) + ".md").find((path) => existsSync(path));
    return file !== undefined && !readFileSync(file, "utf8").startsWith("---");
  });
  const listed = `${agents.length} ${agents.length === 1 ? "agent" : "agents"} from the plugin`;
  return check(name, documents.length === 0, `${listed}${documents.length ? `, and ${documents.length} of them are documents: ${few(documents.map(shortName))}` : ""} [${host.evidence}]`);
};

/** Each persona is in the installed copy, unchanged, and its own skill points to it. */
export const personasReachable = (source: Source, folder: string | null): Check => {
  const name = "personas are in the installed plugin";
  if (!folder) return check(name, false, "no installed copy to look in");
  const personas = personaFiles(source.work);
  const installed = new Map(personaFiles(folder).map((persona) => [persona.path, persona]));
  const names = new Set(personas.map((persona) => persona.name));
  const lost = personas.filter(({ path }) => !installed.has(path) || readFileSync(join(folder, path), "utf8") !== readFileSync(join(source.work, path), "utf8"));
  const unused = personas.filter(({ skill, name: persona }) =>
    !walkFiles(join(folder, "skills", skill)).some((file) => file.endsWith(".md") && !file.endsWith(`personas/${persona}.md`) && readFileSync(file, "utf8").includes(`personas/${persona}.md`)));
  const problems = [
    ...(names.size === PERSONAS ? [] : [`the plugin has ${names.size} in skills/<skill>/references/personas/, not ${PERSONAS}`]),
    ...(lost.length ? [`missing or changed in the installed copy: ${few(lost.map((persona) => persona.path))}`] : []),
    ...(unused.length ? [`no file in its own skill points to ${few(unused.map((persona) => persona.path))}`] : []),
  ];
  return check(name, problems.length === 0, `${problems.length ? problems.join("; ") : `${names.size} of ${PERSONAS}, each named by its own skill`} [counted files]`);
};

export const oneVersion = (name: string, host: Host, now: Listing, version: string): Check =>
  check(name, now.versions.length === 1 && now.versions[0] === version, `active: ${now.versions.join(", ") || "none"}; expected ${version} [${host.evidence}]`);

export const smallEnough = (folder: string | null, grewBy: number): Check => {
  const name = "installed size";
  if (!folder) return check(name, false, "no installed copy to measure");
  const history = sizeOf(join(folder, ".git"));
  const packages = sizeOf(join(folder, "node_modules"));
  const files = sizeOf(folder) - history - packages;
  const parts = [`${megabytes(files)} of files`, ...(history ? [`${megabytes(history)} of git history`] : []), ...(packages ? [`${megabytes(packages)} of node_modules`] : [])];
  return check(name, files <= MAX_BYTES && packages === 0, `${parts.join(", ")}; the home grew by ${megabytes(grewBy)} [counted files]`);
};

export const nothingCopied = (name: string, added: readonly string[]): Check =>
  check(name, added.length === 0, `${added.length === 0 ? "none" : byFolder(added)} [counted files]`);
