// mktg lint: Deterministic zero-LLM structural copy lint
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ok, err, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, notFound, parseJsonInput, rejectControlChars, sandboxPath } from "../core/errors";

import { lintText, loadClaimsBlacklist, type LintIssue } from "../core/copy-lint";
import { loadGrowth } from "../core/growth/store";
import { checkCampaign, campaignSchema } from "../core/campaign-lint";
export { lintText, loadClaimsBlacklist, type LintIssue } from "../core/copy-lint";

export const schema: CommandSchema = {
  name: "lint",
  description: "Deterministic zero-LLM structural lint for marketing copy, briefs, emails, and ads",
  flags: [
    {
      name: "--strict",
      type: "boolean",
      required: false,
      description: "Treat unresolved markers and warnings as failing exit code",
    },
    {
      name: "--status",
      type: "string",
      required: false,
      description: "Optional document status (e.g. final) for draft-prefix checks",
    },
  ],
  positional: { name: "subcommand", description: "copy | campaign", required: true },
  subcommands: [
    campaignSchema,
    {
      name: "copy",
      description:
        "Lint one or more files (or --input JSON). Errors: em dashes, claims blacklist, and customer counts or results with no source on the line. Warnings: unresolved markers, other unattributed numbers (a plain price is fine), empty words, duplicates, and meta-commentary leaks",
      flags: [
        {
          name: "--strict",
          type: "boolean",
          required: false,
          description: "Fail on warnings and unresolved markers",
        },
        { name: "--status", type: "string", required: false, description: "Document status override (e.g. final)" },
      ],
      output: {
        ok: "boolean",
        errorCount: "number",
        warningCount: "number",
        issues: "Array<{file, line, rule, severity, message, snippet}>",
        "issues.*.rule":
          "'em-dash' | 'claims-blacklist' | 'unsupported-claim' | 'unresolved-markers' | 'unattributed-numeric-claims' | 'empty-words' | 'draft-prefix-integrity' | 'near-duplicate-sentences' | 'meta-commentary-leak'",
      },
      examples: [{ args: "mktg lint copy draft.md --strict --json", description: "Lint copy strictly" }],
    },
  ],
  output: {
    ok: "boolean",
    errorCount: "number",
    warningCount: "number",
    issues: "Array<{file, line, rule, severity, message, snippet}>",
  },
  examples: [{ args: "mktg lint copy brand/positioning.md --json", description: "Run copy lint" }],
  vocabulary: [
    "lint",
    "copy lint",
    "campaign review",
    "em dash",
    "claims blacklist",
    "anti-slop",
    "unresolved markers",
  ],
};

export const handler: CommandHandler = async (
  args: readonly string[],
  flags: GlobalFlags,
): Promise<CommandResult> => {
  let strict = false;
  let statusOverride: string | undefined;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--strict") {
      strict = true;
      continue;
    }
    if (a === "--status" && args[i + 1]) {
      statusOverride = args[++i];
      continue;
    }
    if (a.startsWith("--status=")) {
      statusOverride = a.slice(9);
      continue;
    }
    if (!a.startsWith("--")) positional.push(a);
  }

  const sub = positional[0];
  if (sub === "campaign") {
    if (statusOverride !== undefined) return invalidArgs("Set status on each campaign entry.");
    return checkCampaign(positional.slice(1), flags, strict);
  }
  if (sub !== "copy") {
    return invalidArgs("Usage: mktg lint <copy|campaign> <file...> [--strict] [--input <json>] [--json]");
  }

  const growth = await loadGrowth(flags.cwd);
  // What the owner ruled out in `mktg grow` holds for every piece of copy.
  const claims = [...(await loadClaimsBlacklist(flags.cwd)), ...(growth.ok ? growth.value.business?.neverSay ?? [] : [])];
  const allIssues: LintIssue[] = [];
  const filesChecked: string[] = [];

  if (flags.jsonInput) {
    const parsed = parseJsonInput<{ text: string; file?: string; status?: string }>(flags.jsonInput);
    if (!parsed.ok) return invalidArgs(`Invalid --input JSON: ${parsed.message}`);
    if (typeof parsed.data.text !== "string") return invalidArgs("--input JSON must contain string field 'text'");
    const cc = rejectControlChars(parsed.data.text, "text");
    if (!cc.ok) return invalidArgs(cc.message);
    const label = parsed.data.file ?? "<input>";
    filesChecked.push(label);
    allIssues.push(
      ...lintText(label, parsed.data.text, claims, { strict, status: parsed.data.status ?? statusOverride }),
    );
  } else {
    const targets = positional.slice(1);
    if (targets.length === 0) {
      return invalidArgs("Missing file path(s) for 'mktg lint copy'", [
        "Usage: mktg lint copy <file...> [--strict] [--json]",
      ]);
    }
    for (const target of targets) {
      const cc = rejectControlChars(target, "file");
      if (!cc.ok) return invalidArgs(cc.message);
      let fullPath: string;
      if (target.startsWith("/")) {
        fullPath = resolve(target);
      } else {
        const check = sandboxPath(flags.cwd, target);
        if (!check.ok) return invalidArgs(`Invalid path '${target}': ${check.message}`);
        fullPath = check.path;
      }
      if (!(await Bun.file(fullPath).exists())) return notFound(`file: ${target}`);
      const content = await readFile(fullPath, "utf8");
      filesChecked.push(target);
      allIssues.push(...lintText(target, content, claims, { strict, status: statusOverride }));
    }
  }

  const errorCount = allIssues.filter((i) => i.severity === "error").length;
  const warningCount = allIssues.filter((i) => i.severity === "warn").length;
  const failed = errorCount > 0 || (strict && warningCount > 0);
  const payload = {
    ok: !failed,
    filesChecked,
    claimsChecked: claims.length,
    errorCount,
    warningCount,
    issues: allIssues,
  };

  if (failed) {
    return err(
      "LINT_FAILED",
      `Copy lint failed with ${errorCount} error(s) and ${warningCount} warning(s)`,
      allIssues.slice(0, 5).map((i) => `${i.file}:${i.line} [${i.rule}] ${i.message}`),
      1,
    );
  }
  return ok(payload);
};
