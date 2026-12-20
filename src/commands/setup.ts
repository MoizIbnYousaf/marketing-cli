// mktg setup - Ambient context: install a SessionStart hook where supported
// (Claude Code) and report honest status for every other host (Codex,
// Antigravity, Cursor, OpenCode, Pi, Cline, Windsurf).
// Idempotent: re-running detects the existing entry and reports changed:false.
// Project-scoped by default (./.claude/settings.json); --global targets
// $HOME/.claude/settings.json. --dry-run shows what would be written.

import { ok, err, type CommandHandler, type CommandSchema } from "../types";
import { hasFlag } from "../core/args";
import { bold, dim, green, isTTY, yellow } from "../core/output";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { userHome } from "../core/user-home";
import { dirname, join } from "node:path";
import {
  parseHostFlag,
  resolveHostTargets,
  VALID_HOST_SELECTORS,
  type HostId,
  type HostSelector,
} from "../core/hosts";

export const HOOK_EVENT = "SessionStart";
export const HOOK_COMMAND = "mktg status --fields health,brandSummary,nextActions --json";
// Stable marker used to recognise (and upgrade) an entry we installed earlier.
const HOOK_MARKER = "mktg status";

export const schema: CommandSchema = {
  name: "setup",
  description:
    "Install a SessionStart hook that runs `mktg status` where supported (Claude Code) and report honest hook status for other hosts (--host claude|codex|antigravity|cursor|opencode|pi|cline|windsurf|auto|all)",
  flags: [
    { name: "--global", type: "boolean", required: false, default: false, description: "Write to global host config instead of project config" },
    { name: "--host", type: "string", required: false, default: "claude", description: "Target host: claude | codex | antigravity | cursor | opencode | pi | cline | windsurf | auto | all" },
  ],
  output: {
    "installed": "boolean - true only when at least one hook is present after this run",
    "changed": "boolean - true when this run wrote (or would write, with --dry-run) a hook file",
    "dryRun": "boolean - true when nothing was written",
    "scope": "'project' | 'global' - which config scope was targeted",
    "path": "string - primary config path targeted",
    "host": "string - requested host selector",
    "hostTargets": "string[] - resolved host ids",
    "results": "Array<{host, status, path, detail}> - per-host honest setup status",
    "hook": "{event, command} - the SessionStart hook entry",
    "settings": "object - resulting Claude settings.json content when Claude was targeted",
  },
  examples: [
    { args: "mktg setup --json", description: "Install the hook into ./.claude/settings.json (idempotent)" },
    { args: "mktg setup --dry-run --json", description: "Preview the settings.json that would be written" },
    { args: "mktg setup --global --json", description: "Install into ~/.claude/settings.json for every project" },
    { args: "mktg setup --host all --json", description: "Install where supported and report per-host hook support" },
  ],
  vocabulary: ["setup", "hook", "session", "ambient", "claude", "codex", "antigravity"],
};

type HookEntry = { readonly type: "command"; readonly command: string; readonly [k: string]: unknown };
type HookGroup = { readonly matcher?: string; readonly hooks: readonly HookEntry[]; readonly [k: string]: unknown };
type Settings = Record<string, unknown> & { hooks?: Record<string, unknown> };

export type HostSetupStatus = "installed" | "unchanged" | "unsupported-hook" | "would-install";

export type HostSetupResult = {
  readonly host: HostId;
  readonly status: HostSetupStatus;
  readonly path: string;
  readonly detail: string;
};

type SetupResult = {
  readonly installed: boolean;
  readonly changed: boolean;
  readonly dryRun: boolean;
  readonly scope: "project" | "global";
  readonly path: string;
  readonly host: HostSelector;
  readonly hostTargets: readonly HostId[];
  readonly results: readonly HostSetupResult[];
  readonly hook: { readonly event: string; readonly command: string };
  readonly settings: Settings;
};

export type HostTarget = HostSelector;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/** Resolve the target Claude settings.json. HOME is honoured so tests can redirect --global. */
export const resolveSettingsPath = (cwd: string, global: boolean): string =>
  global
    ? join(userHome(), ".claude", "settings.json")
    : join(cwd, ".claude", "settings.json");

