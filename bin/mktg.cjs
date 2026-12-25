#!/usr/bin/env node
"use strict";

// Thin zero-dependency launcher for the native Blood `mktg` binary.
// Resolves the matching per-platform npm package first (@moizibnyousaf/marketing-cli-<target>),
// then falls back to a locally built blood/bin/mktg binary.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const PLATFORM_PACKAGES = {
  "darwin-arm64": "@moizibnyousaf/marketing-cli-darwin-arm64",
  "linux-x64": "@moizibnyousaf/marketing-cli-linux-x64",
  "linux-arm64": "@moizibnyousaf/marketing-cli-linux-arm64",
};

const RELEASES_URL = "https://github.com/MoizIbnYousaf/marketing-cli/releases";
const TARGET_KEY = `${process.platform}-${process.arch}`;
const PKG_ROOT = path.resolve(__dirname, "..");

function isExecutableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveBinary() {
  const platformPkg = PLATFORM_PACKAGES[TARGET_KEY];
  if (platformPkg) {
    try {
      const candidate = require.resolve(`${platformPkg}/bin/mktg`);
      if (isExecutableFile(candidate)) {
        return { binaryPath: candidate, fromPlatformPackage: true, platformPkg };
      }
    } catch {
      // Optional platform package is not installed; fall back to local build.
    }
  }

  const localBin = path.join(PKG_ROOT, "blood", "bin", "mktg");
  if (isExecutableFile(localBin)) {
    return { binaryPath: localBin, fromPlatformPackage: false, platformPkg };
  }

  return { binaryPath: null, localExists: fs.existsSync(localBin), localBin, platformPkg };
}

function printGuidance() {
  console.error(`mktg: see docs/PACKAGING.md or download a release archive from ${RELEASES_URL}`);
  console.error("mktg: or build from source with `./blood/check.sh` (on Linux: `./scripts/install-linux.sh`).");
}

const resolved = resolveBinary();

if (!resolved.binaryPath) {
  if (resolved.localExists) {
    console.error(`mktg: found ${resolved.localBin}, but it is not executable (run \`chmod +x "${resolved.localBin}"\`).`);
  } else if (resolved.platformPkg) {
    console.error(
      `mktg: no native binary found for ${TARGET_KEY} (checked ${resolved.platformPkg} and ${resolved.localBin}).`,
    );
  } else {
    console.error(
      `mktg: unsupported platform ${TARGET_KEY} (prebuilt binaries target darwin-arm64, linux-x64, and linux-arm64).`,
    );
  }
  printGuidance();
  process.exit(1);
}

const env =
  resolved.fromPlatformPackage &&
  !process.env.MKTG_CLI_ROOT &&
  fs.existsSync(path.join(PKG_ROOT, "skills-manifest.json"))
    ? { ...process.env, MKTG_CLI_ROOT: PKG_ROOT }
    : process.env;

const result = spawnSync(resolved.binaryPath, process.argv.slice(2), {
  stdio: "inherit",
  env,
});

if (result.error) {
  if (result.error.code === "ENOEXEC") {
    console.error(
      `mktg: cannot execute ${resolved.binaryPath} on ${TARGET_KEY} (OS/architecture mismatch: binary was built for a different platform or CPU).`,
    );
  } else {
    console.error(`mktg: failed to execute ${resolved.binaryPath}: ${result.error.message}`);
  }
  printGuidance();
  process.exit(1);
}

if (result.signal) {
  try {
    process.kill(process.pid, result.signal);
  } catch {
    // Fall through if the signal cannot be re-raised cleanly.
  }
  process.exit(128);
}

process.exit(result.status ?? 1);
