// The npm package in a clean home: installed for the first time, and over an
// older version whose files the user has changed.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Check } from "./checks";
import { createProfile, HOST_FOLDERS, removeProfile, run, type Profile, type Result } from "./profile";
import { skillFolders, versionOf, type PackedNpm, type Source } from "./source";

export type Report = (check: Check) => void;
type Options = { readonly source: Source; readonly packed: PackedNpm; readonly keep: boolean };
type Json = Record<string, unknown>;

const check = (name: string, good: boolean, detail: string): Check => ({ name, status: good ? "pass" : "fail", detail });
const list = (value: unknown): readonly Json[] => (Array.isArray(value) ? (value as Json[]) : []);

const answer = (result: Result): Json => {
  try {
    return JSON.parse(result.stdout) as Json;
  } catch {
    return {};
  }
};

const install = (profile: Profile, ...specs: readonly string[]): Result =>
  run(profile, "npm", ["install", "--global", "--prefix", join(profile.root, "npm"), "--no-audit", "--no-fund", ...specs], 300);
const specsOf = (packed: PackedNpm): readonly string[] => (packed.platform ? ["--offline", "--omit=optional", packed.platform, packed.root] : [packed.root]);
const mktg = (profile: Profile, ...args: readonly string[]): Result => run(profile, "mktg", [...args, "--json"], 300);
const versionIn = (profile: Profile): string => String(answer(run(profile, "mktg", ["--version", "--json"])).version ?? "none");

const inHome = (label: string, programs: readonly string[], { source, keep }: Options, work: (profile: Profile) => void): void => {
  const profile = createProfile(label, programs);
  writeFileSync(join(profile.home, ".gitconfig"), source.gitconfig);
  try {
    work(profile);
  } finally {
    if (keep) console.log(`        kept: ${profile.root}`);
    else removeProfile(profile);
  }
};

const doctorFailures = (result: Result): string[] => list(answer(result).checks).filter((c) => c.status === "fail").map((c) => String(c.name));

/** One social post for the `direct` adapter. */
const post = (metadata: Json): string =>
  JSON.stringify({ name: "verify", items: [{ type: "social", adapter: "direct", content: "A test that is never sent.", metadata: { platforms: ["bluesky"], ...metadata } }] });

export const cleanInstall = (options: Options, report: Report): void =>
  inHome("package", [], options, (profile) => {
    const wanted = versionOf(options.source.work);
    const rootEntries = execFileSync("tar", ["-tzf", options.packed.root], { encoding: "utf8" }).split("\n");
    const bundledBins = rootEntries.filter((entry) => entry.includes("blood/bin/"));
    report(check("root tarball contains no single-arch blood/bin binaries", bundledBins.length === 0, bundledBins.length === 0 ? "clean" : bundledBins.join(", ")));

    const tarballs = [options.packed.root, ...(options.packed.platform ? [options.packed.platform] : [])];
    const linkEntries = tarballs.flatMap((tgz) =>
      execFileSync("tar", ["-tvzf", tgz], { encoding: "utf8" })
        .split("\n")
        .filter((line) => /^[hl]/.test(line) || line.includes(" link to ")),
    );
    report(check("npm tarballs contain no hardlinks or symlinks", linkEntries.length === 0, linkEntries.length === 0 ? "clean" : linkEntries.join("; ")));

    const installed = install(profile, ...specsOf(options.packed));
    report(check("npm install", installed.ok, installed.ok ? "done" : installed.why));
    if (!installed.ok) return;

    const folders = HOST_FOLDERS.filter((name) => existsSync(join(profile.home, name)));
    report(check("installing writes nothing into an agent app's folder", folders.length === 0, folders.join(", ") || "none [counted files]"));
    const version = versionIn(profile);
    report(check("mktg --version", version === wanted, `${version}, package.json says ${wanted}`));

    if (options.packed.platformPackageName && process.platform === "darwin" && process.arch === "arm64") {
      const studioBin = join(profile.root, "npm/lib/node_modules", options.packed.platformPackageName, "bin/studio");
      const studioVer = run(profile, studioBin, ["--version"]);
      const got = studioVer.stdout.trim();
      report(check("darwin-arm64 platform bin/studio wrapper", studioVer.ok && got === `mktg-studio ${wanted}`, got || studioVer.why));
    }

    const init = mktg(profile, "init", "--yes");
    const brand = ["voice-profile.md", "positioning.md", "audience.md", "learnings.md"].filter((file) => !existsSync(join(profile.work, "brand", file)));
    report(check("mktg init", init.ok && brand.length === 0, init.ok ? (brand.length ? `brand/ has no ${brand.join(", ")}` : "brand files written") : init.why));

    const doctor = mktg(profile, "doctor");
    const failures = doctorFailures(doctor);
    report(check("mktg doctor", list(answer(doctor).checks).length > 0 && failures.every((name) => name === "skills"), failures.length ? `failed: ${failures.join(", ")} (no agent app in this home)` : "nothing failed"));

    const accounts = answer(mktg(profile, "accounts"));
    report(check("mktg accounts", Array.isArray(accounts.accounts) && list(accounts.accounts).length === 0 && list(accounts.platforms).length > 0, `${list(accounts.accounts).length} connected, ${list(accounts.platforms).length} platforms offered`));

    for (const [name, metadata, ends, says] of [
      ["a post without a time is refused", {}, "exit 4", "Say when it goes out"],
      ["a post without an account waits for the one they connect", { publish_at: "now" }, "", "as the account they connect"],
    ] as const) {
      const dry = mktg(profile, "publish", "--adapter", "direct", "--dry-run", "--input", post(metadata));
      report(check(`publish --adapter direct --dry-run: ${name}`, dry.ok === !ends && dry.why.startsWith(ends) && dry.stdout.includes(says), dry.why.slice(0, 6) || "exit 0"));
    }
    const outbox = answer(mktg(profile, "outbox"));
    report(check("mktg outbox", Array.isArray(outbox.posts) && list(outbox.posts).length === 0, "empty"));
  });

