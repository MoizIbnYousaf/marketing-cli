#!/bin/sh
# Safe, symlink-aware installer and verifier for Marketing Studio Rex blocks.
# Never modifies ~/.config/rex/init.lua (especially when symlinked by dotfiles).
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CONFIG_DIR="${MKTG_REX_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/rex}"
BIN_DIR="${MKTG_INSTALL_DIR:-$HOME/.local/bin}"
DRY_RUN=0
CHECK_ONLY=0
COPY_MODE=0

usage() {
  cat <<'EOF'
Usage: rex/setup-rex.sh [options]

Install Marketing Studio custom blocks for Rex (macOS and Linux) without
mutating ~/.config/rex/init.lua.

Options:
  --config-dir DIR   Rex config directory (default: ~/.config/rex)
  --bin-dir DIR      Helper binary directory (default: ~/.local/bin)
  --copy             Copy files instead of symlinking
  --dry-run          Print actions without writing anything
  --check            Run non-mutating rex config check on rex/mktg.lua only
  -h, --help         Show this help
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --config-dir) CONFIG_DIR="$2"; shift 2 ;;
    --bin-dir) BIN_DIR="$2"; shift 2 ;;
    --copy) COPY_MODE=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --check) CHECK_ONLY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

# The default path uses the same preflight, validation and rollback as
# mktg setup-rex. Keep --copy and source-only installs available.
CLI="$SCRIPT_DIR/../blood/bin/mktg"
if [ "$COPY_MODE" = 0 ] && [ "$CHECK_ONLY" = 0 ] && [ -x "$CLI" ]; then
  set -- setup-rex
  if [ "$DRY_RUN" = 1 ]; then set -- "$@" --dry-run; fi
  export MKTG_REX_CONFIG_DIR="$CONFIG_DIR" MKTG_INSTALL_DIR="$BIN_DIR"
  export MKTG_CLI_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
  exec "$CLI" "$@"
fi

# No destination may be replaced, including a dangling symlink. Check
# the source module without copying or executing the user's init.lua.
exec node --input-type=module - "$SCRIPT_DIR" "$CONFIG_DIR" "$BIN_DIR" "$COPY_MODE" "$DRY_RUN" "$CHECK_ONLY" <<'NODE'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync,
         readlinkSync, statSync, symlinkSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const [src, config, bin, copy, dry, checkOnly] = process.argv.slice(2);
const home = process.env.HOME || "";
const file = (path) => lstatSync(path, { throwIfNoEntry: false });
const isOwnLua = (name) => name === "mktg.lua" || name === "mktg_radar.lua";
const isFile = (path) => {
  try { return statSync(path).isFile(); } catch { return false; }
};
const readTextOrNull = (path) => {
  try { return readFileSync(path, "utf8"); } catch { return null; }
};

function longBracketEnd(s, at) {
  if (s[at] !== "[") return -1;
  let j = at + 1;
  let eq = 0;
  while (j < s.length && s[j] === "=") { eq++; j++; }
  if (s[j] !== "[") return -1;
  const close = "]" + "=".repeat(eq) + "]";
  const idx = s.indexOf(close, j + 1);
  return idx === -1 ? s.length : idx + close.length;
}

function stripLuaComments(srcText) {
  let out = "";
  for (let i = 0; i < srcText.length; ) {
    const ch = srcText[i];
    if (ch === '"' || ch === "'") {
      out += ch;
      i++;
      while (i < srcText.length) {
        const c = srcText[i];
        out += c;
        if (c === "\\" && i + 1 < srcText.length) { out += srcText[i + 1]; i += 2; continue; }
        i++;
        if (c === ch) break;
      }
      continue;
    }
    if (ch === "-" && srcText[i + 1] === "-") {
      const end = longBracketEnd(srcText, i + 2);
      if (end !== -1) { out += " "; i = end; continue; }
      const nl = srcText.indexOf("\n", i + 2);
      if (nl === -1) break;
      out += "\n";
      i = nl + 1;
      continue;
    }
    if (ch === "[") {
      const end = longBracketEnd(srcText, i);
      if (end !== -1) { out += srcText.slice(i, end); i = end; continue; }
    }
    out += ch;
    i++;
  }
  return out;
}

