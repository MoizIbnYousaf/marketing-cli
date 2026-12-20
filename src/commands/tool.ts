import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ok, type CommandHandler, type CommandSchema } from "../types";
import { invalidArgs, notFound, validateResourceId } from "../core/errors";

type Entry = { name: string; file: string; env: string[]; description: string };
const cliDir = (): string => {
  const h = dirname(fileURLToPath(import.meta.url));
  for (const c of ["../../tools/clis", "../tools/clis"]) {
    const p = resolve(h, c);
    if (existsSync(join(p, "manifest.json"))) return p;
  }
  return resolve(process.cwd(), "tools/clis");
};

export const schema: CommandSchema = {
  name: "tool",
  description: "Run standalone MIT marketing CLIs",
  flags: [{ name: "--list", type: "boolean", required: false, description: "List tools" }],
  positional: { name: "name", description: "Tool name", required: false },
  output: { tools: "Array" },
  examples: [{ args: "mktg tool --list --json", description: "List CLIs" }],
  vocabulary: ["tool", "cli"],
};

export const handler: CommandHandler = async (args, flags) => {
  const dir = cliDir();
  const { tools } = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { tools: Entry[] };
  if (!args.length || args.includes("--list") || args[0] === "list")
    return ok({ tools: tools.map((t) => ({ name: t.name, description: t.description, requiredEnv: t.env, envStatus: Object.fromEntries(t.env.map((k) => [k, !!process.env[k]])) })) });
  const name = args[0]!;
  const id = validateResourceId(name, "tool");
  if (!id.ok) return invalidArgs(id.message);
  const e = tools.find((t) => t.name === name);
  if (!e) return notFound(`tool '${name}'`, ["mktg tool --list"]);
  const fwd = args.slice(1);
  if (flags.dryRun && !fwd.includes("--dry-run")) fwd.push("--dry-run");
  const p = spawnSync(process.execPath, [join(dir, e.file), ...fwd], { stdio: flags.json ? ["inherit", "pipe", "pipe"] : "inherit", env: process.env, encoding: "utf8" });
  if (p.status !== 0) return invalidArgs((p.stderr || p.stdout || `exit ${p.status}`).trim());
  if (flags.json) { try { return ok(JSON.parse(p.stdout || "{}")); } catch { return ok({ stdout: p.stdout }); } }
  return ok({ tool: name, exitCode: 0 });
};
