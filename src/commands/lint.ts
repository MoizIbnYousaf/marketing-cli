// mktg lint: Deterministic zero-LLM structural copy lint
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { ok, err, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, notFound, parseJsonInput, rejectControlChars, sandboxPath } from "../core/errors";

export type LintIssue = {
  readonly file: string;
  readonly line: number;
  readonly rule:
    | "em-dash"
    | "unresolved-markers"
    | "claims-blacklist"
    | "unattributed-numeric-claims"
    | "draft-prefix-integrity"
    | "near-duplicate-sentences"
    | "meta-commentary-leak";
  readonly severity: "error" | "warn";
  readonly message: string;
  readonly snippet: string;
};

export const schema: CommandSchema = {
  name: "lint",
  description: "Deterministic zero-LLM structural lint for marketing copy, briefs, emails, and ads",
  flags: [
    { name: "--strict", type: "boolean", required: false, description: "Treat unresolved markers and warnings as failing exit code" },
    { name: "--status", type: "string", required: false, description: "Optional document status (e.g. final) for draft-prefix checks" },
  ],
  positional: { name: "subcommand", description: "copy", required: true },
  subcommands: [
    {
      name: "copy",
      description: "Lint one or more files (or --input JSON) for em dashes, unresolved markers, claims blacklist, unattributed numerics, duplicates, and meta-commentary leaks",
      flags: [
        { name: "--strict", type: "boolean", required: false, description: "Fail on warnings and unresolved markers" },
        { name: "--status", type: "string", required: false, description: "Document status override (e.g. final)" },
      ],
      output: {
        ok: "boolean",
        errorCount: "number",
        warningCount: "number",
        issues: "Array<{file, line, rule, severity, message, snippet}>",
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
  vocabulary: ["lint", "copy lint", "em dash", "claims blacklist", "anti-slop", "unresolved markers"],
};

const UNRESOLVED_RE = /\[(?:TO FILL OUT|NEED[^\]]*)\]|\{\{[^}]+\}\}|\b(?:TBD|TODO)\b/g;
const NUMERIC_CLAIM_RE = /\b\d+(?:\.\d+)?%|\$\d[\d,.]*(?:\s*(?:k|m|b|million|billion))?\b|\b\d+(?:\.\d+)?x\b/i;
const ATTRIBUTION_RE = /\[(?:Documented|Observed|Inferred|Calculated|Modeled|Reported|E-\d+|TO FILL OUT)\]|https?:\/\/|\S+\.(?:md|json|csv|pdf)\b|\bE-\d{3,}\b/i;
const META_COMMENTARY_RE = /\b(?:as requested in the prompt|i could not find|based on the brand guidelines provided|as an ai(?: language model)?|here is (?:your|the) revised draft|per your prompt instructions)\b/i;

const tokenize = (s: string): Set<string> =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );

const jaccard = (a: Set<string>, b: Set<string>): number => {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
};