function extractBraces(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; ) {
    const ch = s[i];
    if (ch === '"' || ch === "'") {
      i++;
      while (i < s.length) {
        if (s[i] === "\\") { i += 2; continue; }
        if (s[i++] === ch) break;
      }
      continue;
    }
    if (ch === "[") {
      const end = longBracketEnd(s, i);
      if (end !== -1) { i = end; continue; }
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return [s.slice(open + 1, i), i + 1];
    }
    i++;
  }
  return null;
}

function tableStringField(body, key) {
  let depth = 0;
  for (let i = 0; i < body.length; ) {
    const ch = body[i];
    if (ch === '"' || ch === "'") {
      i++;
      while (i < body.length) {
        if (body[i] === "\\") { i += 2; continue; }
        if (body[i++] === ch) break;
      }
      continue;
    }
    if (ch === "{") { depth++; i++; continue; }
    if (ch === "}") { if (depth > 0) depth--; i++; continue; }
    if (depth === 0 && (i === 0 || !/\w/.test(body[i - 1]))) {
      const m = new RegExp(`^${key}\\s*=(?!=)\\s*(["'])([^"']+)\\1`).exec(body.slice(i));
      if (m) return m[2];
    }
    i++;
  }
  return null;
}

function inspectLuaSource(clean, name) {
  for (const [kind, wanted] of [["plugin", "com.moiz.mktg"], ["block_type", "com.moiz.mktg.radar"]]) {
    const re = new RegExp(`\\brex\\s*\\.\\s*${kind}\\s*\\(?\\s*\\{`, "g");
    let m;
    while ((m = re.exec(clean)) !== null) {
      const brace = extractBraces(clean, m.index + m[0].length - 1);
      if (!brace) break;
      const [body, next] = brace;
      if (tableStringField(body, "name") === wanted) {
        return { file: name, module: kind === "plugin" ? tableStringField(body, "module") : null };
      }
      re.lastIndex = next;
    }
  }
  return null;
}

