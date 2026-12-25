import { run, type Profile } from "../profile";
import type { Source } from "../source";
import { need, PERSONA_NOT_PROVEN, type Host, type Listing } from "./types";

type Installed = {
  readonly name: string;
  readonly version: string;
  readonly enabled: boolean;
  readonly path: string;
  readonly skills?: string[];
  readonly agents?: string[];
};

const agy = (profile: Profile, ...args: string[]) => run(profile, "agy", args, 150);

/** `agy plugin list` answers without a sign-in. A session does not start without one. */
const list = async (profile: Profile, source: Source): Promise<Listing> => {
  const out = need(agy(profile, "plugin", "list", "--json"), "agy plugin list").trim();
  const plugins = (out.startsWith("[") ? (JSON.parse(out) as Installed[]) : []).filter((plugin) => plugin.enabled);
  const ours = plugins.filter((plugin) => plugin.name === source.plugin);
  return {
    skills: plugins.flatMap((plugin) => plugin.skills ?? []),
    agents: plugins.flatMap((plugin) => plugin.agents ?? []),
    versions: ours.map((plugin) => plugin.version),
    folder: ours[0]?.path ?? null,
  };
};

const install = (profile: Profile, source: Source) => agy(profile, "plugin", "install", source.url.replace(/\.git$/, ""));

export const antigravityHost: Host = {
  id: "antigravity",
  label: "Antigravity",
  program: "agy",
  evidence: "asked agy plugin list",
  list,
  install,
  update: install, // Antigravity has no update command: installing again replaces the copy.
  uninstall: (profile, source) => agy(profile, "plugin", "uninstall", source.plugin),
  settings: [".gemini/config/config.json", ".gemini/config/mcp_config.json", ".gemini/config/import_manifest.json", ".gemini/settings.json"],
  keeps: () => null,
  notProven: ["what a running Antigravity session loads: it needs a Google sign-in", PERSONA_NOT_PROVEN],
};