const hashOf = (path: string): string => (existsSync(path) ? createHash("sha256").update(readFileSync(path)).digest("hex") : "gone");

const ANTIGRAVITY = ".gemini/config/plugins/marketing-cli";

/** What a person may have done to the copies the old version made. Returns each file and where it may be afterwards. */
const changeFiles = (profile: Profile): ReadonlyMap<string, readonly string[]> => {
  const at = (path: string): string => join(profile.home, path);
  const files = new Map<string, readonly string[]>();
  const edit = (path: string, ...movedTo: readonly string[]): void => {
    if (!existsSync(path)) throw new Error(`The old version did not write ${path}, so there is nothing to change.`);
    appendFileSync(path, "\nA line that the user wrote.\n");
    files.set(path, [path, ...movedTo]);
  };
  const add = (path: string): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "---\nname: mine\ndescription: The user's own file.\n---\n");
    files.set(path, [path]);
  };
  edit(at(".claude/skills/email-sequences/SKILL.md"));
  edit(at(".claude/agents/mktg-content-reviewer.md"));
  edit(at(".agents/skills/email-sequences/SKILL.md"));
  edit(join(profile.work, "brand/voice-profile.md"));
  add(at(".claude/skills/seo-audit/my-notes.md"));
  add(at(".claude/skills/mine/SKILL.md"));
  // Antigravity's own installer replaces this folder, so what was changed in it moves aside.
  for (const path of ["skills/email-sequences/SKILL.md", "agents/mktg-content-reviewer.md"]) edit(at(`${ANTIGRAVITY}/${path}`), at(`.gemini/marketing-cli-old/${path}`));
  return files;
};

