// The version under test: a clean git copy of a checkout, served to the agent
// apps as if it were the public GitHub repository.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { resolveProgram } from "./profile";

export type Source = {
  readonly root: string;
  /** Where it was copied from. Its blood/bin or blood/.blood/pkgs builds the npm package. */
  readonly checkout: string;
  /** Working copy. Its commit is what the apps install. */
  readonly work: string;
  /** Git address the apps are given. Always the GitHub one. */
  readonly url: string;
  readonly plugin: string;
  readonly marketplace: string;
  readonly commit: string;
  /** Goes in the temporary home's .gitconfig, so the GitHub address reaches our copy. Empty for the public one. */
  readonly gitconfig: string;
};

export type Persona = { readonly skill: string; readonly name: string; readonly path: string };

const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=verify-installs", "-c", "user.email=verify@localhost", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: cwd, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const readJson = (path: string): Record<string, unknown> => JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;

export const versionOf = (dir: string): string => String(readJson(join(dir, "package.json")).version);

export const uncommittedFiles = (checkout: string): string[] => git(checkout, "status", "--porcelain").split("\n").filter(Boolean);

/** The GitHub address in package.json, without `git+` and `.git`. */
const githubAddress = (dir: string): string => {
  const { repository } = readJson(join(dir, "package.json")) as { repository?: string | { url?: string } };
  const url = typeof repository === "string" ? repository : (repository?.url ?? "");
  return url.replace(/^git\+/, "").replace(/\.git$/, "");
};

/** Copies the checkout's HEAD. With `fromGithub` it clones the public default branch instead. */
export const prepareSource = (checkout: string, root: string, fromGithub: boolean): Source => {
  const from = realpathSync(resolve(checkout));
  const address = githubAddress(from);
  const [, base, repo] = /^(https:\/\/[^/]+\/[^/]+\/)([^/]+)$/.exec(address) ?? [];
  if (!base || !repo) throw new Error(`package.json has no https GitHub repository address: "${address}"`);
  const work = join(root, "source");
  git(root, "clone", "--quiet", "--no-hardlinks", fromGithub ? `${address}.git` : from, work);

  let gitconfig = "";
  if (!fromGithub) {
    const served = join(root, "served");
    const bare = join(served, `${repo}.git`);
    mkdirSync(served);
    git(root, "init", "--quiet", "--bare", "-b", "main", bare);
    git(bare, "config", "receive.shallowUpdate", "true"); // CI checks out one commit.
    git(work, "remote", "set-url", "origin", bare);
    git(work, "push", "--quiet", "origin", "HEAD:refs/heads/main");
    const owner = base.split("/").at(-2);
    gitconfig = [
      `[url "file://${served}/"]`,
      `\tinsteadOf = ${base}`,
      `\tinsteadOf = git@github.com:${owner}/`,
      `\tinsteadOf = ssh://git@github.com/${owner}/`,
      "",
    ].join("\n");
  }
  const marketplace = readJson(join(work, ".claude-plugin/marketplace.json"));
  return {
    root,
    checkout: from,
    work,
    url: `${address}.git`,
    plugin: String(readJson(join(work, ".claude-plugin/plugin.json")).name),
    marketplace: String(marketplace.name),
    commit: git(work, "rev-parse", "--short", "HEAD"),
    gitconfig,
  };
};

