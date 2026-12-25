// One app, start to finish: install, update and uninstall in one clean home,
// then the npm package on top of the plugin in a second one.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { nothingCopied, noDocumentAsAgent, oneVersion, personasReachable, skillsOnce, smallEnough, type Check } from "./checks";
import { byFolder, describeOurs, mentions, ourFiles, ourNewFiles, sizeOf, snapshot, type Ours } from "./files";
import type { Host, Listing } from "./hosts/types";
import { createProfile, removeProfile, run, type Profile, type Result } from "./profile";
import { NEW_SKILL, publishNewer, skillFolders, versionOf, withdrawNewer, type PackedNpm, type Source } from "./source";

export type Report = (check: Check) => void;

/** What is installed. `canUpdate` tests local updates; `pack` builds the npm package when native binaries are available. */
export type Release = {
  readonly source: Source;
  readonly canUpdate: boolean;
  readonly pack: (() => PackedNpm) | null;
};

const step = (name: string, result: Result): Check => ({ name, status: result.ok ? "pass" : "fail", detail: result.ok ? "done" : result.why });

const inProfile = async (host: Host, source: Source, keep: boolean, work: (profile: Profile) => Promise<void>): Promise<void> => {
  const profile = createProfile(host.id, host.program ? [host.program] : []);
  if (source.gitconfig) writeFileSync(join(profile.home, ".gitconfig"), source.gitconfig);
  try {
    await work(profile);
  } finally {
    if (keep) console.log(`        kept: ${profile.root}`);
    else removeProfile(profile);
  }
};

const nothingLeft = (host: Host, profile: Profile, source: Source, before: Listing, now: Listing, ours: Ours, report: Report): void => {
  const known = new Set(before.skills);
  const listed = now.skills.filter((skill) => !known.has(skill));
  report({ name: "uninstall: nothing of ours is listed", status: listed.length + now.versions.length === 0 ? "pass" : "fail", detail: `${listed.length} skills, ${now.versions.length} versions [${host.evidence}]` });

  const left = ourFiles(snapshot(profile.home), ours).filter((path) => path !== ".gitconfig");
  const reasons = new Map(left.map((path) => [path, host.keeps(profile, path)]));
  const abandoned = left.filter((path) => reasons.get(path) === null);
  const settings = host.settings.filter((path) => existsSync(join(profile.home, path)) && readFileSync(join(profile.home, path), "utf8").includes(source.plugin));
  const problems = [...(abandoned.length ? [byFolder(abandoned)] : []), ...(settings.length ? [`still named in ${settings.join(", ")}`] : [])];
  report({ name: "uninstall: no files or settings left", status: problems.length === 0 ? "pass" : "fail", detail: `${problems.join("; ") || "none"} [counted files]` });

  const kept = left.filter((path) => reasons.get(path) !== null);
  if (kept.length) report({ name: "uninstall: kept by the app itself", status: "note", detail: `${byFolder(kept, 4)}: ${reasons.get(kept[0] ?? "")}` });
  const named = mentions(profile.home, source.plugin, new Set([...left, ...settings, ".gitconfig"]));
  if (named.length) report({ name: "uninstall: the app's own records name us", status: "note", detail: named.slice(0, 4).join(", ") });
};

