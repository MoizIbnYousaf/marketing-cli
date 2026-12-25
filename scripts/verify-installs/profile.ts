// A clean temporary home for one agent app, and the only way this script runs
// a command. Every command gets a small fixed environment: no keys, no sign-in,
// no real home folder.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";

/** Folders in a home where agent apps keep skills and settings. */
export const HOST_FOLDERS = [".claude", ".codex", ".agents", ".gemini", ".cursor", ".config"] as const;
const SYSTEM_PATH = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];

/** The home the account really has. HOME can be changed, and Bun's userInfo() only repeats HOME. */
export const accountHome = (): string =>
  realpathSync(execFileSync("/bin/sh", ["-c", 'eval echo "~$(id -un)"'], { encoding: "utf8" }).trim());

export const isInside = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + sep);

/** Throws when a temporary home is the real one, contains it, or links into it. */
export const refuseRealHome = (home: string, real: string = accountHome()): void => {
  const resolved = realpathSync(home);
  if (isInside(real, resolved)) throw new Error(`Refusing to run: the temporary profile ${home} is or contains the real home folder ${real}.`);
  for (const name of HOST_FOLDERS) {
    const folder = join(resolved, name);
    if (existsSync(folder) && !isInside(realpathSync(folder), resolved)) {
      throw new Error(`Refusing to run: ${folder} leads out of the temporary profile, to ${realpathSync(folder)}.`);
    }
  }
};

/**
 * Dates of everything in the real home that carries one of our names. Taken
 * before and after a run, two equal answers mean that the run left it alone.
 * Reads dates only, never contents.
 */
export const realHomeDates = (skills: readonly string[], plugin: string, real: string = accountHome()): string => {
  const skillFolders = [".claude/skills", ".agents/skills", ".codex/skills", ".cursor/skills", ".gemini/config/skills"];
  const pluginFolders = [".claude/plugins/cache", ".codex/plugins/cache", ".gemini/config/plugins", ".cursor/plugins/local"];
  const agentFolders = [".claude/agents", ".codex/agents", ".cursor/agents"];
  return [...skillFolders, ...agentFolders, ...pluginFolders.map((folder) => join(folder, plugin)), ...skillFolders.flatMap((folder) => skills.flatMap((skill) => [join(folder, skill), join(folder, skill, "SKILL.md")]))]
    .map((path) => `${path} ${statSync(join(real, path), { throwIfNoEntry: false })?.mtimeMs ?? "absent"}`)
    .join("\n");
};

export type Profile = {
  readonly root: string;
  readonly home: string;
  /** An empty project to start the app in. */
  readonly work: string;
  readonly env: Readonly<Record<string, string>>;
};

export type Result = { readonly ok: boolean; readonly stdout: string; readonly stderr: string; readonly why: string };

const isMiseShim = (path: string): boolean => {
  if (path.includes(`${sep}mise${sep}shims${sep}`)) return true;
  try {
    return realpathSync(path).endsWith(`${sep}mise`);
  } catch {
    return false;
  }
};

/**
 * Resolves a program on PATH past `mise` shims so isolated temp-HOME profiles
 * execute the real binary instead of a shim that fails without the user's HOME.
 */
