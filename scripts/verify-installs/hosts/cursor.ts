// Cursor installs plugins from a window in the app, after a sign-in, and has no
// command for it. The copy goes in the folder Cursor documents for local
// plugins, and the checks count files by its published discovery rules.

import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import type { Profile, Result } from "../profile";
import { skillFolders, versionOf, type Source } from "../source";
import { PERSONA_NOT_PROVEN, type Host, type Listing } from "./types";

const LOCAL = ".cursor/plugins/local";
const DONE: Result = { ok: true, stdout: "", stderr: "", why: "" };

const place = (profile: Profile, source: Source): Result => {
  const folder = join(profile.home, LOCAL, source.plugin);
  rmSync(folder, { recursive: true, force: true });
  cpSync(source.work, folder, { recursive: true, filter: (path) => basename(path) !== ".git" });
  return DONE;
};

/** A folder with a SKILL.md in it is a skill. */
const skillsIn = (dir: string): string[] => skillFolders(dir).filter((name) => existsSync(join(dir, "skills", name, "SKILL.md")));

/** Cursor takes every Markdown file in agents/ as an agent, a README too. */
const agentsIn = (dir: string): string[] =>
  existsSync(join(dir, "agents")) ? readdirSync(join(dir, "agents")).filter((file) => /\.(md|mdc|markdown)$/.test(file)).map((file) => basename(file).replace(/\.\w+$/, "")) : [];

const list = async (profile: Profile, source: Source): Promise<Listing> => {
  const own = join(profile.home, ".cursor");
  const folder = join(profile.home, LOCAL, source.plugin);
  const installed = existsSync(folder);
  if (installed) {
    const manifest = JSON.parse(readFileSync(join(folder, ".cursor-plugin/plugin.json"), "utf8")) as { name?: string };
    if (manifest.name !== source.plugin) throw new Error(`.cursor-plugin/plugin.json has the name "${manifest.name}"`);
  }
  return {
    skills: [...(installed ? skillsIn(folder).map((name) => `${source.plugin}:${name}`) : []), ...skillsIn(own)],
    agents: [...(installed ? agentsIn(folder).map((name) => `${source.plugin}:${name}`) : []), ...agentsIn(own)],
    versions: installed ? [versionOf(folder)] : [],
    folder: installed ? folder : null,
  };
};

export const cursorHost: Host = {
  id: "cursor",
  label: "Cursor",
  program: null,
  evidence: "counted files",
  list,
  install: place,
  update: place,
  uninstall: (profile, source) => {
    rmSync(join(profile.home, LOCAL, source.plugin), { recursive: true, force: true });
    return DONE;
  },
  settings: [],
  keeps: () => null,
  notProven: ["install, update and uninstall by Cursor itself, and what it loads: it has no command for plugins, only a window behind a sign-in", PERSONA_NOT_PROVEN],
};