export const skillFolders = (dir: string): string[] => {
  const skills = join(dir, "skills");
  if (!existsSync(skills)) return [];
  return readdirSync(skills, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
};

/** skills/<skill>/references/personas/<persona>.md */
export const personaFiles = (dir: string): Persona[] =>
  skillFolders(dir).flatMap((skill) => {
    const folder = join(dir, "skills", skill, "references", "personas");
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((file) => file.endsWith(".md") && file !== "README.md")
      .sort()
      .map((file) => ({ skill, name: basename(file, ".md"), path: join("skills", skill, "references", "personas", file) }));
  });

export const NEW_SKILL = "verify-installs-new-skill";

/**
 * Releases a newer version of our copy: a higher number in every manifest, one
 * skill added and one retired, so an update that only adds files is caught.
 */
export const publishNewer = (source: Source): { readonly version: string; readonly retired: string } => {
  const current = versionOf(source.work);
  const [major, minor, patch] = current.split(".").map(Number);
  const version = `${major}.${minor}.${(patch ?? 0) + 1}`;
  const retired = skillFolders(source.work).at(-1) ?? "";
  for (const file of git(source.work, "ls-files", "*.json").split("\n")) {
    const path = join(source.work, file);
    const text = readFileSync(path, "utf8");
    const next = text.replaceAll(`"version": "${current}"`, `"version": "${version}"`);
    if (next !== text) writeFileSync(path, next);
  }
  rmSync(join(source.work, "skills", retired), { recursive: true });
  mkdirSync(join(source.work, "skills", NEW_SKILL));
  writeFileSync(join(source.work, "skills", NEW_SKILL, "SKILL.md"), `---\nname: ${NEW_SKILL}\ndescription: Proves that an update arrived.\n---\n\n# New skill\n`);
  git(source.work, "add", "--all", ".");
  git(source.work, "commit", "--quiet", "--no-verify", "-m", `Release ${version}`);
  git(source.work, "push", "--quiet", "origin", "HEAD:refs/heads/main");
  return { version, retired };
};

/** Takes the newer version back, so the next step starts from the checkout's own commit. */
export const withdrawNewer = (source: Source): void => {
  git(source.work, "reset", "--quiet", "--hard", source.commit);
  git(source.work, "push", "--quiet", "--force", "origin", "HEAD:refs/heads/main");
};

export type PackedNpm = {
  readonly root: string;
  readonly platform: string | null;
  readonly platformPackageName: string | null;
};

const PLATFORM_PACKAGES: Readonly<Record<string, string>> = {
  "darwin-arm64": "@moizibnyousaf/marketing-cli-darwin-arm64",
  "linux-x64": "@moizibnyousaf/marketing-cli-linux-x64",
  "linux-arm64": "@moizibnyousaf/marketing-cli-linux-arm64",
};

/** True when this checkout can pack an npm tarball containing a native Blood binary. */
export const canPackNpm = (checkout: string): boolean => {
  if (existsSync(join(checkout, "blood/bin/mktg"))) return true;
  return Bun.which("blood") !== null && existsSync(join(checkout, "blood/.blood/pkgs"));
};

/** Packs the cross-platform root npm package plus the matching host platform binary package in a clean copy. */
export const packNpm = (source: Source): PackedNpm => {
  const dir = join(source.root, "package");
  git(source.root, "clone", "--quiet", source.work, dir);
  const realNode = resolveProgram("node");
  const nodeBinDir = realNode ? dirname(realNode) : null;
  const realNpm = resolveProgram("npm", nodeBinDir) ?? "npm";
  const pathEnv = nodeBinDir ? `${nodeBinDir}:${process.env.PATH ?? ""}` : (process.env.PATH ?? "");
  const env = { PATH: pathEnv, HOME: source.root, npm_config_cache: join(source.root, "npm-cache"), npm_config_update_notifier: "false" };

  const packedRoot = execFileSync(realNpm, ["pack", "--silent", "--pack-destination", source.root], { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const root = join(source.root, packedRoot.trim().split("\n").at(-1) ?? "");

  const target = `${process.platform}-${process.arch}`;
  const platformPackageName = PLATFORM_PACKAGES[target] ?? null;
  if (!platformPackageName) return { root, platform: null, platformPackageName: null };

  const prebuilt = join(source.checkout, "blood/bin");
  let binSource = prebuilt;
  if (!existsSync(join(prebuilt, "mktg"))) {
    const pkgsCache = join(source.checkout, "blood/.blood/pkgs");
    if (existsSync(pkgsCache)) {
      mkdirSync(join(dir, "blood/.blood"), { recursive: true });
      cpSync(pkgsCache, join(dir, "blood/.blood/pkgs"), { recursive: true, verbatimSymlinks: true });
    }
    const bloodDir = join(dir, "blood");
    mkdirSync(join(bloodDir, "bin"), { recursive: true });
    execFileSync("blood", ["build", "studio.main", "-o", "bin/mktg"], { cwd: bloodDir, env, stdio: "pipe" });
    symlinkSync("mktg", join(bloodDir, "bin/mktg-studio"));
    binSource = join(bloodDir, "bin");
  }

  const rootPkg = readJson(join(dir, "package.json"));
  const platDir = join(source.root, `platform-${target}`);
  mkdirSync(join(platDir, "bin"), { recursive: true });
  mkdirSync(join(platDir, "Resources/fonts"), { recursive: true });
  // Match release.yml: never pack hardlinks or symlinks into npm platform tarballs.
  cpSync(join(binSource, "mktg"), join(platDir, "bin/mktg"));
  if (target === "darwin-arm64") {
    writeFileSync(
      join(platDir, "bin/studio"),
      "#!/bin/bash\nDIR=\"$(cd -- \"$(dirname -- \"$0\")\" && pwd)\"\nexec -a studio \"$DIR/mktg\" \"$@\"\n",
      { mode: 0o755 },
    );
  }
  const fontsDir = join(dir, "blood/app/fonts");
  if (existsSync(fontsDir)) {
    for (const file of readdirSync(fontsDir)) {
      if (file.endsWith(".ttf")) cpSync(join(fontsDir, file), join(platDir, "Resources/fonts", file));
    }
  }
  for (const doc of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
    if (existsSync(join(dir, doc))) cpSync(join(dir, doc), join(platDir, doc));
  }
  writeFileSync(
    join(platDir, "package.json"),
    `${JSON.stringify(
      {
        name: platformPackageName,
        version: String(rootPkg.version),
        description: `Native Blood binaries and Studio fonts for marketing-cli (${target}).`,
        os: [process.platform],
        cpu: [process.arch],
        files: ["bin", "Resources", "LICENSE", "THIRD_PARTY_NOTICES.md"],
        license: rootPkg.license,
        author: rootPkg.author,
        repository: rootPkg.repository,
        homepage: rootPkg.homepage,
        bugs: rootPkg.bugs,
      },
      null,
      2,
    )}\n`,
  );
  const packedPlatform = execFileSync(realNpm, ["pack", "--silent", "--pack-destination", source.root], { cwd: platDir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const platform = join(source.root, packedPlatform.trim().split("\n").at(-1) ?? "");
  return { root, platform, platformPackageName };
};
