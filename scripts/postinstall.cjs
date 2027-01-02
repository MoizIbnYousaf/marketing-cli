#!/usr/bin/env node
// Runs after `npm i -g marketing-cli`. It writes nothing: each agent app gets
// the skills from the marketing-cli plugin, through its own installer. This
// probes the native launcher first so it only recommends `mktg update --plugins`
// when `mktg` actually runs on this host OS/architecture.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RELEASES_URL = "https://github.com/MoizIbnYousaf/marketing-cli/releases";

const log = (message) => {
  if (process.env.MKTG_POSTINSTALL_QUIET !== "1") console.error(`mktg: ${message}`);
};

const isGlobalInstall =
  ["true", "1"].includes(process.env.npm_config_global ?? "") || process.env.MKTG_POSTINSTALL_FORCE === "1";

/** Under `sudo npm i -g`, look in the home of the person who ran it. */
const findHome = () => {
  const user = process.env.SUDO_USER;
  const guess = user && path.join(process.platform === "darwin" ? "/Users" : "/home", user);
  return guess && fs.existsSync(guess) ? guess : process.env.HOME || os.homedir();
};

const probeBinary = () => {
  const launcher = path.resolve(__dirname, "..", "bin", "mktg.cjs");
  if (!fs.existsSync(launcher)) return { ok: false, detail: "bin/mktg.cjs is missing" };
  const result = spawnSync(process.execPath, [launcher, "--version"], {
    stdio: "pipe",
    encoding: "utf8",
    timeout: 15_000,
  });
  if (result.error) return { ok: false, detail: result.error.message };
  if (result.status !== 0) {
    const ours = (result.stderr || "").split(/\r?\n/).filter((line) => line.startsWith("mktg: "));
    if (ours.length > 0) return { ok: false, ours };
    const firstLine = `${result.stderr || ""}\n${result.stdout || ""}`
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean)
      ?.replace(/^mktg:\s*/, "");
    return { ok: false, detail: firstLine || `exit ${result.status}` };
  }
  return { ok: true, detail: (result.stdout || "").trim() };
};

const describeMissingBinary = ({ detail, ours }) => {
  // The launcher said why and what to do.
  if (ours) {
    for (const line of ours) log(line.slice("mktg: ".length));
    log("once `mktg --version` succeeds, run `mktg update --plugins` to connect your agent apps.");
    return;
  }
  const target = `${process.platform}-${process.arch}`;
  log(`native mktg binary is not ready for ${target} (${detail}).`);
  log(`install directly with \`curl -fsSL https://www.marketing-cli.com/install.sh | sh\` or download an archive from ${RELEASES_URL}.`);
  log("once `mktg --version` succeeds, run `mktg update --plugins` to connect your agent apps.");
};

const describeNextStep = (home) => {
  log('Next: run `mktg update --plugins`, restart your agent app, then say: "Set up marketing for my-site.com"');

  const { hosts } = require("../data/hosts.json");
  const has = (rel) => fs.existsSync(path.join(home, rel));
  // The copies in ~/.grok/skills are the ones of a Grok Bot, and they stay.
  const copied = hosts.filter((host) => host.route === "plugin" && host.id !== "grok" && host.detect.some(has) && has(path.join(host.copies, "cmo")));
  if (copied.length > 0) {
    log(`older copied skills found in ${copied.map((host) => host.name).join(", ")}; after \`mktg update --plugins\`, run \`mktg cleanup\`.`);
  }
};

if (isGlobalInstall) {
  try {
    const probe = probeBinary();
    if (probe.ok) {
      describeNextStep(findHome());
    } else {
      describeMissingBinary(probe);
    }
  } catch (error) {
    // An install must never fail because of this message.
    log(`Next: run \`mktg update --plugins\` (${error instanceof Error ? error.message : String(error)}).`);
  }
}
