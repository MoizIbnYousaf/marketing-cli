import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { refuseRealHome, run, type Profile } from "../profile";
import type { Source } from "../source";
import { inOrder, need, PERSONA_NOT_PROVEN, type Host, type Listing } from "./types";

type Skill = { readonly name: string; readonly path: string; readonly enabled: boolean; readonly pluginId?: string };
type Plugins = { readonly installed: { readonly name: string; readonly version: string }[] };

const codex = (profile: Profile, ...args: string[]) => run(profile, "codex", args, 150);
const idOf = (source: Source): string => `${source.plugin}@${source.marketplace}`;

/** Asks Codex's own app server, which its desktop app and editor extension use, for the skills in a project. No sign-in. */
const loadedSkills = (profile: Profile): Promise<Skill[]> =>
  new Promise((resolve, reject) => {
    refuseRealHome(profile.home);
    const server = spawn("/usr/bin/env", ["codex", "app-server"], { cwd: profile.work, env: { ...profile.env }, stdio: ["pipe", "pipe", "ignore"] });
    const finish = (settle: () => void): void => {
      clearTimeout(timer);
      server.kill("SIGKILL");
      settle();
    };
    const timer = setTimeout(() => finish(() => reject(new Error("Codex did not list its skills in 60s"))), 60_000);
    server.on("error", (error) => finish(() => reject(error)));
    server.on("exit", () => finish(() => reject(new Error("Codex stopped before it listed its skills"))));
    createInterface({ input: server.stdout }).on("line", (line) => {
      const message = JSON.parse(line) as { id?: number; result?: { data?: { skills: Skill[] }[] }; error?: { message: string } };
      if (message.id !== 1) return;
      const skills = message.result?.data?.[0]?.skills;
      finish(() => (skills ? resolve(skills) : reject(new Error(`Codex could not list its skills: ${message.error?.message ?? line}`))));
    });
    const requests = [
      { id: 0, method: "initialize", params: { clientInfo: { name: "verify-installs", version: "1" } } },
      { method: "initialized" },
      { id: 1, method: "skills/list", params: { cwds: [profile.work], forceReload: true } },
    ];
    server.stdin.write(requests.map((request) => `${JSON.stringify(request)}\n`).join(""));
  });

const list = async (profile: Profile, source: Source): Promise<Listing> => {
  const { installed } = JSON.parse(need(codex(profile, "plugin", "list", "--json"), "codex plugin list")) as Plugins;
  const skills = (await loadedSkills(profile)).filter((skill) => skill.enabled);
  const ours = skills.find((skill) => skill.pluginId === idOf(source));
  // Codex has no list of agents. It tells the model which it may start, so read that text.
  const prompt = need(codex(profile, "debug", "prompt-input", "hello"), "codex debug prompt-input");
  const agents = [...prompt.matchAll(/\bagents\/((?:[\w-]+\/)*[\w-]+)\.(?:md|toml)\b/g)].map((match) => match[1] ?? "");
  return {
    skills: skills.map((skill) => skill.name),
    agents: [...new Set(agents)],
    versions: installed.filter((plugin) => plugin.name === source.plugin).map((plugin) => plugin.version),
    folder: ours ? ours.path.replace(/\/skills\/[^/]+\/SKILL\.md$/, "") : null,
  };
};

export const codexHost: Host = {
  id: "codex",
  label: "Codex",
  program: "codex",
  evidence: "asked Codex",
  list,
  install: (profile, source) =>
    inOrder(
      () => codex(profile, "plugin", "marketplace", "add", source.url),
      () => codex(profile, "plugin", "add", idOf(source)),
    ),
  update: (profile, source) => codex(profile, "plugin", "marketplace", "upgrade", source.marketplace),
  uninstall: (profile, source) =>
    inOrder(
      () => codex(profile, "plugin", "remove", idOf(source)),
      () => codex(profile, "plugin", "marketplace", "remove", source.marketplace),
    ),
  settings: [".codex/config.toml", ".codex/hooks.json"],
  keeps: () => null,
  notProven: [PERSONA_NOT_PROVEN],
};