function extractRequires(clean) {
  const mods = [];
  for (const re of [/\brequire\s*\(?\s*(["'])([^"']+)\1/g, /\bpcall\s*\(\s*require\s*,\s*(["'])([^"']+)\1/g]) {
    let m;
    while ((m = re.exec(clean)) !== null) mods.push(m[2]);
  }
  return mods;
}

function extractDofiles(clean) {
  const paths = [];
  const re = /\bdofile\s*\(?\s*(["'])([^"']+)\1/g;
  let m;
  while ((m = re.exec(clean)) !== null) paths.push(m[2]);
  return paths;
}

function resolveLuaModule(mod, dirs) {
  const rel = mod.replaceAll(".", "/");
  for (const dir of dirs) {
    for (const candidate of [join(dir, `${rel}.lua`), join(dir, rel, "init.lua")]) {
      if (isFile(candidate)) return candidate;
    }
  }
  return null;
}

function expandDofile(raw, baseDir) {
  if (raw === "~") return home;
  if (raw.startsWith("~/")) return join(home, raw.slice(2));
  return raw.startsWith("/") ? raw : resolve(baseDir, raw);
}

function findActiveOwner(cleanInit, searchDirs) {
  let fallback = null;
  const direct = inspectLuaSource(cleanInit, "init.lua");
  if (direct) {
    if (direct.module) return direct;
    fallback = direct;
  }
  const visited = new Set();
  const queue = [];
  const enqueue = (p, depth) => {
    if (p && !isOwnLua(basename(p)) && isFile(p)) queue.push({ path: resolve(p), depth });
  };
  for (const mod of extractRequires(cleanInit)) {
    if (mod !== "mktg" && mod !== "mktg_radar") enqueue(resolveLuaModule(mod, searchDirs), 1);
  }
  for (const raw of extractDofiles(cleanInit)) enqueue(expandDofile(raw, searchDirs[0]), 1);
  while (queue.length) {
    const { path: cur, depth } = queue.shift();
    if (visited.has(cur)) continue;
    visited.add(cur);
    const text = readTextOrNull(cur);
    if (text === null) continue;
    const clean = stripLuaComments(text);
    const found = inspectLuaSource(clean, basename(cur));
    if (found) {
      if (found.module) return found;
      if (!fallback) fallback = found;
    }
    if (depth >= 4) continue;
    const localDirs = [dirname(cur), ...searchDirs.filter(d => d !== dirname(cur))];
    for (const mod of extractRequires(clean)) {
      if (mod !== "mktg" && mod !== "mktg_radar") enqueue(resolveLuaModule(mod, localDirs), depth + 1);
    }
    for (const raw of extractDofiles(clean)) enqueue(expandDofile(raw, dirname(cur)), depth + 1);
  }
  return fallback;
}

function findDirOwner(configDir) {
  if (!existsSync(configDir)) return null;
  let fallback = null;
  for (const name of readdirSync(configDir).sort()) {
    if (!name.endsWith(".lua") || name === "init.lua" || isOwnLua(name)) continue;
    const text = readTextOrNull(join(configDir, name));
    if (text === null) continue;
    const found = inspectLuaSource(stripLuaComments(text), name);
    if (found) {
      if (found.module) return found;
      if (!fallback) fallback = found;
    }
  }
  return fallback;
}

function check(path, module) {
  const result = spawnSync(process.env.MKTG_REX_BIN || "rex",
    ["config", "check", path, "--json"], { encoding: "utf8", timeout: 8000 });
  let report;
  try { report = JSON.parse(result.stdout); } catch { /* Fail with a safe message below. */ }
  const plugins = report?.plugins?.filter(p => p.name === "com.moiz.mktg" && p.enabled);
  const pluginOk = (p, wanted) => p.module === wanted
    || (wanted === "mktg_radar" && typeof p.program === "string" && p.program.length > 0);
  const pluginBad = plugins && (module !== null
    ? (plugins.length !== 1 || !pluginOk(plugins[0], module))
    : plugins.length > 1);
  if (result.status !== 0 || !report?.exists || !Array.isArray(report.diagnostics) || report.diagnostics.length || pluginBad) {
    throw Error("Rex could not validate " + path + " without warnings. Run rex config check.");
  }
}

const made = [];
try {
  const source = join(src, "mktg.lua");
  if (checkOnly === "1") {
    check(source, "mktg_radar");
    console.log("rex config check passed.");
    process.exit(0);
  }
  const links = ["mktg.lua", "mktg_radar.lua", "mktg-radar", "mktg-radar-open"].map(name => {
    const from = join(src, name);
    const path = resolve(name.endsWith(".lua") ? config : bin, name);
    if (!file(from)?.isFile()) throw Error("Missing " + from);
    const st = file(path);
    const same = st && (copy === "1" ?
      st.isFile() && readFileSync(path).equals(readFileSync(from)) :
      st.isSymbolicLink() && readlinkSync(path) === from);
    return { from, path, status: !st ? "new" : same ? "unchanged" : "conflict" };
  });
  for (const link of links) console.log(link.status, link.path);
  if (links.some(item => item.status === "conflict")) throw Error("Destinations in use. No changes.");
  check(source, "mktg_radar");
  const init = join(config, "init.lua");
  const initSt = file(init);
  const contents = initSt ? (readTextOrNull(init) || "") : "";
  const cleanInit = stripLuaComments(contents);
  const loaded = extractRequires(cleanInit).includes("mktg");
  const searchDirs = [config];
  if (initSt?.isSymbolicLink()) {
    try {
      const target = resolve(config, readlinkSync(init));
      const parent = dirname(target);
      if (!searchDirs.includes(parent)) searchDirs.push(parent);
    } catch { /* Keep config dir only if symlink target cannot be resolved. */ }
  }
  const activeOwner = findActiveOwner(cleanInit, searchDirs);
  const dirOwner = findDirOwner(config);
  const existingOwner = activeOwner || (!loaded ? dirOwner : null);
  const expectedInitModule = activeOwner ? activeOwner.module : (loaded ? "mktg_radar" : null);
  if (dry !== "1") {
    for (const { from, path, status } of links) {
      if (status !== "new") continue;
      mkdirSync(dirname(path), { recursive: true });
      if (copy === "1") copyFileSync(from, path, constants.COPYFILE_EXCL);
      else symlinkSync(from, path);
      made.push([path, file(path)]);
    }
    if (activeOwner || loaded) check(init, expectedInitModule);
  }
  console.log("Left " + init + " untouched.");
  if (existingOwner) console.log(`An existing Rex config (${existingOwner.file}) already owns the radar. Keep its existing registration.`);
  else if (!loaded) console.log('Add this line to your Rex config: require("mktg")');
} catch (error) {
  for (const [path, st] of made.reverse()) {
    const current = file(path);
    if (current && current.ino === st.ino && current.dev === st.dev) unlinkSync(path);
  }
  console.error(error.message);
  process.exitCode = 2;
}
NODE