export const resolveProgram = (program: string, nodeBinDir: string | null = null): string | null => {
  const found = Bun.which(program);
  if (!found) return null;
  if (!isMiseShim(found)) return found;
  if (program === "bun" && typeof process.versions.bun === "string" && existsSync(process.execPath)) {
    return process.execPath;
  }
  if (program === "node") {
    try {
      const real = execFileSync(found, ["-p", "process.execPath"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (real && existsSync(real) && !isMiseShim(real)) return real;
    } catch {
      // Fall through to PATH / mise which fallback.
    }
  }
  if (nodeBinDir) {
    const sibling = join(nodeBinDir, program);
    if (existsSync(sibling) && !isMiseShim(sibling)) return sibling;
  }
  try {
    const real = execFileSync("mise", ["which", program], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (real && existsSync(real) && !isMiseShim(real)) return real;
  } catch {
    // Fall through to non-shim PATH scan.
  }
  const pathDirs = (process.env.PATH ?? "").split(":").filter((dir) => dir && !dir.includes(`${sep}mise${sep}shims`));
  for (const dir of pathDirs) {
    const candidate = join(dir, program);
    if (existsSync(candidate) && !isMiseShim(candidate)) return candidate;
  }
  return found;
};

/** Makes the profile and puts only the named programs on its PATH. `mktg` is left out: an installed copy would hide the one under test. */
export const createProfile = (label: string, programs: readonly string[]): Profile => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), `mktg-verify-${label}-`)));
  const at = (name: string): string => join(root, name);
  for (const name of ["home", "work", "tmp", "bin"]) mkdirSync(at(name));
  const resolvedNode = resolveProgram("node", null);
  const nodeBinDir = resolvedNode && !isMiseShim(resolvedNode) ? dirname(resolvedNode) : null;
  let usesMiseShim = false;
  for (const program of new Set([...programs, "git", "node", "npm"])) {
    const found = program === "node" ? resolvedNode : resolveProgram(program, nodeBinDir);
    if (found) {
      if (isMiseShim(found)) usesMiseShim = true;
      symlinkSync(found, join(at("bin"), program));
    }
  }
  const home = at("home");
  const realHome = accountHome();
  // An app's folder tells marketing-cli that the app is there, so make only the one under test.
  const codex = programs.includes("codex");
  if (codex) mkdirSync(join(home, ".codex")); // Codex stops when CODEX_HOME does not exist.
  refuseRealHome(home, realHome);
  const miseEnv: Record<string, string> = usesMiseShim
    ? {
        MISE_DATA_DIR: process.env.MISE_DATA_DIR ?? join(realHome, ".local/share/mise"),
        MISE_CONFIG_DIR: process.env.MISE_CONFIG_DIR ?? join(realHome, ".config/mise"),
        MISE_CACHE_DIR: at("mise-cache"),
      }
    : {};
  return {
    root,
    home,
    work: at("work"),
    env: {
      HOME: home,
      PATH: [join(at("npm"), "bin"), at("bin"), ...SYSTEM_PATH].join(":"),
      TMPDIR: at("tmp"),
      TERM: "dumb",
      LANG: "en_US.UTF-8",
      ...miseEnv,
      ...(programs.includes("claude") ? { CLAUDE_CONFIG_DIR: join(home, ".claude") } : {}),
      ...(codex ? { CODEX_HOME: join(home, ".codex") } : {}),
      DISABLE_AUTOUPDATER: "1",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      npm_config_cache: at("npm-cache"),
      npm_config_update_notifier: "false",
    },
  };
};

export const removeProfile = (profile: Profile): void =>
  rmSync(profile.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

/** Runs a program from the profile's PATH. It never waits for a keyboard, and stops after `seconds`. */
export const run = (profile: Profile, program: string, args: readonly string[], seconds = 90): Result => {
  refuseRealHome(profile.home);
  const done = spawnSync("/usr/bin/env", [program, ...args], {
    cwd: profile.work,
    env: { ...profile.env },
    encoding: "utf8",
    input: "",
    timeout: seconds * 1000,
    killSignal: "SIGKILL",
    maxBuffer: 64 * 1024 * 1024,
  });
  const stdout = done.stdout ?? "";
  const stderr = done.stderr ?? "";
  const ok = done.status === 0;
  const last = `${stderr}\n${stdout}`.trim().split("\n").filter(Boolean).at(-1) ?? "";
  const why = ok ? "" : done.status === null ? `no answer in ${seconds}s` : `exit ${done.status}: ${last.slice(0, 300)}`;
  return { ok, stdout, stderr, why };
};