const pluginAlone = (host: Host, release: Release, keep: boolean, report: Report): Promise<void> =>
  inProfile(host, release.source, keep, async (profile) => {
    const { source } = release;
    const before = await host.list(profile, source);
    const startSize = sizeOf(profile.home);
    const installed = host.install(profile, source);
    report(step(host.program ? "install with the app's own installer" : "copy into the local plugin folder", installed));
    if (!installed.ok) return;

    const expected = skillFolders(source.work);
    const now = await host.list(profile, source);
    report(skillsOnce("install: each skill is listed once", host, before, now, expected));
    report(noDocumentAsAgent(host, before, now));
    report(personasReachable(source, now.folder));
    report(smallEnough(now.folder, sizeOf(profile.home) - startSize));

    let ours = describeOurs([source.work], expected, source.plugin);
    if (release.canUpdate) {
      const next = publishNewer(source);
      report(step(`update to ${next.version}`, host.update(profile, source)));
      const updated = await host.list(profile, source);
      const wanted = skillFolders(source.work);
      report(oneVersion("update: one version is active", host, updated, next.version));
      report(skillsOnce(`update: ${NEW_SKILL} arrived and ${next.retired} left`, host, before, updated, wanted));
      ours = { contents: new Set([...ours.contents, ...describeOurs([source.work], [], source.plugin).contents]), skills: new Set([...expected, ...wanted]), plugin: source.plugin };
    }
    report(step("uninstall", host.uninstall(profile, source)));
    nothingLeft(host, profile, source, before, await host.list(profile, source), ours, report);
  });

const withNpmPackage = (host: Host, release: Release, packed: PackedNpm, keep: boolean, report: Report): Promise<void> =>
  inProfile(host, release.source, keep, async (profile) => {
    const { source } = release;
    const prefix = join(profile.root, "npm");
    const expected = skillFolders(source.work);
    const before = await host.list(profile, source);
    const installed = host.install(profile, source);
    if (!installed.ok) return report(step("npm package on top: install the plugin first", installed));
    const files = snapshot(profile.home);
    const npm = (...args: string[]): Result => run(profile, "npm", [...args, "--global", "--prefix", prefix, "--no-audit", "--no-fund"], 150);

    const installSpecs = packed.platform ? ["--offline", "--omit=optional", packed.platform, packed.root] : [packed.root];
    report(step("npm package on top: npm install", npm("install", ...installSpecs)));
    const ours = describeOurs([source.work, join(prefix, "lib/node_modules", source.plugin)], expected, source.plugin);
    report(nothingCopied("npm install copies nothing into the home", ourNewFiles(files, snapshot(profile.home), ours)));
    report(skillsOnce("npm install: each skill is still listed once", host, before, await host.list(profile, source), expected));

    const afterInstall = snapshot(profile.home);
    const synced = run(profile, "mktg", ["update", "--json"], 150);
    report(step("npm package on top: mktg update", synced));
    report(nothingCopied("mktg update copies nothing more", ourNewFiles(afterInstall, snapshot(profile.home), ours)));
    const updated = await host.list(profile, source);
    report(skillsOnce("mktg update: each skill is still listed once", host, before, updated, expected));
    report(oneVersion("mktg update: one version is active", host, updated, versionOf(source.work)));

    const uninstallSpecs = packed.platformPackageName ? [source.plugin, packed.platformPackageName] : [source.plugin];
    report(step("uninstall the npm package and the plugin", [npm("uninstall", ...uninstallSpecs), host.uninstall(profile, source)].find((result) => !result.ok) ?? installed));
    nothingLeft(host, profile, source, before, await host.list(profile, source), ours, report);
  });

/** A package that does not build is one failed check. It must not hide what the plugin itself does. */
const packed = (pack: () => PackedNpm, report: Report): PackedNpm | null => {
  try {
    return pack();
  } catch (error) {
    const said = error instanceof Error ? error.message.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("Command failed")) : [String(error)];
    report({ name: "npm package on top: build and pack it", status: "fail", detail: said.slice(0, 4).join(" ").slice(0, 400) });
    return null;
  }
};

export const verifyHost = async (host: Host, release: Release, keep: boolean, report: Report): Promise<void> => {
  await pluginAlone(host, release, keep, report);
  if (release.pack) {
    withdrawNewer(release.source);
    const pkg = packed(release.pack, report);
    if (pkg) await withNpmPackage(host, release, pkg, keep, report);
  } else if (release.canUpdate) {
    report({ name: "npm package on top", status: "not proven", detail: "skipped (--plugin-only or no built native mktg binary)" });
  }
  for (const what of host.notProven) report({ name: what.split(":")[0] ?? what, status: "not proven", detail: what.split(":").slice(1).join(":").trim() });
};
