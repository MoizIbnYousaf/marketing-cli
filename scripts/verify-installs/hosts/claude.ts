import { existsSync } from "node:fs";
import { join } from "node:path";
import { run, type Profile } from "../profile";
import type { Source } from "../source";
import { inOrder, need, PERSONA_NOT_PROVEN, type Host, type Listing } from "./types";

type Installed = { readonly id: string; readonly version: string; readonly installPath?: string };
type Session = { readonly subtype?: string; readonly skills?: string[]; readonly agents?: string[] };

const claude = (profile: Profile, ...args: string[]) => run(profile, "claude", args, 150);
const idOf = (source: Source): string => `${source.plugin}@${source.marketplace}`;

/**
 * Starts a real session and reads the list it opens with. `/context` is
 * answered on this machine, so it needs no sign-in and calls no model. The
 * plugin's MCP servers are left out: listing skills should not reach the web.
 * `claude plugin details` is not used, because it leaves out agents in subfolders.
 */
const session = (profile: Profile): Session => {
  const out = need(
    claude(profile, "-p", "/context", "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}'),
    "Claude did not start a session",
  );
  for (const line of out.split("\n").filter(Boolean)) {
    const event = JSON.parse(line) as Session;
    if (event.subtype === "init") return event;
  }
  throw new Error("Claude started a session but did not list what it loaded");
};

const list = async (profile: Profile, source: Source): Promise<Listing> => {
  const all = JSON.parse(need(claude(profile, "plugin", "list", "--json"), "claude plugin list")) as Installed[];
  const ours = all.filter((plugin) => plugin.id.split("@")[0] === source.plugin);
  const { skills = [], agents = [] } = session(profile);
  return { skills, agents, versions: ours.map((plugin) => plugin.version), folder: ours[0]?.installPath ?? null };
};

/** Claude marks old copies for deletion instead of deleting them. */
const keeps = (profile: Profile, path: string): string | null => {
  const parts = path.split("/");
  const version = parts.slice(0, 6).join("/"); // .claude/plugins/cache/<marketplace>/<plugin>/<version>
  if (!path.startsWith(".claude/plugins/cache/") || parts.length < 7) return null;
  return existsSync(join(profile.home, version, ".orphaned_at")) ? "marked for deletion; Claude removes it after 14 days, while another plugin is installed" : null;
};

export const claudeHost: Host = {
  id: "claude",
  label: "Claude",
  program: "claude",
  evidence: "asked Claude",
  list,
  install: (profile, source) =>
    inOrder(
      () => claude(profile, "plugin", "marketplace", "add", source.url),
      () => claude(profile, "plugin", "install", idOf(source)),
    ),
  update: (profile, source) =>
    inOrder(
      () => claude(profile, "plugin", "marketplace", "update", source.marketplace),
      () => claude(profile, "plugin", "update", idOf(source)),
    ),
  uninstall: (profile, source) =>
    inOrder(
      () => claude(profile, "plugin", "uninstall", idOf(source)),
      () => claude(profile, "plugin", "marketplace", "remove", source.marketplace),
    ),
  settings: [".claude/settings.json", ".claude/plugins/installed_plugins.json", ".claude/plugins/known_marketplaces.json"],
  keeps,
  notProven: [PERSONA_NOT_PROVEN],
};
