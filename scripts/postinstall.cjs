#!/usr/bin/env node
// Runs after `npm i -g marketing-cli`. It writes nothing: each agent app gets
// the skills from the marketing-cli plugin, through its own installer. This
// only names the apps it finds and the command that adds the plugin.

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const OPTIONAL = [{ pkg: "@higgsfield/cli", purpose: "AI image + video generation (powers the higgsfield-generate skill)" }];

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

const describeApps = (home) => {
  const { hosts } = require("../data/hosts.json");
  const has = (rel) => fs.existsSync(path.join(home, rel));
  const found = hosts.filter((host) => host.detect.some(has));

  log("the skills come from the marketing-cli plugin in your agent app, so nothing was copied.");
  if (found.length === 0 || found.length > 2) {
    const names = found.map((host) => host.name).join(", ");
    log(names ? `found ${names}. To add the plugin to them, run: mktg update --plugins` : "run `mktg update` to see the command your app needs.");
  } else {
    for (const host of found) log(`for ${host.name}, run: ${host.install.join(" && ")}`);
  }

  const copied = found.filter((host) => host.route === "plugin" && has(path.join(host.copies, "cmo")));
  if (copied.length > 0) {
    log(`${copied.map((host) => host.name).join(", ")} still has skills that an older version copied, and they keep working. Add the plugin first (\`mktg update --plugins\`), then run \`mktg cleanup\`.`);
  }
};

const offerOptional = () => {
  for (const { pkg, purpose } of OPTIONAL) {
    if (process.env.MKTG_INSTALL_OPTIONAL_DEPS !== "1") {
      log(`optional: \`npm i -g ${pkg}\` - ${purpose}.`);
      continue;
    }
    try {
      execFileSync("npm", ["i", "-g", pkg], { stdio: "ignore", timeout: 120_000 });
      log(`installed ${pkg} - ${purpose}.`);
    } catch {
      log(`could not install ${pkg}. Run \`npm i -g ${pkg}\` yourself.`);
    }
  }
};

if (isGlobalInstall) {
  try {
    describeApps(findHome());
    offerOptional();
  } catch (error) {
    // An install must never fail because of this message.
    log(`run \`mktg update\` to see how to add the skills (${error instanceof Error ? error.message : String(error)}).`);
  }
}