export async function loadClaimsBlacklist(cwd: string): Promise<string[]> {
  const path = join(cwd, "brand", "landscape.md");
  if (!(await Bun.file(path).exists())) return [];
  const content = await readFile(path, "utf8");
  const match = content.match(/## Claims Blacklist\n([\s\S]*?)(?=\n## |\n*$)/);
  if (!match) return [];
  const lines = match[1]!.split("\n").filter((l) => l.trim().startsWith("|"));
  if (lines.length < 3) return [];
  const claims: string[] = [];
  for (const row of lines.slice(2)) {
    const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
    if (cells.length < 1) continue;
    const claim = cells[0]!;
    if (!claim || claim.startsWith("<!--") || claim.toLowerCase() === "wrong claim") continue;
    claims.push(claim);
  }
  return claims;
}

export function lintText(
  file: string,
  text: string,
  claims: readonly string[],
  opts: { strict?: boolean; status?: string | undefined } = {},
): LintIssue[] {
  const issues: LintIssue[] = [];
  const lines = text.split(/\r?\n/);
  const docStatus =
    opts.status ??
    text.match(/^status:\s*["']?([a-z-]+)["']?/im)?.[1]?.toLowerCase() ??
    "";

  const hasDraftPrefix = /^\s*#\s*\[Draft\]/im.test(text);
  const hasToFill = /\[TO FILL OUT\]/i.test(text);
  if (docStatus === "final" && (hasDraftPrefix || hasToFill)) {
    issues.push({
      file,
      line: 1,
      rule: "draft-prefix-integrity",
      severity: opts.strict ? "error" : "warn",
      message: "Document marked status: final still contains [Draft] prefix or [TO FILL OUT] markers",
      snippet: hasDraftPrefix ? "[Draft]" : "[TO FILL OUT]",
    });
  }

  const seenSentences: Array<{ line: number; text: string; tokens: Set<string> }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const lineNo = i + 1;
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (line.includes("\u2014")) {
      issues.push({
        file,
        line: lineNo,
        rule: "em-dash",
        severity: "error",
        message: "Literal em dash (U+2014) found",
        snippet: trimmed.slice(0, 120),
      });
    }

    UNRESOLVED_RE.lastIndex = 0;
    const markers = line.match(UNRESOLVED_RE);
    if (markers && markers.length > 0) {
      issues.push({
        file,
        line: lineNo,
        rule: "unresolved-markers",
        severity: opts.strict ? "error" : "warn",
        message: `Unresolved marker(s): ${Array.from(new Set(markers)).join(", ")}`,
        snippet: trimmed.slice(0, 120),
      });
    }

    const lower = line.toLowerCase();
    for (const claim of claims) {
      if (lower.includes(claim.toLowerCase())) {
        issues.push({
          file,
          line: lineNo,
          rule: "claims-blacklist",
          severity: "error",
          message: `Matches Claims Blacklist entry: "${claim}"`,
          snippet: trimmed.slice(0, 120),
        });
      }
    }

    if (!trimmed.startsWith("#") && !trimmed.startsWith("```") && NUMERIC_CLAIM_RE.test(line) && !ATTRIBUTION_RE.test(line)) {
      issues.push({
        file,
        line: lineNo,
        rule: "unattributed-numeric-claims",
        severity: "warn",
        message: "Numeric claim lacks inline attribution (citation, path, URL, E-###, or epistemic tag)",
        snippet: trimmed.slice(0, 120),
      });
    }

    if (META_COMMENTARY_RE.test(line)) {
      issues.push({
        file,
        line: lineNo,
        rule: "meta-commentary-leak",
        severity: "warn",
        message: "Reader-facing copy may leak prompt or tool meta-commentary",
        snippet: trimmed.slice(0, 120),
      });
    }

    // Near-duplicate sentence check (skip markdown table separators & headings)
    if (!trimmed.startsWith("|") && !trimmed.startsWith("#") && !trimmed.startsWith("```")) {
      const parts = trimmed.split(/(?<=[.!?])\s+/);
      for (const part of parts) {
        const clean = part.trim();
        if (clean.length < 30) continue;
        const toks = tokenize(clean);
        if (toks.size < 5) continue;
        const dup = seenSentences.find((prev) => jaccard(prev.tokens, toks) >= 0.8);
        if (dup) {
          issues.push({
            file,
            line: lineNo,
            rule: "near-duplicate-sentences",
            severity: "warn",
            message: `Near-duplicate sentence repeats line ${dup.line}`,
            snippet: clean.slice(0, 120),
          });
        } else {
          seenSentences.push({ line: lineNo, text: clean, tokens: toks });
        }
      }
    }
  }

  return issues;
}

export const handler: CommandHandler = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  let strict = false;
  let statusOverride: string | undefined;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--strict") { strict = true; continue; }
    if (a === "--status" && args[i + 1]) { statusOverride = args[++i]; continue; }
    if (a.startsWith("--status=")) { statusOverride = a.slice(9); continue; }
    if (!a.startsWith("--")) positional.push(a);
  }

  const sub = positional[0];
  if (sub !== "copy") {
    return invalidArgs("Usage: mktg lint copy <file...> [--strict] [--input <json>] [--json]");
  }

  const claims = await loadClaimsBlacklist(flags.cwd);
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
    allIssues.push(...lintText(label, parsed.data.text, claims, { strict, status: parsed.data.status ?? statusOverride }));
  } else {
    const targets = positional.slice(1);
    if (targets.length === 0) {
      return invalidArgs("Missing file path(s) for 'mktg lint copy'", ["Usage: mktg lint copy <file...> [--strict] [--json]"]);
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