export const upgrade = (options: Options & { readonly from: string }, report: Report): void => {
  const apps = [["claude", "claude"], ["codex", "codex"], ["agy", "antigravity"]] as const;
  const here = apps.filter(([program]) => Bun.which(program) !== null);
  for (const [program] of apps) if (!Bun.which(program)) report({ name: `the plugin in ${program}`, status: "not proven", detail: `${program} is not installed on this machine` });

  inHome("upgrade", ["bun", ...here.map(([program]) => program)], options, (profile) => {
    const wanted = versionOf(options.source.work);
    const old = install(profile, `marketing-cli@${options.from}`);
    const init = old.ok ? mktg(profile, "init", "--yes", "--host", "all") : old;
    const filled = init.ok ? mktg(profile, "update", "--host", "antigravity") : init; // Its init gives Antigravity the agents only.
    report(check(`marketing-cli@${options.from} installs and copies its skills`, filled.ok, filled.ok ? versionIn(profile) : filled.why));
    if (!filled.ok) return;

    const files = changeFiles(profile);
    const hashes = new Map([...files.keys()].map((path) => [path, hashOf(path)]));
    const changed = (): string[] => [...files].filter(([path, places]) => !places.some((place) => hashOf(place) === hashes.get(path))).map(([path]) => path.replace(`${profile.root}/`, ""));
    const survive = (when: string): void => {
      const lost = changed();
      report(check(`the ${files.size} files the user changed or added are the same ${when}`, lost.length === 0, lost.join(", ") || "same checksums"));
    };

    const over = install(profile, ...specsOf(options.packed));
    const version = versionIn(profile);
    report(check("npm install over it", over.ok && version === wanted, over.ok ? `${version}, package.json says ${wanted}` : over.why));
    if (!over.ok) return;
    survive("after npm install");

    const early = answer(mktg(profile, "cleanup"));
    const earlyItems = list(early.remove);
    const activeSkills = new Set(skillFolders(options.source.work));
    const nonRetired = earlyItems.filter((item) => item.why !== "retired" || activeSkills.has(String(item.name)));
    const userPaths = [...files.keys()];
    const touchesUser = earlyItems.filter((item) => {
      const p = String(item.path);
      return userPaths.some((u) => u === p || u.startsWith(`${p}/`));
    });
    const earlyStill = earlyItems.filter((item) => existsSync(String(item.path)));
    const earlyLost = changed();
    const earlyInUse = list(early.inUse);
    const earlyOk =
      Array.isArray(early.remove) &&
      nonRetired.length === 0 &&
      touchesUser.length === 0 &&
      earlyLost.length === 0 &&
      earlyStill.length === earlyItems.length &&
      earlyInUse.length > 0;
    const earlyDetail = earlyOk
      ? `${earlyItems.length} retired only, 0 active/duplicate, 0 user-modified, ${earlyInUse.length} active host folder(s) kept in use`
      : `non-retired=${nonRetired.length}, user-touched=${touchesUser.length}, user-lost=${earlyLost.length}, removed-early=${earlyItems.length - earlyStill.length}, inUse=${earlyInUse.length}`;
    report(check("cleanup before the plugin is there lists only retired skills", earlyOk, earlyDetail));

    const plugins = mktg(profile, "update", "--plugins");
    const added = list(answer(plugins).plugins);
    for (const [program, host] of here) {
      const one = added.find((p) => p.host === host);
      report(check(`update --plugins: ${program}`, one?.added === true, one?.added === true ? "added" : String(one?.problem ?? plugins.why ?? "not in the answer")));
    }
    survive("after update --plugins");

    const listed = answer(mktg(profile, "cleanup"));
    const paths = list(listed.remove).map((item) => String(item.path));
    const still = paths.filter((path) => existsSync(path));
    report(check("cleanup lists the old copies and removes nothing", paths.length > 0 && still.length === paths.length, `${paths.length} listed, ${still.length} still there`));

    const removed = answer(mktg(profile, "cleanup", "--confirm"));
    const left = paths.filter((path) => existsSync(path));
    report(check("cleanup --confirm removes exactly those", list(removed.removed).length === paths.length && left.length === 0, `${list(removed.removed).length} removed, ${left.length} left, ${list(removed.kept).length} kept`));
    survive("after cleanup");

    const again = answer(mktg(profile, "cleanup"));
    report(check("a second cleanup has nothing to do", Array.isArray(again.remove) && list(again.remove).length === 0, `${list(again.remove).length} listed`));
    const doctor = mktg(profile, "doctor");
    const failures = doctorFailures(doctor);
    report(check("mktg doctor", doctor.ok && list(answer(doctor).checks).length > 0 && failures.length === 0, failures.length ? `failed: ${failures.join(", ")}` : `nothing failed, ${skillFolders(options.source.work).length} skills in the package`));
  });
};