const readSettings = (path: string): { ok: true; settings: Settings } | { ok: false; message: string } => {
  if (!existsSync(path)) return { ok: true, settings: {} };
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
    if (!isRecord(parsed)) return { ok: false, message: `${path} is not a JSON object` };
    return { ok: true, settings: parsed as Settings };
  } catch (e) {
    return { ok: false, message: `${path} is not valid JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
};

/** Pure merge: returns the new settings + whether anything changed. */
export const mergeSessionStartHook = (settings: Settings): { settings: Settings; changed: boolean } => {
  const hooks = isRecord(settings.hooks) ? { ...settings.hooks } : {};
  const existing = Array.isArray(hooks[HOOK_EVENT]) ? (hooks[HOOK_EVENT] as HookGroup[]) : [];
  let changed = false;
  let found = false;
  const groups: HookGroup[] = existing.map((group) => {
    if (!isRecord(group) || !Array.isArray(group.hooks)) return group;
    const entries = group.hooks.map((h) => {
      if (!isRecord(h) || typeof h.command !== "string" || !h.command.includes(HOOK_MARKER)) return h;
      found = true;
      if (h.command === HOOK_COMMAND) return h;
      changed = true; // older mktg hook variant - upgrade in place
      return { ...h, command: HOOK_COMMAND };
    });
    return { ...group, hooks: entries };
  });
  if (!found) {
    groups.push({ hooks: [{ type: "command", command: HOOK_COMMAND }] });
    changed = true;
  }
  return { settings: { ...settings, hooks: { ...hooks, [HOOK_EVENT]: groups } }, changed };
};

export const handler: CommandHandler<SetupResult> = async (args, flags) => {
  const host = parseHostFlag(args, "claude");
  if (!host) {
    return err(
      "INVALID_HOST",
      `Invalid --host value. Use one of: ${VALID_HOST_SELECTORS.join(", ")}.`,
      [
        "mktg setup --host claude --json",
        "mktg setup --host codex --json",
        "mktg setup --host antigravity --json",
        "mktg setup --host all --json",
      ],
      2,
    );
  }

  const global = hasFlag(args, "--global");
  const scope: "project" | "global" = global ? "global" : "project";
  const scopeDir = global ? userHome() : flags.cwd;
  const resolved = resolveHostTargets(host, { home: userHome() });
  const results: HostSetupResult[] = [];

  let primaryPath = resolved.hosts[0]?.hookConfigPath(scopeDir, global) ?? resolveSettingsPath(flags.cwd, global);
  let settings: Settings = {};
  let changed = false;
  let anyHookInstalled = false;

  for (const target of resolved.hosts) {
    const configPath = target.hookConfigPath(scopeDir, global);

    if (target.host === "claude") {
      primaryPath = configPath;
      const read = readSettings(configPath);
      if (!read.ok) {
        return err("SETTINGS_PARSE_ERROR", read.message, [
          `Fix or remove ${configPath} and re-run mktg setup`,
          "mktg setup --dry-run --json",
        ], 2);
      }
      const merged = mergeSessionStartHook(read.settings);
      settings = merged.settings;
      changed = merged.changed;

      if (changed && !flags.dryRun) {
        mkdirSync(dirname(configPath), { recursive: true });
        writeFileSync(configPath, `${JSON.stringify(settings, null, 2)}\n`);
      }

      const status: HostSetupStatus = flags.dryRun
        ? (changed ? "would-install" : "unchanged")
        : (changed ? "installed" : "unchanged");
      anyHookInstalled = true;
      results.push({
        host: target.host,
        status,
        path: configPath,
        detail:
          status === "would-install"
            ? `Would write ${HOOK_EVENT} hook to ${configPath}`
            : status === "installed"
              ? `Installed ${HOOK_EVENT} hook in ${configPath}`
              : `${HOOK_EVENT} hook already present in ${configPath}`,
      });
      continue;
    }

    // Non-Claude hosts: never report installed:true when nothing was written.
    const detail = target.hookNote
      ?? `${target.displayName} does not support Claude Code ${HOOK_EVENT} hooks. Run \`mktg update --host ${target.host}\` to sync skills/agents.`;
    results.push({
      host: target.host,
      status: "unsupported-hook",
      path: configPath,
      detail,
    });
  }

  const hostTargets = resolved.hosts.map((h) => h.host);
  const result: SetupResult = {
    installed: anyHookInstalled,
    changed,
    dryRun: flags.dryRun,
    scope,
    path: primaryPath,
    host,
    hostTargets,
    results,
    hook: { event: HOOK_EVENT, command: HOOK_COMMAND },
    settings,
  };

  const help = [
    HOOK_COMMAND,
    ...(global ? [] : ["mktg setup --global --json"]),
    ...(host === "claude" ? [] : [`mktg update --host ${host} --json`]),
    "mktg status --json",
  ];

  if (flags.json || !isTTY()) return ok(result, undefined, help);

  const verb = !anyHookInstalled
    ? "no hooks written"
    : flags.dryRun
      ? (changed ? "would install" : "already installed (no write needed)")
      : changed
        ? "installed"
        : "already installed";

  const lines = [
    bold(`mktg setup - ${HOOK_EVENT} hook ${verb}`),
    `  ${dim("scope")}    ${scope}`,
    `  ${dim("host")}     ${host}`,
    `  ${dim("command")}  ${HOOK_COMMAND}`,
    "",
  ];
  for (const r of results) {
    const marker = r.status === "installed" || r.status === "unchanged"
      ? green("✓")
      : yellow("!");
    lines.push(`  ${marker} ${r.host}: ${r.status} (${r.path})`);
    if (r.status === "unsupported-hook") {
      lines.push(`    ${dim(r.detail)}`);
    }
  }
  lines.push("");
  if (changed && !flags.dryRun) {
    lines.push(green("  Every new Claude Code session now starts with live mktg context."));
  } else if (!anyHookInstalled) {
    lines.push(dim("  No hook files were written."));
  } else {
    lines.push(dim("  Nothing written."));
  }
  return ok(result, lines.join("\n"), help);
};
